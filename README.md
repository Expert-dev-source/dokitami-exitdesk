# Dokitami ExitDesk

Mini Employee Offboarding Tracker, built for the Dokitami Spin Agents assessment.

ExitDesk helps HR see, for every departing employee, which clearances are still blocking their exit, which access and assets are still outstanding, and whether final pay is safe to release. It is a single-page operations tracker: add the employee, work the six clearances with signed audit entries, clear the IT and Admin sub-checklists, guard the final pay calculation, and close the record when nothing is left outstanding.

## Required features

1. **Add employee**: name, department, exit type, and last working day.
2. **Clearance checklist**: Handover, Manager, IT, Admin, Finance, and HR, each marked Done or Pending.
3. **Automatic status**: Not Started (0 of 6 done), In Progress (1 to 5 done), Ready for Final Pay (all 6 done), Closed (all 6 done, final pay and pay date entered, record closed by HR).
4. **Final pay**: amount in NGN plus pay date, with the note: "Final pay will be paid when salaries are paid, except where stated otherwise by Management."
5. **Dashboard**: total exits, fully cleared count, and total final pay.
6. **Filters**: filter the list by status or by department.

Bonus features are implemented: search, edit employee without wiping clearances, and an overdue flag. Exact status rules are in `docs/SPEC.md`. Logic is covered by 117 automated tests across `tests/domain.test.ts` and `tests/upgrade.test.ts`.

## Operations layer

Wave 2 turned the tracker from a checklist into an offboarding operations desk:

- **Signed clearance audit trail**: each clearance sign-off records the operator name and timestamp. Reopening a closed record requires a reason, and the reopen is written to the same trail, so HR can see who signed what, when, and why a finished record was opened again.
- **IT access revocation sub-checklist**: email, patient systems, messaging, CRM, and VPN access must each be revoked before IT clearance can be marked Done. A single IT tick can no longer hide a live patient-system login.
- **Admin asset checklist**: ID card, keys, laptop, and phone must each be returned before Admin clearance can be marked Done.
- **Final Pay Guard**: gross pay and deductions are entered separately and net final pay is calculated, not typed. Entering pay while Finance clearance is still Pending raises a warning, so money is not prepared for release before Finance has checked loans and final figures.
- **Final pay run**: payments are grouped by pay date, with blocked money flagged where a record is fully cleared but pay details are missing, or pay is entered before Finance clearance. HR sees what is safe to pay on each date and what is stuck.
- **CSV import and export**: employees can be imported from CSV using a downloadable template, with row validation and skipped rows reported instead of silently dropped. Export writes the current records to CSV with spreadsheet formula-injection sanitisation, so a name starting with `=`, `+`, `-`, or `@` cannot execute as a formula when the file is opened.
- **Role queues and bottleneck panel**: open work is grouped by the team that owns it (HR, Manager, IT, Admin, Finance), and the bottleneck panel shows which clearance is blocking the most open exits, so HR chases the team that is actually holding up exits.
- **Department risk panel**: open exits, high-risk exits, and final pay at risk are summarised by department.
- **Copy-ready reminders**: for each pending clearance, ExitDesk generates reminder text HR can copy and send to the clearance owner, naming the employee, the pending item, and the last working day.
- **Printable clearance certificate**: each employee record can produce a printable clearance certificate summarising the six clearances, sign-offs, final pay, and status.
- **Undo delete**: deleting a record can be undone, so a misclick does not destroy an exit record and its audit trail.

## Signature feature: Next Actions

Most offboarding trackers only show a list. ExitDesk also answers "what must HR do next?"

The Next Actions panel turns the raw records into a prioritised queue, for example:

- Overdue exits where IT access is still live, so revocation of email and patient systems is chased first.
- Fully cleared employees whose final pay or pay date is still blank, so pay is not silently blocked.
- Pay entered before Finance clearance, flagged before money moves.
- Exits approaching their last working day with clearances still open.

Each action names the employee, the blocking clearance or missing field, and why it is urgent, so HR can work the queue top-down instead of scanning every card. The role queues, bottleneck panel, department risk panel, and final pay run sit alongside it, so the same records can be read by owner, by blocker, by department, or by pay date.

## How to run

```bash
npm install
npm run dev
```

Then open the local URL Vite prints in the terminal.

## Stack

- React, Vite, and TypeScript.
- Custom CSS, no heavy UI library, so first paint stays fast.
- Supabase Postgres and Auth for the signed-in cloud workspace, with row level security on every table.
- Browser `localStorage` for the signed-out demo workspace.

## Backend and persistence

ExitDesk has two workspaces:

