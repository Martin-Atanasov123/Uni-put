-- Изтриване на акаунт без остатъчни лични данни + срок за съхранение на абонаментите.
-- Отговор на обратната връзка от НОИТ (т.1 и т.2):
--   • сигналите (описание, снимка) оставаха след изтриване на акаунта;
--   • абонаментът за напомняния губеше само user_id, а редът с имейла оставаше завинаги.
--
-- Edge функцията delete-account трие файловете в Storage (само Storage API ги
-- премахва физически), после вика erase_account_data() и чак тогава трие
-- потребителя. Всяка стъпка се проверява; при грешка акаунтът не се трие и
-- потребителят може да опита пак (всички стъпки са идемпотентни).
--
-- Външните ключове вече са ON DELETE CASCADE — предпазна мрежа, ако акаунтът
-- бъде изтрит от Supabase Dashboard, а не през функцията.

-- ── 1) Външни ключове: изтриване на акаунта трие и редовете му ──────────────
do $$
declare
  v_con text;
begin
  -- reports.user_id (на живо беше NO ACTION, в миграциите — без ON DELETE)
  for v_con in
    select c.conname from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.reports'::regclass and c.contype = 'f' and a.attname = 'user_id'
  loop
    execute format('alter table public.reports drop constraint %I', v_con);
  end loop;
  alter table public.reports
    add constraint reports_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;

  -- reminder_subscriptions.user_id (беше SET NULL — оставяше имейла без собственик)
  for v_con in
    select c.conname from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.reminder_subscriptions'::regclass and c.contype = 'f' and a.attname = 'user_id'
  loop
    execute format('alter table public.reminder_subscriptions drop constraint %I', v_con);
  end loop;
  alter table public.reminder_subscriptions
    add constraint reminder_subscriptions_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
end $$;

create index if not exists reports_user_id_idx on public.reports (user_id);
create index if not exists reminder_sub_user_id_idx on public.reminder_subscriptions (user_id);

-- ── 2) Изтриване на личните данни на акаунта (вика се само от delete-account) ─
-- Връща броя изтрити/редактирани редове, за да може функцията да ги провери.
create or replace function public.erase_account_data(p_user uuid, p_email text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_personal constant text[] := array['description', 'screenshot_url', 'user_id'];
  v_audit int;
  v_reports int;
  v_subs int;
begin
  if p_user is null then raise exception 'user required'; end if;

  -- По-старите одитни записи пазеха целия ред на сигнала (с описанието).
  -- Махаме личните полета, а самото действие (кой, кога, статус) остава в одита.
  update public.admin_audit_log l
     set payload = (l.payload - v_personal)
       || case when l.payload ? 'old' then jsonb_build_object('old', (l.payload->'old') - v_personal) else '{}'::jsonb end
       || case when l.payload ? 'new' then jsonb_build_object('new', (l.payload->'new') - v_personal) else '{}'::jsonb end
   where l.table_name = 'reports'
     and coalesce(l.payload->>'id', l.payload->'new'->>'id', l.payload->'old'->>'id')
         in (select r.id::text from public.reports r where r.user_id = p_user);
  get diagnostics v_audit = row_count;

  delete from public.reports where user_id = p_user;
  get diagnostics v_reports = row_count;

  -- Абонаментът е по имейл: трием и записванията с имейла на акаунта, направени без вход.
  delete from public.reminder_subscriptions
   where user_id = p_user
      or (nullif(btrim(p_email), '') is not null and lower(email) = lower(btrim(p_email)));
  get diagnostics v_subs = row_count;

  return jsonb_build_object('audit_redacted', v_audit, 'reports_deleted', v_reports, 'subscriptions_deleted', v_subs);
end;
$$;
revoke all on function public.erase_account_data(uuid, text) from public, anon, authenticated;
grant execute on function public.erase_account_data(uuid, text) to service_role;

-- ── 3) Срок за съхранение на абонаментите за напомняния ─────────────────────
-- Политиката за поверителност обещава изтриване до 30 дни. Затова:
--   • непотвърден абонамент — 30 дни след записването (след това не пращаме нищо);
--   • отписан абонамент — 30 дни след отписването;
--   • потвърден абонамент — година без нито едно напомняне или 24 месеца общо
--     (кандидатстването е еднократно; 11. клас + 12. клас ≈ 2 кампании).
create or replace function public.purge_reminder_subscriptions()
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_deleted int;
begin
  delete from public.reminder_subscriptions
   where (confirmed_at is null and unsubscribed_at is null and created_at < now() - interval '30 days')
      or (unsubscribed_at is not null and unsubscribed_at < now() - interval '30 days')
      or (confirmed_at is not null and unsubscribed_at is null and (
            created_at < now() - interval '24 months'
         or coalesce(last_notified_at, confirmed_at) < now() - interval '12 months'));
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
revoke all on function public.purge_reminder_subscriptions() from public, anon, authenticated;

-- Графикът е чист SQL — не иска тайни, затова се създава заедно с миграцията.
create extension if not exists pg_cron;
do $$
begin
  if exists (select 1 from cron.job where jobname = 'reminder-subscriptions-retention') then
    perform cron.unschedule('reminder-subscriptions-retention');
  end if;
  perform cron.schedule('reminder-subscriptions-retention', '30 3 * * *',
    'select public.purge_reminder_subscriptions();');
end $$;
