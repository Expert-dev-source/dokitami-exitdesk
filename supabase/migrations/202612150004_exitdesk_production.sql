create table if not exists public.exitdesk_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null default '',
  role text not null default 'hr' check (role in ('hr','manager','it','admin','finance','handover')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.exitdesk_workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.exitdesk_workspace_members (
  workspace_id uuid not null references public.exitdesk_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'hr' check (role in ('hr','manager','it','admin','finance','handover')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

alter table public.exitdesk_employees
  add column if not exists workspace_id uuid references public.exitdesk_workspaces(id) on delete set null;
alter table public.exitdesk_audit_events
  add column if not exists workspace_id uuid references public.exitdesk_workspaces(id) on delete set null;

create table if not exists public.exitdesk_notification_outbox (
  id text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.exitdesk_workspaces(id) on delete cascade,
  employee_id text not null,
  channel text not null default 'email' check (channel in ('email','whatsapp','slack')),
  recipient_role text not null,
  subject text not null,
  body text not null,
  status text not null default 'queued' check (status in ('queued','sent','failed')),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (id, owner_id)
);

create or replace function public.exitdesk_is_workspace_member(ws uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select ws is not null and exists (
    select 1 from public.exitdesk_workspace_members m
    where m.workspace_id = ws and m.user_id = auth.uid()
  );
$$;

create or replace function public.exitdesk_current_role()
returns text
language sql
security definer
set search_path = public
stable
as $$
  select role from public.exitdesk_profiles where user_id = auth.uid();
$$;

alter table public.exitdesk_profiles enable row level security;
alter table public.exitdesk_workspaces enable row level security;
alter table public.exitdesk_workspace_members enable row level security;
alter table public.exitdesk_notification_outbox enable row level security;

revoke all on public.exitdesk_profiles from anon;
revoke all on public.exitdesk_workspaces from anon;
revoke all on public.exitdesk_workspace_members from anon;
revoke all on public.exitdesk_notification_outbox from anon;
grant select, insert, update on public.exitdesk_profiles to authenticated;
grant select, insert, update on public.exitdesk_workspaces to authenticated;
grant select, insert, update, delete on public.exitdesk_workspace_members to authenticated;
grant select, insert, update, delete on public.exitdesk_notification_outbox to authenticated;

drop policy if exists exitdesk_profiles_select_own on public.exitdesk_profiles;
create policy exitdesk_profiles_select_own on public.exitdesk_profiles
for select to authenticated using (user_id = auth.uid());
drop policy if exists exitdesk_profiles_insert_own on public.exitdesk_profiles;
create policy exitdesk_profiles_insert_own on public.exitdesk_profiles
for insert to authenticated with check (user_id = auth.uid());
drop policy if exists exitdesk_profiles_update_own on public.exitdesk_profiles;
create policy exitdesk_profiles_update_own on public.exitdesk_profiles
for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists exitdesk_workspaces_select_member on public.exitdesk_workspaces;
create policy exitdesk_workspaces_select_member on public.exitdesk_workspaces
for select to authenticated
using (created_by = auth.uid() or public.exitdesk_is_workspace_member(id));
drop policy if exists exitdesk_workspaces_insert_own on public.exitdesk_workspaces;
create policy exitdesk_workspaces_insert_own on public.exitdesk_workspaces
for insert to authenticated with check (created_by = auth.uid());
drop policy if exists exitdesk_workspaces_update_creator on public.exitdesk_workspaces;
create policy exitdesk_workspaces_update_creator on public.exitdesk_workspaces
for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());

drop policy if exists exitdesk_members_select_member on public.exitdesk_workspace_members;
create policy exitdesk_members_select_member on public.exitdesk_workspace_members
for select to authenticated
using (user_id = auth.uid() or public.exitdesk_is_workspace_member(workspace_id));
drop policy if exists exitdesk_members_insert_admin on public.exitdesk_workspace_members;
create policy exitdesk_members_insert_admin on public.exitdesk_workspace_members
for insert to authenticated
with check (
  (user_id = auth.uid() and exists (
    select 1 from public.exitdesk_workspaces w where w.id = workspace_id and w.created_by = auth.uid()
  ))
  or exists (
    select 1 from public.exitdesk_workspace_members m
    where m.workspace_id = workspace_id and m.user_id = auth.uid() and m.role = 'hr'
  )
);
drop policy if exists exitdesk_members_update_admin on public.exitdesk_workspace_members;
create policy exitdesk_members_update_admin on public.exitdesk_workspace_members
for update to authenticated
using (exists (
  select 1 from public.exitdesk_workspace_members m
  where m.workspace_id = workspace_id and m.user_id = auth.uid() and m.role = 'hr'
))
with check (true);
drop policy if exists exitdesk_members_delete_admin on public.exitdesk_workspace_members;
create policy exitdesk_members_delete_admin on public.exitdesk_workspace_members
for delete to authenticated
using (user_id = auth.uid() or exists (
  select 1 from public.exitdesk_workspace_members m
  where m.workspace_id = workspace_id and m.user_id = auth.uid() and m.role = 'hr'
));

drop policy if exists exitdesk_employees_select_own on public.exitdesk_employees;
create policy exitdesk_employees_select_own on public.exitdesk_employees
for select to authenticated
using (owner_id = auth.uid() or public.exitdesk_is_workspace_member(workspace_id));
drop policy if exists exitdesk_employees_insert_own on public.exitdesk_employees;
create policy exitdesk_employees_insert_own on public.exitdesk_employees
for insert to authenticated
with check (
  owner_id = auth.uid()
  and (workspace_id is null or public.exitdesk_is_workspace_member(workspace_id))
);
drop policy if exists exitdesk_employees_update_own on public.exitdesk_employees;
create policy exitdesk_employees_update_own on public.exitdesk_employees
for update to authenticated
using (owner_id = auth.uid() or public.exitdesk_is_workspace_member(workspace_id))
with check (owner_id = auth.uid() or public.exitdesk_is_workspace_member(workspace_id));
drop policy if exists exitdesk_employees_delete_own on public.exitdesk_employees;
create policy exitdesk_employees_delete_own on public.exitdesk_employees
for delete to authenticated
using (owner_id = auth.uid() or public.exitdesk_is_workspace_member(workspace_id));

drop policy if exists exitdesk_audit_select_own on public.exitdesk_audit_events;
create policy exitdesk_audit_select_own on public.exitdesk_audit_events
for select to authenticated
using (owner_id = auth.uid() or public.exitdesk_is_workspace_member(workspace_id));
drop policy if exists exitdesk_audit_insert_own on public.exitdesk_audit_events;
create policy exitdesk_audit_insert_own on public.exitdesk_audit_events
for insert to authenticated
with check (
  owner_id = auth.uid()
  and exists (
    select 1 from public.exitdesk_employees e
    where e.id = employee_id
      and (e.owner_id = auth.uid() or public.exitdesk_is_workspace_member(e.workspace_id))
  )
);

drop policy if exists exitdesk_outbox_select_own on public.exitdesk_notification_outbox;
create policy exitdesk_outbox_select_own on public.exitdesk_notification_outbox
for select to authenticated
using (owner_id = auth.uid() or public.exitdesk_is_workspace_member(workspace_id));
drop policy if exists exitdesk_outbox_insert_own on public.exitdesk_notification_outbox;
create policy exitdesk_outbox_insert_own on public.exitdesk_notification_outbox
for insert to authenticated
with check (
  owner_id = auth.uid()
  and (workspace_id is null or public.exitdesk_is_workspace_member(workspace_id))
);
drop policy if exists exitdesk_outbox_update_own on public.exitdesk_notification_outbox;
create policy exitdesk_outbox_update_own on public.exitdesk_notification_outbox
for update to authenticated
using (owner_id = auth.uid() or public.exitdesk_is_workspace_member(workspace_id))
with check (owner_id = auth.uid() or public.exitdesk_is_workspace_member(workspace_id));
drop policy if exists exitdesk_outbox_delete_own on public.exitdesk_notification_outbox;
create policy exitdesk_outbox_delete_own on public.exitdesk_notification_outbox
for delete to authenticated
using (owner_id = auth.uid() or public.exitdesk_is_workspace_member(workspace_id));

create or replace function public.exitdesk_clearance_guard()
returns trigger
language plpgsql
as $$
declare
  actor_role text;
  key_name text;
begin
  if coalesce((new.clearances ->> 'it')::boolean, false)
     and not (
       coalesce((new.access_checklist ->> 'email')::boolean, false)
       and coalesce((new.access_checklist ->> 'patientSystems')::boolean, false)
       and coalesce((new.access_checklist ->> 'messaging')::boolean, false)
       and coalesce((new.access_checklist ->> 'crm')::boolean, false)
       and coalesce((new.access_checklist ->> 'vpn')::boolean, false)
     ) then
    raise exception 'IT clearance requires complete access revocation.';
  end if;
  if coalesce((new.clearances ->> 'admin')::boolean, false)
     and not (
       coalesce((new.asset_checklist ->> 'idCard')::boolean, false)
       and coalesce((new.asset_checklist ->> 'keys')::boolean, false)
       and coalesce((new.asset_checklist ->> 'laptop')::boolean, false)
       and coalesce((new.asset_checklist ->> 'phone')::boolean, false)
     ) then
    raise exception 'Admin clearance requires complete asset return.';
  end if;
  if new.closed and not (
    coalesce((new.clearances ->> 'handover')::boolean, false)
    and coalesce((new.clearances ->> 'manager')::boolean, false)
    and coalesce((new.clearances ->> 'it')::boolean, false)
    and coalesce((new.clearances ->> 'admin')::boolean, false)
    and coalesce((new.clearances ->> 'finance')::boolean, false)
    and coalesce((new.clearances ->> 'hr')::boolean, false)
  ) then
    raise exception 'Closed requires all six clearances Done.';
  end if;
  if auth.uid() is not null and tg_op = 'UPDATE' then
    actor_role := public.exitdesk_current_role();
    if actor_role is not null and actor_role <> 'hr' then
      foreach key_name in array array['handover','manager','it','admin','finance','hr'] loop
        if coalesce((old.clearances ->> key_name)::boolean, false)
           is distinct from coalesce((new.clearances ->> key_name)::boolean, false)
           and actor_role <> key_name then
          raise exception 'Role % cannot sign % clearance.', actor_role, key_name;
        end if;
      end loop;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists exitdesk_employees_clearance_guard on public.exitdesk_employees;
create trigger exitdesk_employees_clearance_guard
before insert or update on public.exitdesk_employees
for each row execute function public.exitdesk_clearance_guard();
