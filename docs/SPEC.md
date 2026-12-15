# Dokitami ExitDesk: Product Spec

Mini Employee Offboarding Tracker. Single-page web app. Local-first: employee records persist in browser `localStorage`; no account, backend, or external service is required for this build.

## 1. Required features

1. **Add employee.** HR enters full name, department, exit type, and last working day. Name, department, exit type, and a valid last working day are required. Leading and trailing spaces are trimmed from text fields. Each record gets a generated unique ID; the name is never used as the record key.
2. **Clearance checklist.** Every employee has exactly six independent clearances: Handover, Manager, IT, Admin, Finance, and HR. Each clearance is either **Pending** or **Done** and can be toggled in either direction while the record is open. New employees start with all six Pending.
3. **Automatic status.** Status is always derived from the six clearances, final pay details, and the explicit closed flag. It is never typed by HR and never stored as the source of truth.
4. **Final pay.** HR may enter a final pay amount in Nigerian naira (NGN) and a pay date. The amount may be left blank until known. Wherever final pay is shown or edited, display this exact note: "Final pay will be paid when salaries are paid, except where stated otherwise by Management."
5. **Dashboard and filters.** The dashboard shows total exits, fully cleared count, and total final pay. HR can filter the employee list by status and by department. When both filters are selected, both must match. Clearing filters shows every non-deleted record again.
6. **Persistence.** Every create, edit, clearance toggle, final pay change, close, reopen, and delete is saved to `localStorage` immediately. Refreshing the page restores the same records and derived statuses.

Supporting behaviours in scope: search by employee name, edit employee, delete employee, reopen a closed record, and an overdue clearance flag.

## 2. Status rules

Let `doneCount` be the number of clearances marked Done.

| Status | Exact rule |
|---|---|
| **Not Started** | `doneCount = 0` and the record is not validly closed. |
| **In Progress** | `doneCount` is 1, 2, 3, 4, or 5 and the record is not validly closed. |
| **Ready for Final Pay** | `doneCount = 6` and the record has not been explicitly closed by HR. This applies whether final pay is blank, zero, positive, or missing a pay date. |
| **Closed** | `doneCount = 6`, final pay has been entered (zero counts as entered), a pay date is present, **and** HR has explicitly clicked **Close record**. |

**Decision: Closed is an explicit HR action, never automatic.** Reason: completing clearances means the exit is ready for final pay; it does not prove HR has checked the amount and pay date or decided the record is finished. The Close record action is available only when all closing conditions are met. If any condition is missing, the UI must say what is missing instead of closing silently.

A closed record is locked: clearances, employee details, final pay, and pay date cannot be changed. HR may explicitly **Reopen record**. Reopening clears the closed flag and the status returns to Ready for Final Pay if all six clearances remain Done. If HR then unchecks a clearance, status becomes In Progress.

If stored data is inconsistent, for example a closed flag exists but a clearance is Pending or pay details are missing, the record must not display as Closed. Derive the lower correct status from the facts and treat the record as open. Reason: displayed status must always match the underlying clearance and pay facts.

## 3. Dashboard definitions

- **Total exits:** count of all non-deleted employee records, including Closed records.
- **Fully cleared:** count of records with all six clearances Done, including both Ready for Final Pay and Closed records.
- **Total final pay:** sum of entered final pay amounts across all non-deleted records, including Closed records. Blank amounts are excluded. Zero adds ₦0. Display the total in NGN with thousands separators and no `NaN`, blank, or negative total.
- Dashboard totals always describe **all records**, not only the currently filtered list. Reason: filters change what HR is viewing; they must not silently change company totals.

## 4. Edge-case decisions

### Blank final pay

Blank means **not entered yet**. Store it as an absent or null value, not as zero. It does not block clearance progress or Ready for Final Pay, is excluded from total final pay, and blocks closing. Reason: HR may not know the amount yet, and treating unknown pay as ₦0 would falsely make the record closable.

### Zero final pay

Zero is a valid entered amount, for example where deductions consume the full amount or no final payment is due. It contributes ₦0 to the total and satisfies the pay-amount condition for closing, provided a pay date is present and HR explicitly closes the record. Negative and non-numeric amounts are invalid and must not be saved.

### Missing pay date

A missing pay date does not block adding the employee, completing clearances, entering final pay, or reaching Ready for Final Pay. It blocks closing. Reason: the tracker should allow work in progress, but a finished record must state when final pay will be paid.

### Final pay entered before clearance is complete

Allow it. Entering pay early does not change status, which remains controlled by clearances until explicit closing. Reason: Finance may calculate pay before another department finishes clearance. The record still cannot close until all six clearances are Done.

### Overdue exits

**Decision:** an exit is overdue only when both conditions are true:

1. Today's local calendar date is **after** the employee's last working day.
2. At least one clearance is still Pending, meaning status is Not Started or In Progress.

