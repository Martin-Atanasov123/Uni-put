-- Проверки на поправките по обратната връзка от НОИТ (т.1, 2, 3, 5, 6).
-- Само твърдения — нищо не остава в базата (всичко е в ROLLBACK).
-- Пада с exception при първото несъответствие; при успех връща ред 'ok'.
--
-- Пускане срещу свързания проект:
--   npx supabase db query --linked -f supabase/tests/noit_feedback_checks.sql
-- Нужни са поне един обикновен потребител и един модератор в auth.users.

begin;

create temp table t_ctx as
select
  (select id from auth.users where coalesce(raw_app_meta_data->>'role', '') = '' order by created_at limit 1) as uid,
  (select email from auth.users where coalesce(raw_app_meta_data->>'role', '') = '' order by created_at limit 1) as email,
  (select id from auth.users where raw_app_meta_data->>'role' = 'moderator' order by created_at limit 1) as mod;
grant select on t_ctx to authenticated;

do $$
begin
  if (select uid from t_ctx) is null or (select mod from t_ctx) is null then
    raise exception 'нужни са обикновен потребител и модератор в auth.users';
  end if;
end $$;

-- ── т.6: лимит, нормализиране, чужда снимка, качване ────────────────────────
select set_config('request.jwt.claims',
  json_build_object('sub', (select uid from t_ctx), 'role', 'authenticated')::text, true);
set local role authenticated;

do $$
declare
  v_uid uuid := (select uid from t_ctx);
  i int;
begin
  for i in 1..5 loop
    insert into public.reports(user_id, report_type, description, status, staff_reply, created_at)
    values (v_uid, 'formula_error', 'noit-check ' || i, 'resolved', 'подправен', now() - interval '3 days');
  end loop;

  begin
    insert into public.reports(user_id, report_type, description) values (v_uid, 'other', 'noit-check 6');
    raise exception 'т.6: шестият сигнал за час трябваше да бъде отказан';
  exception when sqlstate 'PT429' then null;
  end;

  if exists (select 1 from public.reports where description like 'noit-check%'
             and (status <> 'open' or staff_reply is not null or created_at < now() - interval '1 minute')) then
    raise exception 'т.6: клиентът успя да подправи статус, отговор или дата';
  end if;

  begin
    insert into public.admin_audit_log(admin_id, action, table_name) values (v_uid, 'X', 'x');
    raise exception 'т.5: клиентът успя да пише в одитния журнал';
  exception when insufficient_privilege then null;
  end;

  for i in 1..10 loop
    insert into storage.objects(bucket_id, name, owner_id)
    values ('reports-screenshots', v_uid || '/noit_check_' || i || '.jpg', v_uid::text);
  end loop;
  begin
    insert into storage.objects(bucket_id, name, owner_id)
    values ('reports-screenshots', v_uid || '/noit_check_11.jpg', v_uid::text);
    raise exception 'т.6: 11-ата снимка за час трябваше да бъде отказана';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects(bucket_id, name, owner_id)
    values ('reports-screenshots', '00000000-0000-0000-0000-000000000000/noit_check.jpg', v_uid::text);
    raise exception 'т.6: качване в чужда папка трябваше да бъде отказано';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ── т.5: модераторът се записва в одита, без лични данни ─────────────────────
select set_config('request.jwt.claims',
  json_build_object('sub', (select mod from t_ctx), 'role', 'authenticated',
                    'app_metadata', json_build_object('role', 'moderator'))::text, true);
set local role authenticated;

do $$
begin
  begin
    insert into public.reports(user_id, report_type, description, screenshot_url)
    values ((select mod from t_ctx), 'other', 'noit-check shot', (select uid from t_ctx) || '/x.jpg');
    raise exception 'т.6: сигнал с чужда снимка трябваше да бъде отказан';
  exception when insufficient_privilege then null;
  end;
  update public.reports set status = 'in_progress' where description = 'noit-check 1';
end $$;
reset role;

do $$
declare v_payload jsonb;
begin
  select payload into v_payload from public.admin_audit_log
   where admin_id = (select mod from t_ctx) and table_name = 'reports' and created_at > now() - interval '1 minute'
   order by created_at desc limit 1;
  if v_payload is null then raise exception 'т.5: действието на модератора не е в одита'; end if;
  if v_payload::text like '%noit-check%' or v_payload ? 'user_id' or (v_payload->'new') ? 'description' then
    raise exception 'т.5: одитът пази лични данни от сигнала: %', v_payload;
  end if;
  if v_payload->'new'->>'status' <> 'in_progress' then
    raise exception 'т.5: одитът не пази промененото поле: %', v_payload;
  end if;
end $$;

-- ── т.2: срок за съхранение на абонаментите ─────────────────────────────────
insert into public.reminder_subscriptions(email, created_at, confirmed_at, unsubscribed_at, last_notified_at) values
  ('noit-stale-pending@example.com', now() - interval '31 days', null, null, null),
  ('noit-stale-unsub@example.com', now() - interval '90 days', now() - interval '89 days', now() - interval '31 days', null),
  ('noit-stale-quiet@example.com', now() - interval '400 days', now() - interval '400 days', null, null),
  ('noit-fresh@example.com', now() - interval '2 days', now() - interval '1 day', null, null);

