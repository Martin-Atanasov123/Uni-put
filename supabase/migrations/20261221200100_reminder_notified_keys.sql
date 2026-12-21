-- Второто напомняне (1 ден преди срока) се губеше (обратна връзка от НОИТ, т.3).
-- notified_event_ids пазеше само ID-то на събитието, затова след писмото 7 дни
-- преди срока събитието се смяташе за „известено“ и писмото 1 ден преди срока
-- никога не тръгваше. Новата колона пази ключ за всеки етап: "<event_id>:7" и
-- "<event_id>:1".
--
-- Миграцията е само добавяща: старата колона остава, докато новата версия на
-- deadline-reminders не бъде публикувана (cron-ът я вика всеки ден в 07:00 UTC).
-- Махни notified_event_ids в отделна миграция след деплоя.

alter table public.reminder_subscriptions
  add column if not exists notified_keys text[] not null default '{}';

-- Старите записи означават „изпратено е поне писмото 7 дни преди срока“.
-- Пренасяме ги като етап 7, за да остане възможно писмото 1 ден преди срока.
update public.reminder_subscriptions s
   set notified_keys = (select coalesce(array_agg(e::text || ':7'), '{}') from unnest(s.notified_event_ids) e)
 where cardinality(s.notified_event_ids) > 0
   and cardinality(s.notified_keys) = 0;

comment on column public.reminder_subscriptions.notified_event_ids is
  'Остаряла: заменена от notified_keys. Не се пише от deadline-reminders след 2026-12-21.';
comment on column public.reminder_subscriptions.notified_keys is
  'Изпратени напомняния: "<admission_events.id>:<етап>", етап 7 или 1 (дни преди срока).';

-- Видимост на дневния cron: "succeeded" в cron.job_run_details значи само, че
-- HTTP заявката е тръгнала. Функцията записва тук какво реално е направила.
create table if not exists public.reminder_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  confirm_sent integer not null default 0,
  reminders_sent integer not null default 0,
  due_events integer not null default 0,
  failures integer not null default 0,
  email_enabled boolean not null default false
);
alter table public.reminder_runs enable row level security;
drop policy if exists reminder_runs_admin_read on public.reminder_runs;
create policy reminder_runs_admin_read on public.reminder_runs for select to authenticated
  using ((select auth.jwt()->'app_metadata'->>'role') = 'admin');
revoke insert, update, delete, truncate on public.reminder_runs from anon, authenticated;
create index if not exists reminder_runs_ran_at_idx on public.reminder_runs (ran_at desc);
