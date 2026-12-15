# Polish Checks: Dokitami ExitDesk

Concrete checks for the orchestrator to verify in the running app. Each item passes or fails; none of these is vague advice. Check at desktop width and at 375px phone width unless stated.

## Mobile layout

- [ ] At 375px wide, no horizontal scrollbar appears on the page body.
- [ ] Header, dashboard totals, filters, Next Actions, and employee cards stack in one column without overlapping text.
- [ ] Add Employee form fields are full width, labels sit above inputs, and the submit button is reachable without sideways scrolling.
- [ ] Each clearance toggle (Handover, Manager, IT, Admin, Finance, HR) has a tap target at least 40px tall and does not wrap its Done/Pending label onto two lines.
- [ ] Final pay amount and pay date inputs do not overflow the card; the NGN amount stays readable without truncation.
- [ ] Filter controls (status, department, search if present) wrap onto separate lines instead of squeezing into unreadable widths.
- [ ] Long employee names and department names wrap or truncate cleanly and never push status badges off the card.

## Empty states

- [ ] With zero employees, the list area shows a clear empty message (for example, "No exits yet. Add the first employee.") instead of a blank panel.
- [ ] Dashboard with zero employees shows 0 total exits, 0 fully cleared, and ₦0 total final pay, not blank or NaN.
- [ ] A filter combination with no matches shows a "no matching exits" message and a way back (clearing the filter restores the full list).
- [ ] Next Actions with nothing urgent shows an explicit all-clear message, not an empty box.
- [ ] Demo records, if loaded, are visibly labelled "Demo" so they cannot be mistaken for real staff.

## Status colours

- [ ] Not Started, In Progress, Ready for Final Pay, and Closed each have a distinct badge colour, and the badge text matches the status rule (0, 1 to 5, 6 done, closed).
- [ ] Done clearances show green (`#00A651` family) with a tick or "Done" text; Pending clearances are visually quieter and never green.
- [ ] Ready for Final Pay is visually distinct from Closed, so HR cannot mistake "cleared" for "paid and closed".
- [ ] Status is never conveyed by colour alone: every badge and toggle also carries text.
- [ ] Navy `#0B1F35` headings, royal blue `#1450B4` accents, and pale mint `#EAF7F0` panels match the README brand table; no off-brand purple or orange appears.

## Focus states and keyboard use

- [ ] Tabbing through the page shows a visible focus outline on every button, input, select, and clearance toggle, in a logical top-to-bottom order.
- [ ] The Add Employee form can be completed and submitted with keyboard only; Enter submits or moves sensibly, and focus lands somewhere predictable afterwards.
- [ ] Clearance toggles are real buttons or checkboxes reachable by Tab and operable with Enter or Space, not clickable divs.
- [ ] Focus outline is not removed by CSS (`outline: none` without a replacement) on any interactive element.
- [ ] After closing or deleting a record, focus does not get lost to the top of the page without warning.

## Overdue flag

- [ ] An employee past their last working day with any clearance Pending shows a visible overdue flag (text plus colour, for example red or amber "Overdue").
- [ ] An employee past their last working day with all 6 clearances Done does not show the overdue flag.
- [ ] An employee whose last working day is today or in the future does not show the overdue flag.
- [ ] The overdue flag appears on the card and, if Next Actions exists, the overdue exit is surfaced there with the blocking clearance named.
- [ ] Editing the last working day to a future date removes the overdue flag immediately, without a page refresh.
- [ ] Overdue styling does not hide the status badge, final pay, or clearance toggles.

## Final pay and forms

- [ ] The exact note is visible near final pay: "Final pay will be paid when salaries are paid, except where stated otherwise by Management."
- [ ] Blank final pay shows as blank or "Not entered", never ₦0, unless HR actually entered 0.
- [ ] Total final pay on the dashboard uses NGN formatting with thousand separators (for example ₦1,140,000).
- [ ] Required-field errors (missing name, missing last working day) appear next to the field, not only as a browser popup, and entered values are not wiped on error.
- [ ] Editing an employee preserves existing clearance states and final pay unless HR changes them.
