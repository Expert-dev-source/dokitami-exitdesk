# ExitDesk Polish Review: Performance and Correctness

Wave 6, Agent 14. Scope: existing features only. No new features proposed.
Reviewed `src/App.tsx` (1,399 lines), `src/domain.ts`, `src/cloud.ts`,
`package.json`, and the current production bundle sizes.

Current bundle: main JS 191 kB (59 kB gzip), Supabase chunk 232 kB
(61 kB gzip), CSS 9.4 kB (2.8 kB gzip). Dependencies are already lean:
React, ReactDOM, Supabase. The wins below are in how the existing code
runs, not in removing libraries.

## Top five fixes

1. Cloud sync re-uploads everything on every edit, including a sequential
   RPC for every audit event ever recorded.
2. The lazy Supabase chunk is downloaded on page mount for every visitor,
   including demo users who never sign in.
3. Reset demo, clear workspace and delete can resurrect or overwrite cloud
   records because sync only upserts and races with deletes.
4. Every keystroke re-renders the whole page and rewrites all of
   localStorage; there is no memoised employee card.
5. Role checks are missing on existing controls: any role can toggle IT
   access and Admin assets, and edit pay fields, in the UI.

## Ranked findings

### 1. Cloud sync is O(all records + all audit history) per edit

- Where: sync effect in `src/App.tsx`, debounced 800 ms on `employees`.
- Impact: typing one character in a pay field, exit interview or asset
  notes triggers, 800 ms later, an upsert of every employee, an upsert of
  every final pay row, then one awaited `exitdesk_log_audit` RPC per audit
  event per employee, sequentially. Audit history only grows, so sync gets
  slower forever and can take seconds on a real workspace. It also burns
  Supabase requests for data that did not change.
- Fix shape: track dirty employee ids and already-synced audit event ids
  in refs. Upsert only changed employees and pay rows. Send only new audit
  events, and send them with `Promise.all` or one batched RPC. Keep the
  800 ms debounce.
- Risk: low to medium. Dirty tracking must also mark records dirty after
  cloud load failure so a retry still sends them. Test sign-in, edit,
  refresh, and confirm only the changed record moves.

### 2. Supabase chunk loads on mount, defeating the lazy split

- Where: first `useEffect` dynamically imports `./supabaseClient` to call
  `getSession()` on every page load.
- Impact: every visitor, including demo and assessment reviewers who never
  sign in, downloads and parses 232 kB (61 kB gzip) of Supabase code
  before the page is fully interactive. That is larger than the app chunk
  itself and is the single biggest first-load cost on a slow phone
  connection.
- Fix shape: only import Supabase when there is evidence of a session
  (check for the Supabase auth token key in localStorage first) or when
  the user clicks Sign in. Demo mode then never pays for the chunk.
- Risk: low. Must keep the signed-in-on-refresh path working: token
  present means import and restore session exactly as today.

### 3. Reset, clear and delete fight cloud sync

- Where: `resetDemo`, `clearWorkspace`, delete handler, sync effect.
- Impact: signed in, Reset demo data upserts the five demo records into
  the real cloud workspace. Clear workspace upserts nothing and deletes
  nothing in cloud, so a refresh resurrects every record the user just
  cleared. Delete fires a cloud delete, but a pending debounced sync
  holding the pre-delete list can upsert the record back. Delete also
  filters `.eq('owner_id', cloudUser.id)`, so a workspace record owned by
  a teammate is not deleted in cloud at all, and the error is ignored.
  Undo delete restores locally and relies on the next sync to reinsert.
- Fix shape: disable or confirm-with-cloud-warning Reset and Clear while
  signed in. Make delete remove the id from any pending sync payload, or
  cancel the pending sync timer on delete. Delete by id plus workspace
  scope and surface errors in the notice.
- Risk: medium. Behaviour change users can see, so wording matters.
  Verify delete, undo, clear and reset both signed out and signed in.

### 4. Whole-page re-render and localStorage rewrite per keystroke

