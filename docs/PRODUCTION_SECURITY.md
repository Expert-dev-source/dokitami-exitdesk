# Dokitami ExitDesk: Production Security Review

Status: review of the planned production layer, written before real employee
data is allowed into ExitDesk. This document is a security requirement set,
not proof that the planned controls already exist.

Current state reviewed: `exitdesk_employees` and `exitdesk_audit_events` in an
isolated table set, owner-only row level security (RLS), append-only audit for
app users, server-stamped audit time and actor email, a closed-record trigger,
JSON shape constraints, sign-in only cloud workspace, and a signed-out demo
workspace in browser storage.

Planned state reviewed: `exitdesk_profiles`, `exitdesk_workspaces`,
`exitdesk_workspace_members`, `workspace_id` on employees and audit events, a
notification outbox, database guards for IT and Admin checklist completion and
for closing, and role-enforced clearance sign-off.

## Executive judgement

ExitDesk is not ready for real HR or payroll records in its current owner-only
form. That is not a criticism of the assessment build; it is the correct
production line. The current model proves one signed-in account cannot read
another account's rows, audit rows cannot be edited through the app, and a
closed row cannot be quietly changed. A company system needs a different trust
boundary: a workspace, named members, department roles, separation of duties,
revocable access, recoverable records, and an audit trail that survives both
employee deletion and a compromised HR account.

The planned workspace layer is the right direction, but it is also where the
serious failures would happen. One bad membership policy, one profile update
that lets a user promote their own role, or one service-role worker that trusts
a client-supplied workspace ID would expose every exit record and final pay
figure in the company. Build this layer as if competitors, disgruntled former
staff, and a careless insider will all test it, because in a health company the
data includes who left, when access should have been removed, what they were
paid, and whether patient-system access was actually closed.

Do not put real employee data into ExitDesk until every item in the must-fix
checklist at the end of this document is implemented and tested with at least
two workspaces and every role.

## Data classification

Treat all of the following as confidential HR and payroll data:

- Employee name, department, exit type, last working day, and manager.
- Clearance state for Handover, Manager, IT, Admin, Finance, and HR.
- IT access checklist state, especially patient systems, email, messaging,
  CRM, shared drives, and VPN.
- Asset checklist state, including ID card, keys, laptop, and work phone.
- Gross pay, deductions, net final pay, pay date, and blocked-pay state.
- Audit actor, actor email, action, timestamps, and reopen reasons.
- Workspace membership, roles, invitation state, and notification recipients.
- CSV imports and exports, printable certificates, reminder text, screenshots,
  support bundles, logs, and backups containing any of the above.

Final pay is the highest-impact field for fraud and embarrassment. Access
revocation state is the highest-impact field for patient-data safety. A record
that says IT clearance is Done while patient-system access is still open is not
a cosmetic bug; it is a false security assurance. The database must therefore
enforce the same rules as the interface, because an attacker or careless user
with a valid session can call the data API directly and ignore the interface.

## Threat model

### Assets to protect

1. Confidentiality of employee, payroll, and access-revocation records.
2. Integrity of clearance sign-off, final pay, pay date, and closed status.
3. Availability of the offboarding queue during payroll and access-removal
   deadlines.
4. Audit evidence showing who signed, reopened, changed pay, exported, or
   deleted a record, and when the server recorded it.
5. Workspace membership and role assignments.
6. Notification content and recipient addresses.
7. Backups, exports, and database credentials.

### Likely attackers and failure sources

- **Former employee with a still-valid account.** Offboarding software has a
  special risk: the people in the records may recently have had legitimate
  access. Their ExitDesk access must be revoked as part of their own exit, and
  sessions must not survive role removal.
- **Curious or malicious insider.** A manager, IT officer, or Finance officer
  may try to read another department's exits, sign another department's
  clearance, change final pay, or reopen a closed record.
- **Compromised HR account.** HR will legitimately see the most data. Phishing
  one HR password must not silently grant payroll export, role promotion, audit
  deletion, and workspace ownership.
