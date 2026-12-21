-- Атомарен административен одит (обратна връзка от НОИТ, т.5).
--
-- Досега AdminDashboard записваше промяната и после отделно пишеше в
-- admin_audit_log от браузъра. Ако втората заявка падне (мрежа, затворен таб),
-- промяната остава без следа. Освен това клиентът можеше да пише произволни
-- одитни записи (политика „Admin can insert audit logs“).
--
-- На живо вече имаше тригер log_admin_action на 5 таблици, създаден ръчно и
-- липсващ в миграциите. Тази миграция го вкарва в контрола на версиите и:
--   • записва в същата транзакция като промяната (AFTER тригер) — или и двете,
--     или нищо;
--   • покрива всички таблици от админ панела (admission_min_scores и
--     admission_events нямаха тригер);
--   • записва и действията на модераторите (is_staff), не само на админите;
--   • при UPDATE пази само променените полета;
--   • за сигналите не пази лични данни (описание, снимка, user_id);
--   • одитният журнал е само за четене от клиента — пише единствено тригерът.

create or replace function public.log_admin_action()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_old jsonb;
  v_new jsonb;
  v_changed_old jsonb;
  v_changed_new jsonb;
  v_payload jsonb;
  v_action text;
  v_personal constant text[] := array['description', 'screenshot_url', 'user_id'];
begin
  -- Миграции, импорт скриптове и service role нямат JWT → не са действия от панела.
  if v_uid is null or not public.is_staff() then
    return coalesce(new, old);
  end if;

  if tg_op = 'INSERT' then
    v_action := 'CREATE';
    v_payload := to_jsonb(new);
  elsif tg_op = 'DELETE' then
    v_action := 'DELETE';
    v_payload := to_jsonb(old);
  else
    v_action := 'UPDATE';
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    select jsonb_object_agg(k, v_old->k), jsonb_object_agg(k, v_new->k)
      into v_changed_old, v_changed_new
      from jsonb_object_keys(v_new) k
     where v_new->k is distinct from v_old->k;
    if v_changed_new is null then
      return new; -- нищо не е променено
    end if;
    v_payload := jsonb_build_object('id', v_new->'id', 'old', v_changed_old, 'new', v_changed_new);
  end if;

  if tg_table_name = 'reports' then
    v_payload := (v_payload - v_personal)
      || case when v_payload ? 'old' then jsonb_build_object('old', (v_payload->'old') - v_personal) else '{}'::jsonb end
      || case when v_payload ? 'new' then jsonb_build_object('new', (v_payload->'new') - v_personal) else '{}'::jsonb end;
  end if;

  insert into public.admin_audit_log (admin_id, action, table_name, payload)
  values (v_uid, v_action, tg_table_name, v_payload);

  return coalesce(new, old);
end;
$$;
revoke all on function public.log_admin_action() from public, anon, authenticated;

do $$
declare
  v_table text;
  v_trigger text;
begin
  foreach v_table in array array[
    'universities', 'dormitories', 'admission_min_scores', 'admission_events',
    'specialty_riasec_mapping', 'careers_riasec_mapping', 'reports'
  ] loop
    if to_regclass('public.' || v_table) is null then
      raise warning 'audit: таблицата public.% липсва — пропускам', v_table;
      continue;
    end if;
    v_trigger := case v_table
      when 'specialty_riasec_mapping' then 'audit_specialty_riasec_admin'
      when 'careers_riasec_mapping' then 'audit_careers_riasec_admin'
      else 'audit_' || v_table || '_admin' end;
    execute format('drop trigger if exists %I on public.%I', v_trigger, v_table);
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.log_admin_action()',
      v_trigger, v_table);
  end loop;
end $$;

-- ── Журналът: клиентът само чете ────────────────────────────────────────────
drop policy if exists "audit_log_admin_all" on public.admin_audit_log;
drop policy if exists "Admin can insert audit logs" on public.admin_audit_log;
drop policy if exists "Admin can read audit logs" on public.admin_audit_log;
create policy "Admin can read audit logs" on public.admin_audit_log for select to authenticated
  using ((select auth.jwt()->'app_metadata'->>'role') = 'admin');
revoke insert, update, delete, truncate on public.admin_audit_log from anon, authenticated;
