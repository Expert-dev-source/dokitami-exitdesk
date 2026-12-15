# Dokitami ExitDesk: QA Log (Agent 3, Test and QA)

Date: 15 December 2026
Scope: tests/domain.test.ts plus this log. Written in parallel with the Build
agent, before seeing src/. Tests encode the behaviour the brief requires. A
failing test at merge time is a finding for the orchestrator, not a reason to
weaken the test quietly.

## Test result

Real run by Agent 3 on 15 December 2026, after src/domain.ts landed from the
Build agent: `npm install` (first attempt errored, retry succeeded, 97
packages), then `npm test`: 1 test file passed, 36 of 36 tests passed
(Vitest 2.1.9, 742ms). The orchestrator should still re-run `npm test` on
the final merged tree before submitting, since Build may change domain.ts
after this log was written.

Contract drift check at that run: no conflict. Build's isOverdue accepts an
ISO string or a Date, and dashboardTotals returns the three required keys
(totalExits, fullyCleared, totalFinalPay) plus extra closed and overdue
counts. QA's empty-list test uses objectContaining so the extra keys are
fine. Items 9 and 10 below stay in the log as the risks they were before
the run, now resolved in Build's favour.

## What the unit tests cover

- Status at 0, 1, 5 and 6 clearances: Not Started, In Progress, In Progress,
  Ready for Final Pay. Six of six is never automatically Closed.
- Closed requires all six clearances, final pay entered, pay date entered,
  and the explicit closed flag. A closed flag on its own (blank pay, no pay
  date, or pending clearances) must not produce Closed status.
- canClose: blocked by pending clearance, blank pay, missing or whitespace
  pay date, negative pay, NaN pay, and already-closed records. Allowed with
  zero pay when clearances and pay date are present.
- Overdue: flagged after the last working day with clearances pending, not
  flagged on the last working day itself, not flagged once all six are done,
  never flagged when Closed, never flagged (and no crash) on a missing or
  invalid last working day.
- Edit preserving clearances at the data level, and toggling one clearance
  without mutating the original record.
- Dashboard totals: empty list is all zeroes, blank pay contributes nothing
  and cannot poison the total with NaN, zero pay adds zero, a Closed record
  still counts as fully cleared with its pay in the total, 5 of 6 is not
  fully cleared.
- Filtering by status and department via getStatus, including a filter with
  no matches returning an empty list and zero totals.

## Browser check list (orchestrator runs these on the merged app)

Persistence after refresh:

- [ ] Add an employee, tick two clearances, enter final pay and pay date,
      refresh the page: everything is still there, status unchanged.
- [ ] Close a record, refresh: still Closed, close action no longer offered.
- [ ] First visit shows labelled demo records; after deleting or resetting,
      refresh does not resurrect demo data the user removed on purpose.
      (Watch for: demo seed re-running whenever the list is empty, which
      makes it impossible to ever have an empty tracker.)
- [ ] Corrupt the dokitami-exitdesk-v1 localStorage value by hand, reload:
      app recovers to a usable state instead of a blank screen.
- [ ] Edit an employee name and department, save, refresh: clearances, pay
      and status are exactly as before the edit.

Mobile layout (check around 360px wide, real phone if possible):

- [ ] No horizontal scrolling; dashboard totals stack without clipping.
- [ ] Six clearance toggles are tappable without zooming and labels do not
      overlap the Done/Pending state.
- [ ] Add/edit form fields, final pay input and date inputs fit the screen;
      the exact Management note is fully readable, not truncated.
- [ ] Filters and search stay reachable without covering employee cards.
- [ ] Next Actions queue items wrap cleanly and the top action is visible
      without scrolling past the whole dashboard.

Search and filters:

- [ ] Search matches name case-insensitively and trims leading/trailing
      spaces; a search with no matches shows an empty state, not a crash
      or the full list.
- [ ] Status filter: Ready for Final Pay and Closed are separate buckets;
      a fully cleared record with pay entered stays in Ready until closed.
