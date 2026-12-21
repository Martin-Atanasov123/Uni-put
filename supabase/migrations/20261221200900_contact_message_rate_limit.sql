-- Формата „Пиши ни“ приема съобщения и без вход, без никакъв лимит. Всяко
-- съобщение праща и имейл (contact-notify), така че скрипт можеше да напълни
-- таблицата и пощата. BEFORE INSERT тригер слага граници:
--   • от един подател (акаунт или имейл): 3 на час, 10 на денонощие;
--   • общо за всички: 30 на час, 100 на денонощие — имейлът се сменя лесно,
--     затова общата граница е истинската защита.
-- Нарушение → грешка PT429 (PostgREST връща HTTP 429).
-- Тригерът е SECURITY DEFINER, защото анонимният не може да чете таблицата.

do $$
begin
  if to_regclass('public.contact_messages') is null then return; end if;

  create or replace function public.contact_messages_before_insert()
  returns trigger
  language plpgsql security definer set search_path = '' as $fn$
  declare
    v_sender text := coalesce(new.user_id::text, lower(btrim(new.email)));
    v_sender_hour int;
    v_sender_day int;
    v_all_hour int;
    v_all_day int;
  begin
    -- Служителите не пишат през формата, но и не бива да ги спира лимитът.
    if (select public.is_staff()) then return new; end if;

    -- Една опашка за всички вмъквания: иначе паралелни заявки минават лимита.
    perform pg_advisory_xact_lock(hashtextextended('contact_messages', 0));

    select count(*) filter (where created_at > now() - interval '1 hour'
                              and coalesce(user_id::text, lower(btrim(email))) = v_sender),
           count(*) filter (where coalesce(user_id::text, lower(btrim(email))) = v_sender),
           count(*) filter (where created_at > now() - interval '1 hour'),
           count(*)
      into v_sender_hour, v_sender_day, v_all_hour, v_all_day
      from public.contact_messages
     where created_at > now() - interval '1 day';

    if v_sender_hour >= 3 or v_sender_day >= 10 or v_all_hour >= 30 or v_all_day >= 100 then
      raise exception 'contact_rate_limited' using errcode = 'PT429',
        hint = 'Получихме много съобщения за кратко време. Опитай пак по-късно.';
    end if;

    -- Датата и статусът идват от сървъра, не от клиента.
    new.created_at := now();
    new.status := 'new';
    new.notified_at := null;
    return new;
  end;
  $fn$;

  revoke all on function public.contact_messages_before_insert() from public, anon, authenticated;

  drop trigger if exists contact_messages_before_insert on public.contact_messages;
  create trigger contact_messages_before_insert
    before insert on public.contact_messages
    for each row execute function public.contact_messages_before_insert();
end $$;