- Where: single `App` component; `employees` state; localStorage effect.
- Impact: typing in Search, a pay field, exit interview or asset notes
  re-renders dashboard, Next Actions, self-service, analytics, operations
  panels, toolbar and every employee card. The same keystroke also runs
  `JSON.stringify` over all employees including full audit arrays and
  writes localStorage synchronously on the main thread. Fine at five demo
  records, visibly janky at a few hundred records on a low-end phone,
  which is the real usage target.
- Fix shape: extract a memoised `EmployeeCard` component with stable
  callbacks (`useCallback` handlers taking employee id), memoise the
  dashboard and operations panels, and debounce the localStorage write
  (for example 300 ms) with a flush on unmount and `beforeunload`.
  Keep search input state local to the filters card if practical, or at
  minimum debounce the filter computation.
- Risk: medium. Card extraction touches most of the JSX. Do it as a pure
  move first, confirm identical rendering, then add memoisation.

### 5. Role enforcement gaps in existing controls

- Where: `toggleAccess`, `toggleAsset`, pay inputs, exit interview box.
- Impact: `toggleClearance` checks `canSignClearance`, but any role can
  toggle IT access revocation and Admin asset checkboxes, which is the
  evidence behind those sign-offs. Any role can also type into gross pay,
  deductions and pay date in the UI; cloud RLS protects the pay table,
  but locally and in demo mode the values change, and a non-Finance cloud
  sync still upserts the employee row. Asset serials are hidden from
  non-HR roles because they sit inside the HR-only exit interview block,
  so Admin, the role that needs serials, cannot see or edit them.
- Fix shape: gate access toggles to IT or HR, asset toggles and asset
  notes to Admin or HR, pay inputs to Finance or HR, matching the
  database rules. Move asset notes out of the HR-only block. Show a
  notice like the clearance one instead of silently disabling.
- Risk: low. Demo role selector makes this easy to verify per role.

### 6. Cloud load is five sequential round trips with unbounded audit

- Where: cloud load effect in `src/App.tsx`.
- Impact: profile, employees, memberships, final pay and audit are
  awaited one after another, so sign-in waits for five serial network
  trips. Audit uses `select('*')` with no limit, downloading the entire
  audit history of the workspace on every sign-in, then joins with
  `payRows.find` and `auditRows.filter` inside the employee map, which
  is O(employees x pay rows) and O(employees x audit events).
- Fix shape: fetch profile, memberships, employees, pay and audit in
  parallel with `Promise.all` once the user id is known. Select only
  needed columns. Build `Map`s keyed by employee id for the joins. Cap
  audit load per record to the latest events the UI shows (12) plus a
  count, since the card only renders 12.
- Risk: low to medium. Parallel fetch must preserve the empty-workspace
  seeding decision and error messages. Audit cap changes the signed
  events count unless a count is fetched separately.

### 7. Empty cloud workspace seeds demo records, and workspace id can be null

- Where: cloud load effect, empty rows branch; sync effect payload.
- Impact: a brand-new real cloud user with zero employees gets the five
  labelled demo records written into their workspace by the first sync.
  In that branch memberships are never fetched, so `workspaceId` stays
  null and seeded rows sync with `workspace_id: null`, outside workspace
  RLS sharing. The same null-workspace sync can happen if a user edits
  quickly before membership load finishes.
- Fix shape: fetch membership before deciding to seed, set `workspaceId`
  first, and only seed demo records for the known demo account or behind
  an explicit confirm. Block sync until workspace id is resolved.
- Risk: medium. Seeding behaviour is visible in the demo account today;
  keep that account working while stopping accidental seeding for others.

### 8. Sync races: overlapping syncs can overwrite newer data

- Where: sync effect, no in-flight guard or cancellation.
- Impact: a slow sync started from an older `employees` snapshot can
  finish after a newer edit and upsert stale values over it. Signing out
  mid-sync can write cloud data after the demo workspace is restored.
  `setSyncStatus('Cloud saved')` can also fire from a stale run.
- Fix shape: keep a sync sequence number or `AbortController`-style flag;
  only the latest run may write status, and skip starting a new run while
  one is in flight, re-running once with the newest snapshot instead.
  Cancel pending sync on sign-out.
- Risk: low to medium. Needs a slow-network test to prove ordering.

