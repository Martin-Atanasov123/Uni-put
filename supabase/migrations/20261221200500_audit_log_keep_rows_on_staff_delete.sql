-- Одитният журнал не бива да прави служебен акаунт неизтриваем.
--
-- admin_audit_log.admin_id беше NOT NULL без ON DELETE. След 20261221200200
-- журналът записва и модераторите, така че всеки модератор, който е
-- триажирал сигнал, ставаше неизтриваем — дори от администратор.
-- Сега редът в журнала остава (действие, таблица, промяна, време), а само
-- връзката към изтрития акаунт става NULL.
--
-- Самоизтриване на служебен акаунт от профила продължава да е забранено —
-- проверката е изрично в delete-account, а не страничен ефект от FK.

alter table public.admin_audit_log alter column admin_id drop not null;

do $$
declare v_con text;
begin
  for v_con in
    select c.conname from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.admin_audit_log'::regclass and c.contype = 'f' and a.attname = 'admin_id'
  loop
    execute format('alter table public.admin_audit_log drop constraint %I', v_con);
  end loop;
  alter table public.admin_audit_log
    add constraint admin_audit_log_admin_id_fkey foreign key (admin_id) references auth.users(id) on delete set null;
end $$;