- **Cross-workspace attacker.** A user in one company or test workspace probes
  employee IDs, workspace IDs, audit IDs, and invitation tokens belonging to
  another workspace.
- **Role escalation through profile or membership writes.** The classic
  Supabase failure is a permissive update policy on a profile or member row
  that lets a user set their own `role` to admin.
- **Direct API abuse.** Any signed-in user can bypass React, send malformed
  JSON, replay requests, race two updates, or call RPC functions with another
  workspace ID.
- **Notification abuse.** A poisoned outbox row can send payroll details to an
  external address, spam staff, phish approvers with a trusted sender, or make
  a worker call an attacker-controlled webhook.
- **Accidental disclosure.** CSV export, certificate printing, reminder copy,
  screenshots, browser storage, support logs, and email notifications can leak
  more than the database ever would.
- **Destructive error.** Hard delete, cascade delete, a bad import, or a bad
  migration can erase the evidence that access was removed and pay was guarded.
- **Supplier and project risk.** ExitDesk tables currently sit in a shared
  portfolio Supabase project approved for the assessment. Real company data
  needs a dedicated project, controlled administrators, backups, and a clear
  data-processing arrangement.

### Security objectives

- A user can access only workspaces where they have an active membership.
- A member can perform only the actions their workspace role allows.
- Only the matching department role, or a tightly defined HR override, can sign
  each clearance.
- IT clearance cannot be Done unless every access item is complete. Admin
  clearance cannot be Done unless every asset item is complete. Closed requires
  all six clearances, entered final pay, a pay date, and an explicit close.
- Final pay changes are restricted, audited, and never silently overwritten by
  a stale browser tab.
- Audit events are append-only, server-stamped, attributable to an authenticated
  user, and retained after employee records are archived.
- Notifications contain the minimum data needed and can only go to verified
  workspace recipients.
- Revoking a member immediately removes data access and invalidates the value
  of old sessions, invitations, exports, and notification links.
- Every security rule is tested at the database and API layer, not only by
  clicking through the interface.

## Target authorisation model

### Roles

Use workspace-scoped roles. Do not put one global role on a profile and reuse
it across companies. A person can be HR in one workspace and read-only in
another.

Recommended roles:

| Role | Purpose | Hard limits |
| --- | --- | --- |
| `workspace_owner` | Owns workspace, billing, membership, recovery | Cannot delete audit history; ownership transfer needs re-authentication |
| `hr_admin` | Manages exits, members below owner, reopen and close | Cannot promote self to owner; cannot edit audit |
| `hr_officer` | Creates and updates exit records, signs HR clearance | Cannot change roles; cannot approve own final-pay change alone if dual control is enabled |
| `manager` | Signs Handover and Manager clearance for assigned exits | No payroll-wide export; no IT, Admin, or Finance sign-off |
| `it_officer` | Completes access checklist and signs IT clearance | No final-pay editing; no HR or Finance sign-off |
| `admin_officer` | Completes asset checklist and signs Admin clearance | No final-pay editing; no IT or Finance sign-off |
| `finance_officer` | Enters or approves gross pay, deductions, net pay, and Finance clearance | Cannot close a record alone if HR close is required; cannot sign IT or Admin |
| `auditor` | Read-only records and audit trail | No create, update, delete, export by default, or notification sending |

Name the asset role `admin_officer`, never bare `admin`, in code and policies.
Bare `admin` will eventually be confused with workspace administrator and
granted too much power.

### Clearance sign-off matrix

| Clearance | Allowed signer | Additional database guard |
| --- | --- | --- |
| Handover | `manager`, `hr_admin` | Record must be open |
| Manager | `manager`, `hr_admin` | Record must be open |
| IT | `it_officer`, `hr_admin` only as documented override | Every access checklist item true |
| Admin | `admin_officer`, `hr_admin` only as documented override | Every asset checklist item true |
| Finance | `finance_officer`, `hr_admin` only as documented override | Gross, deductions, net, and pay date state must be internally consistent |
| HR | `hr_officer`, `hr_admin` | Exit interview and file completion are HR assertions; do not let other roles sign |