### 9. Search and filter behaviour

- Where: `visible` memo, role chips, `jumpTo`.
- Impact: search matches only name, department and exit type, with no
  diacritic folding, so searching an accented name or a pay date finds
  nothing. `jumpTo` from Next Actions sets search to the employee name
  but does not clear the role filter, so if a role queue is active the
  card may not render and the 60 ms scroll silently does nothing.
  Duplicate names make jump ambiguous. Role chip pending counts are
  recomputed inline on every render, six full scans, outside any memo.
- Fix shape: clear role filter in `jumpTo` and scroll after render with
  `requestAnimationFrame` or an effect keyed on the target id. Memoise
  role pending counts. Normalise search text once per employee with
  `toLowerCase` and diacritic stripping in a memo, not per keystroke.
- Risk: low.

### 10. Repeated domain scans on every render

- Where: `src/domain.ts` aggregations called from `App`.
- Impact: `dashboardTotals` makes four passes, `offboardingAnalytics`
  makes many more, `bottleneck` scans open records six times,
  `nextActions`, `payRun` and `departmentRisk` each scan again, and
  `isOverdue` recomputes `getStatus` and `isFullyCleared` per call.
  All are memoised on `employees`, so this is per edit, not per frame,
  but one keystroke in a pay field recomputes every aggregate over every
  record. `formatNGN` also builds locale formatting on every call, many
  times per render.
- Fix shape: compute per-employee derived values once (status, cleared
  count, overdue) in a single memoised pass and pass them into the
  aggregations, or fold the aggregations into fewer passes. Cache one
  `Intl.NumberFormat('en-NG', ...)` instance for `formatNGN`.
- Risk: low, but domain functions have 247 tests pinning behaviour;
  keep signatures and outputs identical.

### 11. Pay input editing fights the user

- Where: `setPayField` and controlled number inputs.
- Impact: the input value is the parsed number, so typing `808000.50`
  loses the trailing decimal point and zeros while typing, and clearing
  then retyping is jumpy. Deductions larger than gross silently clamp
  net pay to zero with no warning. Negative input is silently ignored.
  There is no audit event for pay changes, unlike clearances.
- Fix shape: keep a local string state per pay field while focused,
  commit the parsed number on change or blur, and show a small warning
  when deductions exceed gross instead of clamping silently. Add pay
  changes to the existing audit trail on blur, not per keystroke.
- Risk: low to medium. Careful with Closed-record locking and the
  Final Pay Guard warning, which read `finalPay` live.

### 12. Exit interview and asset notes write on every keystroke

- Where: exit interview inputs and asset notes input.
- Impact: each keystroke updates `employees`, which re-renders
  everything, rewrites localStorage and schedules a full cloud sync
  (finding 1). `completedAt` is restamped on every keystroke, so it
  records last typing time, not completion. Rating accepts values
  outside 1 to 5 and NaN from an empty field is stored as 0 without
  feedback.
- Fix shape: local draft state per card with commit on blur, clamp or
  validate rating with a hint, and set `completedAt` only when the
  interview first becomes complete.
- Risk: low.

### 13. Accessibility gaps in existing controls

- Where: toolbar auth form, progress bar, role chips, file import,
  notice, form errors, clearance buttons.
- Impact: cloud email and password inputs have placeholder text only, no
  label and no `autoComplete`, so screen readers and password managers
  struggle. The progress `div` has `aria-label` but no
  `role="progressbar"` or values, so it is not announced as progress.
  Role queue chips do not expose `aria-pressed`. The Import CSV file
  input is `hidden`, so keyboard users cannot focus or activate it.
  Disabled Close, Edit and Delete buttons explain themselves only via
  `title`, which touch and keyboard users may never see. The notice uses
  `role="status"` while containing Undo and Dismiss buttons, and form
  errors are not linked to fields with `aria-describedby` or moved to
  focus.
- Fix shape: add real labels or `aria-label` plus `autoComplete="email"`
  and `current-password`; add progressbar role and values; add
  `aria-pressed` to chips; make the file input visually hidden but
  focusable with a visible focus style on the label; put the close
  unlock hint as visible text (it partly exists) instead of title only;
  link form errors to the form and focus the first invalid field.
