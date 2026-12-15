alter table public.exitdesk_employees
  drop constraint if exists exitdesk_employees_check;

create or replace function public.exitdesk_closed_pay_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.closed and not exists (
    select 1 from public.exitdesk_final_pay p
    where p.employee_id = new.id
      and p.owner_id = new.owner_id
      and p.final_pay is not null
      and p.pay_date is not null
  ) and (new.final_pay is null or new.pay_date is null) then
    raise exception 'Closed requires entered final pay and pay date.';
  end if;
  return new;
end;
$$;

drop trigger if exists exitdesk_employees_closed_pay_guard on public.exitdesk_employees;
create trigger exitdesk_employees_closed_pay_guard
before insert or update on public.exitdesk_employees
for each row execute function public.exitdesk_closed_pay_guard();
