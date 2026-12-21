-- staff_corrections.proposed_by беше NOT NULL без ON DELETE, затова администратор
-- не можеше да изтрие модератор, който някога е предложил или направил корекция
-- (същият проблем като при admin_audit_log, поправен в 20261221200500).
-- Корекцията остава в журнала — какво, кога и защо е променено — само без автор.

do $$
declare v_con text;
begin
  if to_regclass('public.staff_corrections') is null then return; end if;
  for v_con in
    select c.conname from pg_constraint c
     where c.conrelid = 'public.staff_corrections'::regclass and c.contype = 'f'
       and c.confrelid = 'auth.users'::regclass
       and c.conkey = array[(select attnum from pg_attribute
                              where attrelid = 'public.staff_corrections'::regclass and attname = 'proposed_by')]
  loop
    execute format('alter table public.staff_corrections drop constraint %I', v_con);
  end loop;
  alter table public.staff_corrections alter column proposed_by drop not null;
  alter table public.staff_corrections
    add constraint staff_corrections_proposed_by_fkey
    foreign key (proposed_by) references auth.users(id) on delete set null;
  create index if not exists staff_corrections_proposed_by_idx on public.staff_corrections (proposed_by);
end $$;
