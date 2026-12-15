alter table public.exitdesk_employees
  add column if not exists exit_interview jsonb,
  add column if not exists asset_notes text not null default '';