Decide whether HR override is allowed at all. If it is allowed for operational
continuity, every override must create a distinct audit event type, require a
reason, and appear in an exception report. Silent HR sign-off for IT access
would destroy the value of separation of duties.

### Preferred write path

Do not let the browser update clearance, pay, closed, role, or membership
columns directly. Use narrow database functions or a trusted server API for
state transitions:

- `sign_clearance(employee_id, clearance_key)`
- `unsign_clearance(employee_id, clearance_key, reason)`
- `set_access_item(employee_id, item_key, complete)`
- `set_asset_item(employee_id, item_key, complete)`
- `set_final_pay(employee_id, gross_pay, deductions, pay_date)`
- `close_exit(employee_id)`
- `reopen_exit(employee_id, reason)`
- `invite_workspace_member(workspace_id, email, role)`
- `change_member_role(workspace_id, user_id, role)`
- `remove_workspace_member(workspace_id, user_id)`

Each function must derive the actor from `auth.uid()`, load the employee and
membership server-side, check workspace and role, validate the transition,
write the record and audit event in one transaction, and enqueue notifications
in the same transaction. Never trust `workspace_id`, `actor`, `actor_email`,
`role`, `status`, or `closed` from the client as proof of anything.

If direct table updates remain for low-risk fields, use column privileges and
triggers so a direct update cannot change protected columns. RLS decides which
rows a user can touch; it does not by itself decide which columns or state
transitions are safe.

## RLS requirements by table

General rules for every table:

- Enable RLS and force RLS where the table owner could otherwise bypass it in
  application paths.
- Revoke all privileges from `anon`. Grant only the minimum verbs to
  `authenticated`. Grant worker-only tables to the worker role or service role
  only, never to `authenticated`.
- No policy may use `true` for select, insert, update, or delete on company
  data.
- Every policy must check active workspace membership, not merely that a row
  has a `workspace_id` supplied by the client.
- Helper functions such as `is_workspace_member(workspace_id)` and
  `has_workspace_role(workspace_id, roles)` must be `stable`, use a fixed safe
  `search_path`, avoid recursive policy lookups, and be tested for revoked and
  pending members.
- `security definer` functions are privileged code. Keep them small, schema
  qualify every object, set `search_path` explicitly, revoke execute from
  `public`, and grant execute only to the intended role.
- Policies must fail closed for missing profile, pending invitation, suspended
  member, deleted workspace, and unknown role.
- Test with direct API calls as anon, each role, a member of another workspace,
  a removed member, and a user with a valid session but no membership.

### `exitdesk_profiles`

Purpose: display identity only. A profile is not an authorisation record.

Required columns: `id` referencing `auth.users(id)`, display name, avatar
reference if needed, created and updated timestamps. Do not store a global
role, workspace ID, department authority, or payroll permission on the profile.

Policies:

- Select: a user can read their own profile. Co-members may read only the
  minimum display fields needed to show who signed or who is assigned. Prefer a
  view or RPC returning `id`, display name, and workspace role for active
  co-members; do not expose email addresses to every member by default.
- Insert: only for `id = auth.uid()`, or created by a trusted signup trigger.
- Update: only own row, and only display fields. A user must not update `id`,
  email, role, workspace, verification state, or any authority field.
- Delete: no app-user delete. Account deletion is an administrative workflow
  that preserves audit attribution.

Risk: if profile creation is client-driven, an attacker can squat display
names or impersonate HR. Show verified email or member role beside names in
audit and sign-off screens, and never treat display name as identity.

### `exitdesk_workspaces`

Required columns: server-generated UUID `id`, name, slug if needed, status,
created by, created and updated timestamps, retention settings if any.

Policies:

