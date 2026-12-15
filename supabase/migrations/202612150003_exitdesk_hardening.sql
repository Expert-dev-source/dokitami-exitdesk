alter table public.exitdesk_audit_events
  add column if not exists actor_email text;

alter table public.exitdesk_employees
  drop constraint if exists exitdesk_clearances_shape,
  add constraint exitdesk_clearances_shape check (
    jsonb_typeof(clearances) = 'object'
    and clearances ?& array['handover','manager','it','admin','finance','hr']
  ),
  drop constraint if exists exitdesk_access_shape,
  add constraint exitdesk_access_shape check (
    jsonb_typeof(access_checklist) = 'object'
    and access_checklist ?& array['email','patientSystems','messaging','crm','vpn']
  ),
  drop constraint if exists exitdesk_asset_shape,
  add constraint exitdesk_asset_shape check (
    jsonb_typeof(asset_checklist) = 'object'
    and asset_checklist ?& array['idCard','keys','laptop','phone']
  );

create or replace function public.exitdesk_audit_server_stamp()
returns trigger
language plpgsql
as $$
begin
  new.created_at = now();
  new.actor_email = coalesce(auth.jwt() ->> 'email', new.actor_email);
  return new;
end;
$$;

drop trigger if exists exitdesk_audit_stamp on public.exitdesk_audit_events;
create trigger exitdesk_audit_stamp
before insert on public.exitdesk_audit_events
for each row execute function public.exitdesk_audit_server_stamp();

drop policy if exists exitdesk_audit_insert_own on public.exitdesk_audit_events;
create policy exitdesk_audit_insert_own
on public.exitdesk_audit_events for insert to authenticated
with check (
  owner_id = auth.uid()
  and exists (
    select 1 from public.exitdesk_employees e
    where e.id = employee_id and e.owner_id = auth.uid()
  )
);