- **Demo workspace, signed out:** labelled demo records and any changes stay in browser `localStorage` on that device. This keeps the assessment reviewable without an account. Do not enter real salary or personal data here.
- **Cloud workspace, signed in:** employee records and audit events are stored in Supabase Postgres in isolated `exitdesk_` tables inside the existing portfolio Supabase project, approved by the candidate for this assessment build. Sign-in is required and there is no public sign-up in the app. A demo cloud account is used for assessment review; its credentials are not in this repository.

### Tables and row level security

Row level security is enabled on every ExitDesk table:

| Table | Holds | Access rule |
|---|---|---|
| `exitdesk_employees` | Employee exit records: identity fields, six clearances, IT access and Admin asset checklists, gross pay, deductions, net final pay, pay date and closed state | A signed-in owner can read and write only rows where the row owner is that user. Other users cannot read, insert, update or delete those rows through the app API. |
| `exitdesk_audit_events` | Signed clearance events, access and asset changes, close and reopen events with actor name and timestamp | Append-only for the owner: the owner can read and insert own audit events. There is no update policy and no delete policy, so audit history cannot be edited or removed through the app API. |

Anonymous access has no matching policy on either table, so anonymous reads return zero rows. The closed-record lock is also enforced in the database by a trigger, not only in the UI: a Closed employee row cannot be changed until it is reopened through the allowed path.

The schema, policies and trigger live in a migration under `supabase/migrations/`. The frontend is configured with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` only. The anon key is safe to expose only because row level security decides what each request may touch. No service role key belongs in the frontend, this repository, or any `VITE_` variable, because a service role key bypasses row level security.

Backend verification, including live owner versus anonymous access checks, is recorded by the orchestrator after integration. This README describes the intended security model; it is not itself proof that a deployment was checked.

## Brand colours

Dokitami navy and green, kept consistent across the app:

| Colour | Hex | Used for |
|---|---|---|
| Navy | `#0B1F35` | Header, headings, primary text surfaces |
| Royal blue | `#1450B4` | Links, accents, wordmark treatment |
| Green | `#00A651` | Done states, primary accents, ticks |
| Pale mint | `#EAF7F0` | Soft panels and highlighted backgrounds |

## Honest limits

- **Demo data**: any pre-loaded employees are clearly labelled demo records for assessment review, not real Dokitami staff.
- **Demo workspace is local**: signed-out data lives in one browser, and clearing site data removes those records and their audit trail. Cloud records belong to the signed-in account that owns them.
- **Sign-in is not department authorisation**: the cloud workspace is sign-in only with no public sign-up, and row level security separates one account's records from another's. Inside one account, the operator name on a signed clearance is still self-entered, and role queues are views of open work, not permissions. Only IT signing IT and only Finance signing Finance are not yet enforced by account role.
- **Reminders are copy-ready text**: ExitDesk prepares the message; sending it by email, chat, or any other channel is still a human step. Nothing is sent automatically.
- **CSV import is local validation**: rows are checked in the browser against the template before import. There is no server-side deduplication against an HR system of record.
- **Demo cloud account**: the seeded cloud account exists for assessment review with demo records, not real Dokitami staff data.
- **Not production HR software yet**: real HR use needs invite-only accounts managed by an admin, department approver roles, password recovery and account lifecycle controls, backups, monitoring and alerting, audit retention rules, and a data-retention and privacy notice covering salary and access data.

## Project structure

- `src/`: app source (Build agent, wave 2 upgrade integrated by the orchestrator).
- `tests/`: automated checks (QA agent, wave 2 Upgrade QA).
- `docs/SPEC.md`: product spec and status rules (Spec agent).
- `supabase/migrations/`: ExitDesk tables, row level security policies and the closed-record lock trigger.
- `docs/AGENT_MAP.md`: who did what across waves 1, 2 and 3.
- `docs/POLISH.md`: UI polish verification checklist.
- `docs/AGENT_LOG.md`: verbatim agent briefs, session IDs, returns and merge decisions.
- `docs/QA_LOG.md`: QA browser checklist and ranked risks.


## Production layer

Workspace membership with department roles, role-enforced clearance sign-off in the UI and database, final pay stored in a separate RLS table readable only by HR and Finance roles, server-generated audit events through a database function with no direct client insert, profile role escalation blocked by trigger, notification outbox for reminders, database guards for access, assets and Closed state, and GitHub Actions CI running tests and build on every push. Security review and pre-launch checklist: `docs/PRODUCTION_SECURITY.md`. Real employee data still requires invite-only account provisioning, backups, monitoring, retention rules and a privacy notice before launch.

Analytics, exit interview with HR-only visibility, asset serials, employee self-service exit view and task escalation levels are included. Competitor gap review: `docs/COMPETITOR_GAP.md`.
