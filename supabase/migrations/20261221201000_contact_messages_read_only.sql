-- Формата „Пиши ни“ вече не се използва (беше само в изоставения клон redesign),
-- а таблицата приемаше записи от всеки, дори без вход. Спираме писането:
--   • махаме политиката "Anyone can send a message";
--   • anon губи всички права, authenticated — правото да вмъква.
-- Таблицата остава (само за четене от админ), за да не се чупят старите миграции
-- и изтриването на акаунт. Функцията contact-notify е изтрита отделно.

do $$
begin
  if to_regclass('public.contact_messages') is null then return; end if;
  drop policy if exists "Anyone can send a message" on public.contact_messages;
  revoke all on public.contact_messages from anon;
  revoke insert on public.contact_messages from authenticated;
  comment on table public.contact_messages is
    'Архив от формата „Пиши ни“ (не се използва). Само админ чете; никой не пише.';
end $$;