- Select: active members only.
- Insert: authenticated user may create a workspace only through a function
  that also creates their `workspace_owner` membership in the same transaction.
  Direct insert without membership creates orphan and squatting risk.
- Update: `workspace_owner` and `hr_admin` for ordinary settings. Ownership,
  status, retention, and deletion settings require owner plus recent
  re-authentication.
- Delete: no direct app delete. Workspace closure is a controlled export,
  retention, and purge workflow.

Risk: workspace name and slug can leak company existence. Slugs must not be
guessable security boundaries, and knowing a workspace ID must grant nothing.

### `exitdesk_workspace_members`

This is the most sensitive authorisation table. Treat it like a payroll table.

Required columns: `workspace_id`, `user_id`, `role`, `status` (`invited`,
`active`, `suspended`, `removed`), invited by, invited email, invitation token
hash if invitations are stored here, accepted at, removed at, created and
updated timestamps. Unique constraint on `(workspace_id, user_id)`. Role and
status must be database enums or checked values.

Policies:

- Select: active members can see the member list needed for assignment, but
  email addresses and invitation metadata should be limited to owner and HR
  admin. A member can always see their own membership state.
- Insert: only `workspace_owner` or `hr_admin` through an invite function.
  The function must check the inviter's role, the target role, and whether the
  target role is higher than the inviter may grant. HR admin must not grant
  owner. Nobody may invite themselves into a workspace they do not administer.
- Update: only owner or HR admin through a role-change function. A user must
  never update their own role or status. The last active owner cannot be
  demoted, suspended, or removed. Role changes and removals create audit
  events.
- Delete: no hard delete through the app. Set status to `removed`, stamp
  `removed_at`, and retain the row for audit attribution.
- Invitation acceptance: token must be random, single-use, expiring, stored
  hashed, bound to the invited email and workspace, and accepted only by an
  authenticated user whose verified email matches. Accepting an invitation
  must not let the invitee choose or change the role.

Recursion warning: policies on members that query members can recurse. Use a
carefully reviewed security-definer helper or a separate authorisation lookup
that cannot be influenced by client writes. Test member select, invite, role
change, removal, and last-owner protection as every role.

Session warning: removing a member does not automatically kill every existing
browser session or refresh token in every setup. Every data request must check
active membership in RLS or the server function, so a stale session becomes
useless for ExitDesk data even before token expiry. Also revoke sessions where
the auth provider supports it.

### `exitdesk_employees`

Add `workspace_id uuid not null` referencing workspaces, `created_by`,
`updated_by`, and a `version` integer for optimistic concurrency. Keep
`owner_id` only as creator or legacy migration metadata; it must stop being
the authorisation boundary once workspaces exist. A record belongs to the
company workspace, not to the HR officer who created it, otherwise staff
departure orphans payroll records.

Policies:

- Select: active workspace members with a role that needs exit records.
  Consider field-level restriction for final pay: managers, IT, and Admin may
  need clearance state without seeing gross, deductions, and net. If every
  member can select the whole row, every member can read final pay through the
  API even if the interface hides it. Use separate views or RPC responses by
  role if payroll visibility must be narrower than record visibility.
- Insert: HR roles only, `workspace_id` must be a workspace where the actor is
  an active HR member. Server sets `created_by` and `updated_by` from
  `auth.uid()`.
- Update: no broad member update. Identity fields by HR, access checklist by
  IT, asset checklist by Admin officer, pay fields by Finance or HR under the
  pay rules, clearance transitions only through sign-off functions.
- Delete: no hard delete for real records. Use archive or void with reason,
  actor, and timestamp. If a delete function exists for mistaken test records,
  restrict it to owner or HR admin, block it for closed records, and retain an
  audit tombstone outside the employee row.
- Closed records: database trigger or transition function must reject changes
  while closed, except the controlled reopen transition with reason.
- Cross-workspace foreign keys: employee, audit, member, and outbox references
  must include workspace consistency checks so an ID from one workspace cannot
  be attached to another.

Database guards required:

- IT clearance true implies every access checklist value is true and boolean.
- Admin clearance true implies every asset checklist value is true and boolean.
- Uncompleting an access or asset item while the matching clearance is Done
  must either be rejected or atomically unsign the clearance with an audit
  event. Silent inconsistency is not acceptable.
- Closed true implies all six clearances true, final pay entered, pay date
  entered, and close actor and timestamp recorded.
- Clearance and checklist JSON values must be booleans, not strings, numbers,
  nulls, nested objects, or extra keys. Current shape checks prove keys exist;
  production checks must prove value types and reject oversized JSON.
- Gross, deductions, and net must reconcile. Prefer storing gross and
  deductions and deriving net, or add a constraint that final pay equals the
  guarded calculation. Do not allow three independently editable money fields.
- Pay date, last working day, and timestamps must be real dates with sane
  ranges. Negative, NaN-like, and absurd amounts must be rejected.
- Duplicate employee records need a warning or unique business rule. Duplicate
  names are legitimate; duplicate payroll exits for the same person and last
  working day are not.

Concurrency: two officers can open the same record and overwrite each other.
Use `version` checks or transition functions that update only from the expected
state. A stale tab must receive a conflict, not silently undo a sign-off or pay
change.

### `exitdesk_audit_events`

Add `workspace_id`, `actor_user_id`, structured `event_type`, employee ID,
optional before and after values for protected fields, reason where required,
server timestamp, and request correlation ID if available. Keep human-readable
action text for display, but do not rely on free text as the only evidence.

Policies:

- Select: active members with HR, owner, or auditor access. Decide whether
  department officers can see only events for their clearance. Audit text can
  contain reopen reasons and pay-change details, so broad member select is a
  payroll leak.
- Insert: no direct client insert in production. Audit rows should be written
  by the same trusted function or trigger that performs the state change.
  Direct insert lets a user forge a sign-off story even if they cannot change
  the employee row.
- Update: none for app users.
- Delete: none for app users. Retention purge, if ever required, is a separate
  legal and administrative process with its own approval and evidence.
- Employee deletion or archive must not cascade-delete audit history. Remove
  cascade behaviour for real records or move audit retention outside the
  employee lifecycle.
- Actor identity: server sets `actor_user_id` from `auth.uid()` and actor email
  from the verified token or profile lookup. Client-supplied actor name is
  display decoration only.
- Timestamp: server sets `created_at`; client time is untrusted.
- Integrity: consider a per-workspace hash chain or periodic signed export for
  high-assurance audit. At minimum, restrict database administrators, log
  privileged access, and back up audit data separately.

Audit events required: record created, identity edited, checklist item changed,
clearance signed and unsigned, HR override, pay entered or changed, pay date
changed, closed, reopened with reason, archived or voided, CSV imported, CSV
exported, certificate printed or downloaded, member invited, role changed,
member removed, workspace settings changed, notification queued and failed.

### Notification outbox

Suggested table: `exitdesk_notification_outbox`.

Required columns: server-generated ID, `workspace_id`, employee ID if relevant,
recipient user ID, recipient email snapshot, template key, minimal payload,
dedupe key, status (`pending`, `processing`, `sent`, `failed`, `cancelled`),
attempt count, next attempt time, locked at and locked by, sent at, last error
code, created by event ID, created and updated timestamps.

Policies:

- Select: no direct select for ordinary members. Owner or HR admin may see
  delivery status through a restricted view that hides payload and recipient
  details where possible.
- Insert: trusted transition functions only, in the same transaction as the
  state change and audit event. Browser code must not insert arbitrary
  recipients, templates, subjects, bodies, or webhook URLs.
- Update: worker only, using a dedicated worker credential or service role in
  a server environment. The worker claims rows with locking and a lease so two
  workers cannot send duplicates.
- Delete: no app delete. Retain delivery evidence under the retention policy,
  then purge payloads before metadata.

Outbox risks and controls:

- **Payroll disclosure:** notification payloads must not contain gross,
  deductions, net pay, or reopen reasons unless there is a specific approved
  need. Send a sign-in link and a generic task description instead.
- **Wrong recipient:** resolve recipients from active workspace membership at
  send time. If the recipient was removed after queueing, cancel or reroute to
  HR; do not email a former employee about another person's exit.
- **Phishing:** templates are fixed server-side. Employee names and reasons are
  escaped. Links go only to the real ExitDesk domain and require sign-in.
- **Spam and abuse:** dedupe key per event, recipient, and template; rate limit
  per workspace and recipient; cap retries with backoff; dead-letter failures
  for HR review.
- **Worker compromise:** the worker credential can read queued payloads and
  send as the company. Scope it to outbox claim and completion functions where
  possible. A full service-role key in a worker is a company-wide data key and
  must be treated as such.
- **Webhook or SSRF:** do not accept arbitrary callback URLs from workspace
  settings without an allowlist, signed payloads, timeout, redirect refusal,
  and private-network blocking.
- **Duplicate and lost mail:** use transactional outbox semantics, idempotency
  keys with the mail provider, and status transitions that survive worker
  crashes.

## Role escalation risks

The following must be explicitly tested and blocked:

1. Member updates own profile role or workspace.
2. Member inserts a membership row for themselves in another workspace.
3. HR admin grants workspace owner, or grants a role above their authority.
4. Invitee changes role during acceptance, forwards the invitation, or accepts
   with a different email.
5. Removed member uses an old session, old invitation, cached page, or direct
   API request.
6. Finance officer signs IT clearance; IT officer changes final pay; manager
   exports all payroll; auditor writes through an RPC that forgot role checks.
7. HR override signs every clearance silently and closes a record alone.
8. User supplies another workspace ID to an RPC that checks membership in the
   supplied workspace but loads the employee by ID without workspace scope.
9. Security-definer helper returns true because of null handling, stale member
   status, or an unsafe `search_path`.
10. Service-role key, database password, JWT secret, or worker credential leaks
    through frontend environment variables, logs, screenshots, or repository
    history.
11. CSV import creates records in a workspace the importer cannot administer, or
    imports role and clearance columns that bypass sign-off.
12. Notification worker trusts payload recipient or template fields written by a
    lower-privileged user.

Separation of duties decision: for real payroll, the person who enters final
pay should not be the only person who can approve Finance clearance and close
the record. If the company is too small for full separation, document the
exception, require HR admin close, and produce a weekly exception report of
records where one actor performed every sensitive step.

## Workspace membership risks

- **Owner departure:** every workspace needs at least two recovery-capable
  administrators or a documented break-glass process. The last owner cannot be
  removed by ordinary workflows.
- **Orphaned records:** employees belong to the workspace, not the creator.
  Removing a member must not delete or hide company records.
- **Invitation to the wrong person:** show workspace, role, inviter, and expiry
  before acceptance. Expire invitations quickly. Revoke pending invitations
  when the inviter leaves or the role changes.
- **Domain trust:** matching an email domain is not proof of employment or role.
  Do not auto-join users to a workspace by domain without HR approval.
- **Shared accounts:** one HR login used by a whole team destroys attribution.
  Require individual accounts, MFA for owner and HR admin, and preferably SSO
  for company deployment.
- **Support access:** vendor or developer access to a production workspace must
  be time-bound, approved, visible to the owner, and audited. No silent
  support impersonation.
- **Test and demo separation:** demo accounts and seeded records must never be
  members of a real workspace. Production must not contain demo employees,
  demo passwords, or a public sign-up path into company data.

## Frontend and browser rules

The browser is an untrusted display and input device. Hiding a button is not
authorisation.

Never put any of the following in frontend code, `VITE_` variables, local
storage, session storage, URLs, analytics events, error reports, or repository
files:

- Supabase service-role key, database password, JWT secret, personal access
  token, worker credential, mail-provider secret, webhook signing secret, or
  private API keys.