- Risk: low. Pure attribute and CSS focus changes, no behaviour change.

### 14. Reminder outbox duplicates and does not persist status

- Where: `generateReminders`, Mark sent button.
- Impact: every click on Queue reminders queues the same top actions
  again, so duplicates pile up locally and in the cloud outbox table.
  Cloud insert errors are ignored while the notice still claims success.
  Mark sent only updates local state; the cloud row stays `queued`, so
  status is wrong after refresh or on another device.
- Fix shape: skip actions that already have a queued reminder for the
  same employee and owner, check the insert result before showing the
  success notice, and update the cloud row when Mark sent is clicked.
- Risk: low.

### 15. Date handling is inconsistent around midnight

- Where: `offboardingAnalytics` and `tasksForEmployee` default `today`
  from `toISOString()` (UTC), while `isOverdue` uses local date.
- Impact: in Nigeria (UTC+1) between midnight and 1am, analytics ageing
  and task escalation use yesterday while overdue flags use today, so
  panels can disagree for an hour each night.
- Fix shape: one shared `todayLocal()` helper used by every default.
- Risk: low. Analytics tests pass explicit dates, so they should not move.

### 16. Local data validation is shallow

- Where: `isEmployee` and `normalise` in `src/App.tsx`.
- Impact: stored records with NaN pay, invalid dates, malformed
  checklists, audit or exit interview pass validation and can produce
  wrong totals or render errors later. `normalise` also assumes the
  email access item is already revoked (`email: true`) for any record
  missing an access checklist with IT pending, which overstates
  deprovisioning evidence.
- Fix shape: validate numbers with `Number.isFinite`, date shape, and
  checklist, audit and interview shapes in `isEmployee`; default missing
  access items to false, not true.
- Risk: low to medium. Stricter validation could drop a user's stored
  record instead of repairing it; prefer repairing field by field.

### 17. Smaller correctness and polish items

- Auth listener subscription is never unsubscribed; sign-in has no
  pending state, so double submits are possible. Impact: minor leaks and
  duplicate requests. Fix: return the unsubscribe from the effect and
  disable Sign in while a request is in flight. Risk: low.
- CSV import parses the whole file on the main thread with no size
  limit and no duplicate check against existing records. Impact: a large
  file freezes the page; re-importing duplicates everyone. Fix: cap file
  size with a clear message and reuse the duplicate name plus department
  check from the add form. Risk: low.
- Certificate print uses a fixed 80 ms timeout after setting state.
  Impact: on a slow device print can fire before the certificate
  renders. Fix: print from an effect after `certificateId` renders.
  Risk: low.
- `employeeToRow` in `src/cloud.ts` includes pay fields that `App` then
  overrides to null, and workspace, exit interview and asset notes are
  bolted on outside the typed row. Impact: easy to reintroduce pay data
  into the employee table by accident. Fix: make the row type match what
  is actually sent, with pay fields removed and the extra fields typed.
  Risk: low, but cloud mapping tests pin the current shape and need
  updating with it.
- Audit arrays grow without bound in localStorage and in memory; only
  12 render. Impact: long-lived workspaces slow every save and sync.
  Fix: cap stored audit per record locally to a sane number while cloud
  keeps the full append-only history. Risk: medium, because local demo
  mode would lose old events; label it in the audit summary.
- `tasksForEmployee` treats an invalid last working day as due soon.
  Impact: bad dates look urgent instead of flagged. Fix: invalid date
  gets normal escalation and the card already shows the raw value.
  Risk: low.

## What is already good, do not regress

- Supabase is code-split into its own chunk; finding 2 is about when it
  loads, not whether it is split.
- Aggregations are memoised on `employees`; search filtering is memoised.
- Audit rendering is capped at 12 events per card.
- Clearance buttons use `aria-pressed`; checklists use real fieldsets
  and labels; most inputs have visible labels.
- Dependencies are minimal and current; no heavy UI or chart library.
- Domain logic is pure and heavily tested, so the refactors above can be
  verified against the existing 247 tests.
