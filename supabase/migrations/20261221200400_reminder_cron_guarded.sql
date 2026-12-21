-- Дневният график за имейлите вече е обикновена миграция (обратна връзка от НОИТ, т.7).
--
-- 20260911000100_reminder_cron.sql изискваше ръчно пускане в SQL Editor. Сега
-- графикът се създава при всяко прилагане на миграциите (`supabase db push`),
-- идемпотентно. Тайните не са в кода: командата ги чете от Supabase Vault при
-- всяко изпълнение. Ако в Vault липсват `service_role_key` и `cron_secret`,
-- миграцията НЕ пада (за да не блокира нова среда), а вдига WARNING и не
-- създава график — така липсата се вижда веднага, вместо да мълчи.
--
-- Проверка: select jobname, schedule, active from cron.job;
--           select * from public.reminder_runs order by ran_at desc limit 7;

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
declare
  v_secrets int;
begin
  select count(*) into v_secrets
    from vault.secrets
   where name in ('service_role_key', 'cron_secret');

  if v_secrets < 2 then
    raise warning 'deadline-reminders: в Vault липсват service_role_key и/или cron_secret — дневният график НЕ е създаден. Добави ги и приложи миграцията отново.';
    return;
  end if;

  if exists (select 1 from cron.job where jobname = 'deadline-reminders-daily') then
    perform cron.unschedule('deadline-reminders-daily');
  end if;

  perform cron.schedule(
    'deadline-reminders-daily',
    '0 7 * * *',
    $cmd$
    select net.http_post(
        url     := 'https://vryaoxncvtnpsngkqteq.supabase.co/functions/v1/deadline-reminders',
        headers := jsonb_build_object(
            'Content-Type',  'application/json',
            'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'),
            'x-cron-key',    (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
        ),
        body    := '{"action":"send"}'::jsonb,
        timeout_milliseconds := 60000
    );
    $cmd$
  );
end $$;
