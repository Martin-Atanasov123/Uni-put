-- Лимит и проверки при подаване на сигнали (обратна връзка от НОИТ, т.6).
--
-- В миграциите стоеше reports_insert_anon WITH CHECK (true) — всеки, дори без
-- вход, можеше да пише неограничено. На живо политиката вече беше заменена ръчно
-- с „Users can create reports“ (само вписан потребител, само от свое име), но
-- това липсваше в миграциите и лимит нямаше никъде. Тази миграция:
--   • вкарва действащите политики в контрола на версиите;
--   • ограничава сигналите до 5 на час и 20 на денонощие за потребител;
--   • не позволява на клиента да подправя статус, отговор, дата или чужда снимка;
--   • ограничава качването на снимки: само в собствената папка и до 10 на час.

-- ── Политики за таблицата ────────────────────────────────────────────────────
drop policy if exists "reports_insert_anon" on public.reports;
drop policy if exists "Users can create reports" on public.reports;
create policy "Users can create reports" on public.reports for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can view own reports" on public.reports;
create policy "Users can view own reports" on public.reports for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "reports_select_admin" on public.reports;
drop policy if exists "reports_update_admin" on public.reports;
drop policy if exists "Admins full access" on public.reports;
create policy "Admins full access" on public.reports for all to authenticated
  using ((select auth.jwt()->'app_metadata'->>'role') = 'admin')
  with check ((select auth.jwt()->'app_metadata'->>'role') = 'admin');

-- ── Ограничения на съдържанието ──────────────────────────────────────────────
alter table public.reports drop constraint if exists reports_description_length;
alter table public.reports add constraint reports_description_length
  check (description is null or char_length(description) <= 2000);
alter table public.reports drop constraint if exists reports_report_type_check;
alter table public.reports add constraint reports_report_type_check
  check (report_type in ('formula_error', 'wrong_info', 'missing_specialty', 'other'));

-- ── Лимит и нормализиране при INSERT ─────────────────────────────────────────
create or replace function public.reports_before_insert()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_last_hour int;
  v_last_day int;
begin
  -- Service role и миграции нямат потребител — не ги ограничаваме.
  if v_uid is null then return new; end if;

  -- Сериализира паралелните заявки на един потребител, иначе две едновременни
  -- заявки биха видели един и същ брой и биха минали лимита.
  perform pg_advisory_xact_lock(hashtextextended('reports:' || v_uid::text, 0));

  select count(*) filter (where created_at > now() - interval '1 hour'), count(*)
    into v_last_hour, v_last_day
    from public.reports
   where user_id = v_uid and created_at > now() - interval '24 hours';

  -- PT429 → PostgREST връща HTTP 429; клиентът показва съобщение на български.
  if v_last_hour >= 5 or v_last_day >= 20 then
    raise exception 'report_rate_limited' using errcode = 'PT429',
      hint = 'Твърде много сигнали за кратко време. Опитай пак по-късно.';
  end if;

  if new.screenshot_url is not null and new.screenshot_url not like v_uid::text || '/%' then
    raise exception 'report_screenshot_not_owned' using errcode = '42501';
  end if;

  -- Полетата на екипа и датата се определят от базата, не от клиента.
  new.created_at := now();
  if not public.is_staff() then
    new.status := 'open';
    new.admin_notes := null;
    new.resolved_at := null;
    new.resolved_by := null;
    new.staff_reply := null;
    new.replied_at := null;
    new.replied_by := null;
  end if;
  return new;
end;
$$;
revoke all on function public.reports_before_insert() from public, anon, authenticated;

drop trigger if exists reports_before_insert on public.reports;
create trigger reports_before_insert before insert on public.reports
  for each row execute function public.reports_before_insert();

create index if not exists reports_user_created_idx on public.reports (user_id, created_at desc);

-- ── Снимки към сигналите ─────────────────────────────────────────────────────
-- „Authenticated users can upload screenshots“ (създадена ръчно на живо)
-- позволяваше качване в ЧУЖДА папка. Остава само качване в собствената.
create or replace function public.report_screenshot_quota_ok()
returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 10
    from storage.objects
   where bucket_id = 'reports-screenshots'
     and owner_id = (select auth.uid())::text
     and created_at > now() - interval '1 hour';
$$;
revoke all on function public.report_screenshot_quota_ok() from public, anon;
grant execute on function public.report_screenshot_quota_ok() to authenticated;

drop policy if exists "Authenticated users can upload screenshots" on storage.objects;
drop policy if exists "report_screenshots_insert_own" on storage.objects;
create policy "report_screenshots_insert_own" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'reports-screenshots'
    and (select auth.uid())::text = (storage.foldername(name))[1]
    and public.report_screenshot_quota_ok()
  );

update storage.buckets
   set public = false,
       file_size_limit = 5242880,
       allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
 where id = 'reports-screenshots';
