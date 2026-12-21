-- Съобщенията от формата „Пиши ни“ (contact_messages) оставаха след изтриване
-- на акаунта: user_id ставаше NULL, а името, имейлът и текстът оставаха.
-- Същият проблем като при сигналите — поправка по същия начин:
--   1) външният ключ става ON DELETE CASCADE;
--   2) erase_account_data() трие и съобщенията по user_id или по имейла на акаунта.

-- Таблицата идва от клона redesign (20261124180000_contact_messages.sql), затова
-- всичко тук е при условие, че я има.
do $$
declare v_con text;
begin
  if to_regclass('public.contact_messages') is null then return; end if;
  for v_con in
    select c.conname from pg_constraint c
     where c.conrelid = 'public.contact_messages'::regclass and c.contype = 'f'
       and c.confrelid = 'auth.users'::regclass
  loop
    execute format('alter table public.contact_messages drop constraint %I', v_con);
  end loop;
  alter table public.contact_messages
    add constraint contact_messages_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
  create index if not exists contact_messages_user_id_idx on public.contact_messages (user_id);
end $$;

create or replace function public.erase_account_data(p_user uuid, p_email text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_personal constant text[] := array['description', 'screenshot_url', 'user_id'];
  v_audit int;
  v_reports int;
  v_subs int;
  v_messages int;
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

  -- Съобщенията от формата „Пиши ни“ пазят име, имейл и текст. Формата е
  -- достъпна и без вход, затова трием и изпратените с имейла на акаунта.
  v_messages := 0;
  if to_regclass('public.contact_messages') is not null then
    delete from public.contact_messages
     where user_id = p_user
        or (nullif(btrim(p_email), '') is not null and lower(email) = lower(btrim(p_email)));
    get diagnostics v_messages = row_count;
  end if;

  return jsonb_build_object('audit_redacted', v_audit, 'reports_deleted', v_reports,
                            'subscriptions_deleted', v_subs, 'messages_deleted', v_messages);
end;
$$;
revoke all on function public.erase_account_data(uuid, text) from public, anon, authenticated;
grant execute on function public.erase_account_data(uuid, text) to service_role;