- [ ] Department filter lists only departments that exist; combining search
      plus status plus department narrows correctly; clearing filters
      restores the full list.
- [ ] Dashboard totals: confirm whether they reflect all employees or only
      the filtered view, and that the label makes that obvious either way.

Overdue flag:

- [ ] Employee with last working day yesterday and IT pending shows the
      overdue flag and appears at the top of Next Actions.
- [ ] Employee whose last working day is today shows no overdue flag.
- [ ] Fully cleared employee past their last working day shows Ready for
      Final Pay with no overdue flag.
- [ ] Closed employee never shows overdue, however old the record is.
- [ ] Overdue is not conveyed by colour alone; there is text a screen
      reader or colour-blind user can rely on.

Final pay and closing:

- [ ] Exact note visible near final pay: "Final pay will be paid when
      salaries are paid, except where stated otherwise by Management."
- [ ] Close button disabled or blocked with a clear reason while pay is
      blank, pay date missing, or any clearance pending.
- [ ] Zero final pay can be entered, saved, shown as NGN 0 (not blank),
      and the record can be closed.
- [ ] Clearing the pay field back to blank saves as blank, not 0 or NaN,
      and the dashboard total drops accordingly without showing NaN.
- [ ] Large pay amounts format with thousand separators and do not break
      card layout; negative pay cannot be saved.

## Ambiguities and likely bugs, ranked by severity

### Critical

1. Closed treated as automatic at 6 of 6. The single most likely merge
   conflict: Build may map six clearances straight to Closed, skipping Ready
   for Final Pay. Correct behaviour: 6 of 6 is Ready for Final Pay; Closed
   needs pay, pay date and an explicit HR close action, because final pay
   can be blocked or disputed after clearance finishes. Tests enforce this.
2. A stale closed flag overriding reality. If getStatus checks `closed`
   first and returns Closed unconditionally, a record closed then edited
   (pay cleared, clearance unticked) still reads Closed and hides money or
   access risk. Correct: Closed only when the flag is set AND the closing
   conditions still hold; otherwise fall back to the derived status.
3. Edit wiping clearances. The classic form bug: the edit form rebuilds the
   employee from form fields and resets clearances, pay or closed to
   defaults. Correct: edit spreads the existing record and overwrites only
   the fields the form owns. Unit test covers the data level; the browser
   check above covers the form level.
4. Demo data resurrecting after reset. If seeding runs whenever storage is
   empty, HR can never clear the tracker and deleted demo staff return on
   refresh, destroying trust in persistence. Correct: seed once on first
   visit only, remember that seeding happened, and let an empty list stay
   empty.
5. Corrupt or old-shape localStorage crashing the app. JSON.parse without a
   guard, or records missing clearances keys from an earlier shape, can
   white-screen the whole tracker. Correct: parse defensively, fall back to
   an empty or demo state, and normalise missing clearance keys to false.

### High

6. Zero pay treated as blank. `if (!finalPay)` style checks block closing a
   legitimate NGN 0 final pay (deductions wiped it out) and may render 0 as
   blank. Correct: blank is null, zero is a real entered decision; only
   null blocks closing. Tests enforce the distinction.
7. Blank pay poisoning totals with NaN. Summing `finalPay` without a null
   guard, or storing Number('') / parseFloat('') from the input, turns the
   dashboard total into NaN. Correct: blank input saves as null, totals
   skip null, empty list totals are 0.
8. Overdue boundary and scope. Likely errors: flagging on the last working
   day itself (the person still works that day), flagging fully cleared or
   Closed records (noise that trains HR to ignore the flag), and timezone
   drift from parsing 'YYYY-MM-DD' as UTC midnight then comparing with a
   local Date, which can shift the boundary by a day in Africa/Lagos.
   Correct: overdue means today is after the last working day AND at least
   one clearance is pending AND the record is not Closed; compare date
   strings or normalise both sides to local calendar days. Tests pin the
   boundary with an explicit today argument.
