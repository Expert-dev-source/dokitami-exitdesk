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

Bonus features are implemented: search, edit employee without wiping clearances, and an overdue flag. Exact status rules are in `docs/SPEC.md`. Wave 1 logic is covered by 95 automated tests in `tests/domain.test.ts`; wave 2 test results are recorded by the orchestrator after integration.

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
- Browser `localStorage` for persistence.

## Persistence

Employee records, clearance states, sub-checklists, final pay figures, and audit entries are saved in the browser with `localStorage` and survive a page refresh on the same browser and device. There is no server database in this assessment build: clearing site data, switching browser, or switching device starts from an empty or demo state. Do not enter real salary or personal data.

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
- **localStorage only**: data lives in one browser. There is no cloud sync, backup, or shared HR workspace, and clearing site data removes records and their audit trail.
- **No accounts**: there is no sign-in. The operator name on a signed clearance is self-entered, not authenticated, and role queues are views of open work, not permissions. Anyone with the browser can sign a clearance, edit records, or clear storage, so the audit trail is an operational record, not tamper-proof evidence.
- **Reminders are copy-ready text**: ExitDesk prepares the message; sending it by email, chat, or any other channel is still a human step. Nothing is sent automatically.
- **CSV import is local validation**: rows are checked in the browser against the template before import. There is no server-side deduplication against an HR system of record.
- **Not production HR software**: before real use it would need authenticated accounts with department roles (only IT signs IT, only Finance signs Finance), a server database with row-level security and an append-only audit store, backups, monitoring, and a data-retention and privacy notice.

## Project structure

- `src/`: app source (Build agent, wave 2 upgrade integrated by the orchestrator).
- `tests/`: automated checks (QA agent, wave 2 Upgrade QA).
- `docs/SPEC.md`: product spec and status rules (Spec agent).
- `docs/AGENT_MAP.md`: who did what across wave 1 and wave 2.
- `docs/POLISH.md`: UI polish verification checklist.
- `docs/AGENT_LOG.md`: verbatim agent briefs, session IDs, returns and merge decisions.
- `docs/QA_LOG.md`: QA browser checklist and ranked risks.
