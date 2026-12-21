-- notified_event_ids е заменена от notified_keys (20261221200100): старата колона
-- пазеше само ID-то на събитието и спираше второто напомняне (1 ден преди срока).
-- Функцията deadline-reminders вече не я чете и не я пише, а данните са
-- пренесени в notified_keys. Махаме я, за да не се ползва отново по погрешка.

alter table public.reminder_subscriptions drop column if exists notified_event_ids;