9. isOverdue signature drift. The contract says isOverdue(employee, today?)
   without pinning today's type. QA tests pass an ISO date string
   ('2026-12-15'), matching lastWorkingDay's format. If Build expects a Date
   object, tests fail at merge and the orchestrator must pick one type and
   align both sides. Either is defensible; a silent mismatch is not.
10. dashboardTotals return shape drift. QA tests expect
    { totalExits, fullyCleared, totalFinalPay }, named after the dashboard
    labels in the brief. If Build returns different keys (total, cleared,
    payTotal), tests fail at merge. Orchestrator aligns the shape once,
    in domain.ts and the tests together.

### Medium

11. Dashboard totals scope under filters. If totals silently switch to the
    filtered subset, HR can misread total final pay as company-wide while a
    department filter is on. Correct: totals always cover all employees, or
    the UI labels filtered totals explicitly. Pick one and label it.
12. Fully cleared definition. Does fully cleared include Closed records?
    QA position: yes, a Closed record was fully cleared and its pay belongs
    in the total; excluding it makes totals shrink as HR closes records,
    which looks like money disappearing. Tests enforce inclusion.
13. Negative, NaN and absurd pay. Number inputs accept -5000 and pasted
    text; without validation a negative final pay can be saved and closed.
    Correct: reject negative and NaN at save time and in canClose; format
    large amounts with separators.
14. Duplicate names and duplicate records. Two employees can share a name;
    the app must key records by id, never by name, and double-clicking save
    must not create two records. No uniqueness rule on names is required.
15. Search and filter matching rules. Case sensitivity, untrimmed spaces,
    and department strings differing only by case or trailing space
    ('Clinical' vs 'clinical ') splitting one department into two filter
    options. Correct: trim on save, match search case-insensitively, build
    the department list from trimmed values.
16. Unticking a clearance after pay is entered. Finance unticked while pay
    sits entered should drop status back to In Progress and block closing,
    but should not delete the entered pay. Correct: status and canClose
    derive live from current data; entered values persist until HR changes
    them.

### Low

17. Pay date in the past or before the last working day. Probably allowed
    (Management exception in the note covers odd cases); do not hard-block,
    at most warn. QA did not test a block because inventing one could fail
    a legitimate record.
18. Exit type and department free text vs fixed lists. Either works for the
    brief; fixed lists make filters cleaner, free text risks near-duplicate
    departments (see 15). Orchestrator confirms which Build chose and that
    filters still behave.
19. Accessibility basics: clearance toggles operable by keyboard, visible
    focus states, status and overdue conveyed in text not colour alone,
    form labels tied to inputs. Easy to skip under time pressure, cheap to
    check in the browser pass.
20. Currency formatting consistency: NGN amounts should render the same way
    on cards, dashboard and Next Actions (symbol or code, separators, no
    stray decimals from float input like 850000.5).

## Top three risks for the orchestrator

1. Closed vs Ready for Final Pay conflict between Build and QA (items 1, 2):
   resolve in favour of explicit close gated on pay and pay date.
2. Contract drift on isOverdue's today type and dashboardTotals' return
   shape (items 9, 10): align once at merge, then run npm test for real.
3. Persistence traps that unit tests cannot see: demo data resurrecting
   after reset, edit form wiping clearances, corrupt storage white-screen
   (items 3, 4, 5). The browser check list above is the only net for these.


## Orchestrator browser verification, 15 December 2026

Live at https://dokitami-exitdesk.vercel.app/ on Vercel production. All checks passed: heading, dashboard (5 exits, 2 fully cleared, NGN 2,568,000 total final pay, 2 overdue on fresh demo load), Next Actions top item Revoke access now for the overdue demo record, six clearance buttons, exact Management note, Closed demo record with Edit and Delete disabled, add employee plus Handover Done surviving refresh with In Progress status, and search narrowing to 1 of 6 then clearing back to 6 of 6. One cosmetic finding, a truncated final pay placeholder, was fixed, retested (36 of 36), rebuilt and redeployed to production READY.