do $$
begin
  perform public.purge_reminder_subscriptions();
  if exists (select 1 from public.reminder_subscriptions where email like 'noit-stale-%') then
    raise exception 'т.2: остарели абонаменти не бяха изтрити';
  end if;
  if not exists (select 1 from public.reminder_subscriptions where email = 'noit-fresh@example.com') then
    raise exception 'т.2: изтрит беше и актуален абонамент';
  end if;
end $$;

-- ── т.1: изтриване на данните на акаунта ─────────────────────────────────────
insert into public.reminder_subscriptions(email) values ('noit-only-email@example.com');
insert into public.contact_messages(name, email, message, user_id) values
  ('NOIT', 'noit-linked@example.com', 'noit-check', (select uid from t_ctx)),
  ('NOIT', 'noit-only-email@example.com', 'noit-check', null),
  ('NOIT', 'noit-someone-else@example.com', 'noit-check', null);
do $$
declare v_result jsonb;
begin
  v_result := public.erase_account_data((select uid from t_ctx), 'NOIT-only-email@example.com');
  if exists (select 1 from public.reports where user_id = (select uid from t_ctx)) then
    raise exception 'т.1: сигналите на потребителя останаха';
  end if;
  if exists (select 1 from public.reminder_subscriptions where email = 'noit-only-email@example.com') then
    raise exception 'т.1: абонаментът по имейла на акаунта остана';
  end if;
  if exists (select 1 from public.contact_messages
              where user_id = (select uid from t_ctx) or email = 'noit-only-email@example.com') then
    raise exception 'т.1: съобщенията от „Пиши ни“ останаха';
  end if;
  if not exists (select 1 from public.contact_messages where email = 'noit-someone-else@example.com') then
    raise exception 'т.1: изтрито беше и чуждо съобщение';
  end if;
  if (v_result->>'messages_deleted')::int < 2 then  -- и реалните съобщения на потребителя, ако има
    raise exception 'т.1: неочакван брой изтрити съобщения %', v_result;
  end if;
  if (v_result->>'reports_deleted')::int < 5 then
    raise exception 'т.1: неочакван резултат %', v_result;
  end if;
end $$;

-- ── „Пиши ни“: лимит за анонимни съобщения ───────────────────────────────────
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
set local role anon;
do $$
declare v_sent int := 0;
begin
  -- от един подател: 3 на час, четвъртото се спира
  for i in 1..3 loop
    insert into public.contact_messages(email, message) values ('NOIT-flood@example.com', 'noit-check съобщение');
  end loop;
  begin
    insert into public.contact_messages(email, message) values ('noit-flood@example.com', 'noit-check съобщение');
    raise exception 'т.6: четвъртото съобщение от един имейл мина';
  exception when sqlstate 'PT429' then null;
  end;
  -- смяна на имейла не заобикаля общата граница (30 на час)
  begin
    for i in 1..40 loop
      insert into public.contact_messages(email, message) values ('noit-flood-' || i || '@example.com', 'noit-check съобщение');
      v_sent := v_sent + 1;
    end loop;
    raise exception 'т.6: 40 съобщения с различни имейли минаха без лимит';
  exception when sqlstate 'PT429' then
    if v_sent + 3 > 30 then raise exception 'т.6: общата граница пусна % съобщения', v_sent + 3; end if;
  end;
end $$;
reset role;

do $$
begin
  if exists (select 1 from public.contact_messages
              where email like 'noit-flood%' and (status <> 'new' or notified_at is not null)) then
    raise exception 'т.6: клиентът може да подправи статуса на съобщение';
  end if;
end $$;

-- ── Структура: каскадни ключове и графици ───────────────────────────────────
do $$
begin
  if (select count(*) from pg_constraint
       where conname in ('reports_user_id_fkey', 'reminder_subscriptions_user_id_fkey', 'contact_messages_user_id_fkey')
         and confdeltype = 'c') <> 3 then
    raise exception 'т.1/2: външните ключове не са ON DELETE CASCADE';
  end if;
  -- Никой ключ към акаунтите не бива да пречи на изтриването (NO ACTION/RESTRICT).
  if exists (select 1 from pg_constraint
              where contype = 'f' and confrelid = 'auth.users'::regclass
                and connamespace = 'public'::regnamespace and confdeltype in ('a', 'r')) then
    raise exception 'изтриване: има външен ключ към auth.users без ON DELETE: %',
      (select string_agg(conname, ', ') from pg_constraint
        where contype = 'f' and confrelid = 'auth.users'::regclass
          and connamespace = 'public'::regnamespace and confdeltype in ('a', 'r'));
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'reminder_subscriptions' and column_name = 'notified_event_ids') then
    raise exception 'т.3: старата колона notified_event_ids още съществува';
  end if;
  if not exists (select 1 from cron.job where jobname = 'reminder-subscriptions-retention' and active) then
    raise exception 'т.2: няма активен график за срока на съхранение';
  end if;
  if not exists (select 1 from cron.job where jobname = 'deadline-reminders-daily' and active) then
    raise exception 'т.7: няма активен дневен график за напомнянията';
  end if;
end $$;

select 'ok' as result;
rollback;