The employee is **not** overdue on the last working day itself. Ready for Final Pay and Closed records are never labelled overdue clearance, even if the pay date has passed. If all clearances are Done but pay details are missing after the last working day, show a pay-details warning, not an overdue clearance flag. Reason: overdue should identify unfinished clearance work after the employee has left, not confuse it with payroll timing.

Compare date-only values in the user's local timezone. Do not parse `YYYY-MM-DD` in a way that shifts the date across timezones.

### Editing an employee

Edit may change name, department, exit type, and last working day. Editing must preserve the record ID, all six clearance states, final pay, pay date, created order, and open or closed state. Cancelling an edit changes nothing. Saving an edit to the last working day immediately recalculates the overdue flag. Closed records cannot be edited until reopened. Reason: correcting identity or exit details must never destroy clearance progress or payroll facts.

### Deleting an employee

Delete requires a confirmation that names the employee. Cancelling leaves the record unchanged. Confirming removes the record immediately from the list, dashboard, filters, and `localStorage`; no undo is required. Closed records cannot be deleted directly: HR must reopen first, then delete with confirmation. Reason: this prevents accidental loss of a finished HR record while still allowing deliberate correction.

### Empty dashboard and empty results

With no records, show total exits `0`, fully cleared `0`, total final pay `₦0`, and a clear empty state inviting HR to add the first employee. Filters and search must not crash. If records exist but filters match none, show a no-matching-results state and keep dashboard totals based on all records. Reason: an empty tracker is a valid starting state, not an error.

### Duplicate names

Allow duplicate names. Two employees can share a name, and the same person could have more than one exit record over time. Records are distinguished by generated ID and shown with department, exit type, and last working day. Do not merge, overwrite, or block a record only because the name already exists. Reason: names are labels, not unique identifiers.

### Refresh and damaged storage

After refresh, restore employee details, clearance states, final pay, pay date, and closed or reopened state exactly, then derive status and overdue flags again for the current date. Search text and selected filters may reset after refresh; employee data may not. If storage is missing, empty, or corrupted, start with an empty tracker instead of crashing or inventing records. Reason: persistence must protect HR data without making the app unusable if browser storage is damaged.

## 5. Acceptance criteria for QA

1. Add an employee with valid name, department, exit type, and last working day. The record appears with all six clearances Pending and status Not Started.
2. Try to add an employee with a blank required field. The record is not created and the missing field is identified.
3. Mark one clearance Done. Status becomes In Progress. Mark clearances Done until five are Done. Status remains In Progress.
4. Mark the sixth clearance Done while final pay is blank and pay date is missing. Status becomes Ready for Final Pay, not Closed.
5. With all six Done, confirm Close record is unavailable or blocked with a clear reason while final pay is blank.
6. Enter final pay of `0` but no pay date. Confirm closing is still blocked because the pay date is missing.
7. Enter final pay of `0` and a pay date. Confirm the record remains Ready for Final Pay until HR explicitly clicks Close record, then becomes Closed.
8. On a Closed record, confirm clearances, edit, final pay, pay date, and delete are locked. Reopen it and confirm status returns to Ready for Final Pay.
9. Reopen a Closed record and uncheck one clearance. Status becomes In Progress and closing is blocked.
10. Enter a positive final pay before all clearances are Done. Status remains based on clearances, and the amount is included in total final pay.
11. Try negative and non-numeric final pay values. Neither is saved and neither changes the dashboard total.
12. Set last working day to today with a Pending clearance. No overdue flag appears. Set it to yesterday with a Pending clearance. The overdue flag appears.
13. Set last working day to yesterday and mark all six clearances Done. No overdue clearance flag appears; missing pay details, if any, are shown separately.
14. Edit an employee's name, department, exit type, and last working day after marking clearances Done and entering pay details. Confirm clearances, pay, pay date, and status facts are preserved and overdue is recalculated.
15. Cancel an edit and cancel a delete. Confirm no data changes in either case.
16. Delete an open record after confirmation. Confirm it disappears from the list, dashboard, filters, and storage after refresh.
17. Add two employees with the same name but different departments or last working days. Confirm both records exist independently and toggling one does not affect the other.
18. Filter by status, then by department, then by both together. Confirm only records matching all selected filters appear and dashboard totals still cover all records.
19. With no employees, confirm the dashboard shows `0`, `0`, and `₦0`, with a usable empty state and no errors.
20. Create records covering Not Started, In Progress, Ready for Final Pay, and Closed. Refresh the page. Confirm every record, clearance, pay value, pay date, and status is restored exactly.
21. Confirm the exact final pay note appears with final pay: "Final pay will be paid when salaries are paid, except where stated otherwise by Management."
22. On a narrow mobile viewport, confirm HR can add an employee, toggle every clearance, filter, enter final pay, close, reopen, edit, and delete without clipped or overlapping controls.
