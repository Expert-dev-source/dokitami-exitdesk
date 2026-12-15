create table if not exists public.exitdesk_final_pay (
  employee_id text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.exitdesk_workspaces(id) on delete set null,
  gross_pay numeric check (gross_pay is null or gross_pay >= 0),
  deductions numeric check (deductions is null or deductions >= 0),
  final_pay numeric check (final_pay is null or final_pay >= 0),
  pay_date date,
  updated_at timestamptz not null default now(),
  primary key (employee_id, owner_id),
  foreign key (employee_id, owner_id)
    references public.exitdesk_employees(id, owner_id) on delete cascade
);

insert into public.exitdesk_final_pay(employee_id, owner_id, workspace_id, gross_pay, deductions, final_pay, pay_date)
select id, owner_id, workspace_id, gross_pay, deductions, final_pay, pay_date
from public.exitdesk_employees
on conflict (employee_id, owner_id) do update
set workspace_id = excluded.workspace_id,
    gross_pay = excluded.gross_pay,
    deductions = excluded.deductions,
    final_pay = excluded.final_pay,
    pay_date = excluded.pay_date;

create or replace function public.exitdesk_workspace_role(ws uuid)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select role from public.exitdesk_workspace_members
  where workspace_id = ws and user_id = auth.uid();
$$;

alter table public.exitdesk_final_pay enable row level security;
revoke all on public.exitdesk_final_pay from anon;
grant select, insert, update, delete on public.exitdesk_final_pay to authenticated;

drop policy if exists exitdesk_pay_select_finance on public.exitdesk_final_pay;
create policy exitdesk_pay_select_finance on public.exitdesk_final_pay
for select to authenticated
using (
  (owner_id = auth.uid() and public.exitdesk_current_role() in ('hr','finance'))
  or public.exitdesk_workspace_role(workspace_id) in ('hr','finance')
);
drop policy if exists exitdesk_pay_insert_finance on public.exitdesk_final_pay;
create policy exitdesk_pay_insert_finance on public.exitdesk_final_pay
for insert to authenticated
with check (
  owner_id = auth.uid()
  and (
    public.exitdesk_current_role() in ('hr','finance')
    or public.exitdesk_workspace_role(workspace_id) in ('hr','finance')
  )
);
drop policy if exists exitdesk_pay_update_finance on public.exitdesk_final_pay;
create policy exitdesk_pay_update_finance on public.exitdesk_final_pay
for update to authenticated
using (
  (owner_id = auth.uid() and public.exitdesk_current_role() in ('hr','finance'))
  or public.exitdesk_workspace_role(workspace_id) in ('hr','finance')
)
with check (
  (owner_id = auth.uid() and public.exitdesk_current_role() in ('hr','finance'))
  or public.exitdesk_workspace_role(workspace_id) in ('hr','finance')
);
drop policy if exists exitdesk_pay_delete_finance on public.exitdesk_final_pay;
create policy exitdesk_pay_delete_finance on public.exitdesk_final_pay
for delete to authenticated
using (
  (owner_id = auth.uid() and public.exitdesk_current_role() in ('hr','finance'))
  or public.exitdesk_workspace_role(workspace_id) in ('hr','finance')
);

create or replace function public.exitdesk_profile_role_lock()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and new.role is distinct from old.role then
    raise exception 'Profile role cannot be changed by the user.';
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists exitdesk_profiles_role_lock on public.exitdesk_profiles;
create trigger exitdesk_profiles_role_lock
before update on public.exitdesk_profiles
for each row execute function public.exitdesk_profile_role_lock();

alter table public.exitdesk_audit_events
  drop constraint if exists exitdesk_audit_events_employee_id_owner_id_fkey;

revoke insert on public.exitdesk_audit_events from authenticated;
drop policy if exists exitdesk_audit_insert_own on public.exitdesk_audit_events;

create or replace function public.exitdesk_log_audit(
  p_id text,
  p_employee_id text,
  p_actor text,
  p_action text,
  p_workspace_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;
  if not exists (
    select 1 from public.exitdesk_employees e
    where e.id = p_employee_id
      and (e.owner_id = auth.uid() or public.exitdesk_is_workspace_member(e.workspace_id))
  ) then
    raise exception 'Employee not found in your workspace.';
  end if;
  insert into public.exitdesk_audit_events(id, owner_id, workspace_id, employee_id, actor, action, actor_email, created_at)
  values (p_id, auth.uid(), p_workspace_id, p_employee_id, p_actor, p_action, auth.jwt() ->> 'email', now())
  on conflict (id, owner_id) do nothing;
end;
$$;

revoke all on function public.exitdesk_log_audit(text,text,text,text,uuid) from public;
grant execute on function public.exitdesk_log_audit(text,text,text,text,uuid) to authenticated;
