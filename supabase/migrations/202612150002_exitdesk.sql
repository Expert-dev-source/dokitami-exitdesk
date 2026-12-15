create table if not exists public.exitdesk_employees (
  id text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  department text not null check (length(trim(department)) > 0),
  exit_type text not null,
  last_working_day date not null,
  clearances jsonb not null default '{}'::jsonb,
  access_checklist jsonb not null default '{}'::jsonb,
  asset_checklist jsonb not null default '{}'::jsonb,
  gross_pay numeric check (gross_pay is null or gross_pay >= 0),
  deductions numeric check (deductions is null or deductions >= 0),
  final_pay numeric check (final_pay is null or final_pay >= 0),
  pay_date date,
  closed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id, owner_id),
  check (closed = false or (final_pay is not null and pay_date is not null))
);

create table if not exists public.exitdesk_audit_events (
  id text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  employee_id text not null,
  actor text not null check (length(trim(actor)) > 0),
  action text not null check (length(trim(action)) > 0),
  created_at timestamptz not null default now(),
  primary key (id, owner_id),
  foreign key (employee_id, owner_id)
    references public.exitdesk_employees(id, owner_id) on delete cascade
);

create index if not exists exitdesk_employees_owner_idx
  on public.exitdesk_employees(owner_id, last_working_day);
create index if not exists exitdesk_audit_employee_idx
  on public.exitdesk_audit_events(owner_id, employee_id, created_at desc);

create or replace function public.exitdesk_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists exitdesk_employees_touch on public.exitdesk_employees;
create trigger exitdesk_employees_touch
before update on public.exitdesk_employees
for each row execute function public.exitdesk_touch_updated_at();

create or replace function public.exitdesk_closed_lock()
returns trigger
language plpgsql
as $$
begin
  if old.closed and new.closed then
    if (old.name, old.department, old.exit_type, old.last_working_day, old.clearances,
        old.access_checklist, old.asset_checklist, old.gross_pay, old.deductions,
        old.final_pay, old.pay_date)
       is distinct from
       (new.name, new.department, new.exit_type, new.last_working_day, new.clearances,
        new.access_checklist, new.asset_checklist, new.gross_pay, new.deductions,
        new.final_pay, new.pay_date) then
      raise exception 'Closed exit records are locked. Reopen the record before changing it.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists exitdesk_employees_closed_lock on public.exitdesk_employees;
create trigger exitdesk_employees_closed_lock
before update on public.exitdesk_employees
for each row execute function public.exitdesk_closed_lock();

alter table public.exitdesk_employees enable row level security;
alter table public.exitdesk_audit_events enable row level security;

revoke all on public.exitdesk_employees from anon;
revoke all on public.exitdesk_audit_events from anon;
grant select, insert, update, delete on public.exitdesk_employees to authenticated;
grant select, insert on public.exitdesk_audit_events to authenticated;

drop policy if exists exitdesk_employees_select_own on public.exitdesk_employees;
create policy exitdesk_employees_select_own
on public.exitdesk_employees for select to authenticated
using (owner_id = auth.uid());

drop policy if exists exitdesk_employees_insert_own on public.exitdesk_employees;
create policy exitdesk_employees_insert_own
on public.exitdesk_employees for insert to authenticated
with check (owner_id = auth.uid());

drop policy if exists exitdesk_employees_update_own on public.exitdesk_employees;
create policy exitdesk_employees_update_own
on public.exitdesk_employees for update to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists exitdesk_employees_delete_own on public.exitdesk_employees;
create policy exitdesk_employees_delete_own
on public.exitdesk_employees for delete to authenticated
using (owner_id = auth.uid());

drop policy if exists exitdesk_audit_select_own on public.exitdesk_audit_events;
create policy exitdesk_audit_select_own
on public.exitdesk_audit_events for select to authenticated
using (owner_id = auth.uid());

drop policy if exists exitdesk_audit_insert_own on public.exitdesk_audit_events;
create policy exitdesk_audit_insert_own
on public.exitdesk_audit_events for insert to authenticated
with check (owner_id = auth.uid());