- Demo or shared account passwords.
- Invitation tokens after acceptance, password-reset tokens, or session tokens
  in URLs that can be logged or shared.
- Real employee or payroll records in demo seed data, fixtures, screenshots, or
  test snapshots.
- Authorisation decisions that the server does not repeat.
- Full audit payloads, final-pay exports, or CSV files cached beyond the
  immediate user action.

The Supabase anon or publishable key may be in the frontend only because RLS
and grants decide access. It is not a secret, but it is also not protection.
Every table, view, RPC, storage bucket, and realtime channel reachable with
that key must be reviewed.

Signed-out demo mode must be clearly separated from production. Before real
data launch, either remove demo mode from the production domain or isolate it
so real records can never be typed into local storage by mistake. Browser
storage is readable by any script running on the origin and survives on shared
computers. A content security policy, dependency review, and XSS testing are
therefore payroll controls, not polish.

Exports need server-side authorisation, audit events, rate limits, and a
warning that the file contains payroll data. Consider watermarking exports with
workspace, actor, and timestamp. Disable export for roles that do not need it.

## Authentication and session requirements

- Invite-only account creation for company workspaces. Public sign-up, if kept
  for a separate trial product, must not join or discover company workspaces.
- Verified email before membership acceptance.
- MFA required for workspace owner and HR admin; strongly recommended for
  Finance. SSO and SCIM are later hardening for larger deployments, but account
  recovery must be designed before launch.
- Short enough session lifetime for HR data, refresh-token rotation, sign-out
  on role removal where supported, and RLS checks on every request regardless
  of session age.
- Password reset and invitation emails must not reveal whether an account or
  workspace exists.
- Rate limit sign-in, invitation acceptance, password reset, export, import,
  and notification-triggering actions.
- Auth events, role changes, and failed authorisation attempts should be
  logged without recording passwords, tokens, or payroll payloads.

## Privacy, retention, and operations

ExitDesk will hold Nigerian employee and payroll data, and access state for
patient systems. Before real use, the company needs a lawful basis, privacy
notice, retention schedule, data-subject request process, processor terms with
Supabase and any mail provider, and a decision on data region and backups.
This review does not replace Nigerian data-protection advice.

Operational must-haves:

- Dedicated Supabase project and organisation access for production, separate
  from portfolio, assessment, staging, and personal projects.
- Least-privilege database administrators, named access, MFA, and removal when
  staff leave.
- Automated backups with tested restore, point-in-time recovery if the plan
  supports it, and a restore drill that proves audit history survives.
- Migration review, staging environment with synthetic data, and rollback plan.
  Never test migrations first on real payroll data.
- Monitoring for failed sign-ins, RLS denials, role changes, exports, outbox
  failures, database errors, and unusual bulk reads.
- Incident plan for compromised HR account, wrong notification recipient,
  payroll export leak, and patient-system access left open after exit.
- Dependency and secret scanning in CI, lockfile review, and no production
  secrets in Git history.
- Accessibility and mobile testing, because a control HR cannot use correctly
  under time pressure will be bypassed operationally.

## Required security tests

Build an automated RLS and transition test suite using synthetic users. At
minimum, prove:

1. Anon cannot select, insert, update, or delete any company table.
2. Member of workspace A cannot read or write workspace B employees, audit,
   members, profiles beyond allowed display data, or outbox rows.
3. Removed, suspended, invited, and expired-invitation users cannot read data.
4. Each role can sign only its clearance; HR override requires reason and
   creates an exception audit event.
5. IT sign-off fails until every access item is true; Admin sign-off fails
   until every asset item is true; uncompleting an item cannot leave a false
   Done state.
6. Close fails with any clearance pending, blank pay, missing pay date, or
   inconsistent money fields.
7. Closed record cannot be edited, deleted, or reopened without reason and HR
   authority.
8. Finance pay changes are blocked for manager, IT, Admin, and auditor roles.
9. Profile and membership writes cannot escalate role, including direct API
   calls and invitation acceptance manipulation.
10. Audit insert cannot be forged directly; audit update and delete affect zero
    rows or are denied; actor and timestamp are server-set.
11. Outbox rows cannot be inserted or read by ordinary members; worker cannot
    send to removed members or external recipients from payload manipulation.
12. CSV import cannot set clearance, closed, role, workspace, or final-pay
    approval state beyond the importer's authority.
13. Concurrent sign-off and pay edits conflict safely instead of overwriting.
14. Export is denied for roles without export permission and audited for roles
    with it.
15. Last owner cannot be removed or demoted; ownership transfer requires
    re-authentication and audit.

## Pre-launch checklist

### Must fix before real employee data

- [ ] Move production to a dedicated Supabase project with named administrators,
      MFA, backups, restore drill, and no demo accounts or demo records.
- [ ] Replace owner-only authorisation with workspace membership and
      workspace-scoped roles. Add `workspace_id` to employees, audit, and
      outbox, with composite consistency checks.
- [ ] Implement RLS and grants for profiles, workspaces, members, employees,
      audit, and outbox exactly as specified, with direct API tests for anon,
      every role, another workspace, and removed members.
- [ ] Make role and membership changes impossible through profile updates,
      self-invitation, invitation manipulation, or direct member-table writes.
- [ ] Enforce clearance sign-off by department role in database functions or
      triggers, including HR override reason and exception audit.
- [ ] Enforce IT access and Admin asset completion, all-clearance closing,
      money reconciliation, boolean JSON values, and closed-record locking in
      the database.
- [ ] Restrict final-pay visibility and editing by role. Do not rely on hiding
      fields in React while the API returns the whole row.
- [ ] Make audit writes server-generated, append-only, server-stamped,
      attributable to `auth.uid()`, and retained when employees are archived.
      Remove cascade deletion of audit history.
- [ ] Replace hard delete with archive or void, reason, and tombstone audit.
      Protect closed records from delete.
- [ ] Build notification outbox with trusted insert, worker-only claim and
      completion, dedupe, retry limits, recipient re-check at send time, fixed
      templates, and no payroll payload by default.
- [ ] Invite-only onboarding, verified email, MFA for owner and HR admin,
      session revocation checks, rate limits, and individual accounts only.
- [ ] Remove or isolate signed-out demo mode on the production domain so real
      records cannot be entered into browser storage.
- [ ] Add optimistic concurrency or transition-state checks for sign-off, pay,
      close, and reopen.
- [ ] Audit and restrict CSV import, CSV export, certificate generation, and
      reminder copy. Import must not bypass sign-off or workspace authority.
- [ ] Complete privacy notice, retention schedule, processor review, incident
      plan, monitoring, and tested backup restore.
- [ ] Run the required security test suite in CI against a staging database
      with synthetic workspaces before every production migration.

### Later hardening

- [ ] SSO, SCIM provisioning and deprovisioning, and hardware-key MFA for
      privileged roles.
- [ ] Dual approval for final-pay changes above a threshold and for HR override
      sign-off.
- [ ] Hash-chained audit events or periodic signed audit exports.
- [ ] Field-level encryption or tokenisation for especially sensitive payroll
      fields, with a key-management design that does not break reporting.
- [ ] Anomaly alerts for bulk reads, unusual exports, repeated RLS denials, and
      off-hours role changes.
- [ ] Data-loss-prevention controls for exports, expiring download links, and
      export watermarking.
- [ ] Formal penetration test and Nigerian data-protection review before selling
      or rolling out beyond the first company.
- [ ] Regional data-residency options, customer-managed keys, and contractual
      audit access for larger health organisations.

## Final recommendation

Ship the workspace layer only when a hostile signed-in user, using direct API
calls rather than the interface, still cannot cross a workspace, promote a
role, sign another department's clearance, change final pay, forge audit
history, or make the notification worker email payroll data. Until that test
passes, ExitDesk should remain a demo and assessment product, however polished
the interface looks.
