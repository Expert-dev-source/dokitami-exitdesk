# ExitDesk competitor gap review

Date: 15 December 2026
Scope: Dokitami ExitDesk compared with what real employee offboarding products and
HRIS-led offboarding workflows commonly offer. This is a capability review, not a
pricing review. No competitor prices are stated, and no vendor claim is treated as
proof that a feature works well in production.

## Executive judgement

ExitDesk is already stronger than a basic clearance tracker. It has the six
clearances, Next Actions, signed audit history, IT access and Admin asset gating,
Final Pay Guard, pay run, bottleneck and department risk views, role queues, CSV
import and export, a reminders outbox, a printable clearance certificate,
workspace roles, an RLS-backed database, a separate final pay table, and
server-generated audit events.

That is a credible operations core. It is not yet a complete offboarding system.

Real competitors usually win on four things ExitDesk does not yet do:

1. The exit starts automatically from an HR record, not from a manually created
   tracker row.
2. Access is actually removed in connected identity and SaaS systems, with
   evidence, not only ticked off by IT.
3. The departing employee, manager, IT, Admin, Finance and HR each get their own
   assigned tasks, deadlines, reminders and escalation path.
4. Exit reasons, handover quality, asset loss, access delay and final pay delay
   become management analytics, not only a list of open records.

For a Nigerian healthcare company, the highest-value gap is not a prettier
dashboard. It is proof that patient-system access ended on time, company property
came back, handover was accepted by a named successor, final pay was calculated
and approved correctly, and the whole record can survive an internal audit, a
pay dispute, or a data protection review.

## What ExitDesk already does well

These are real strengths and should be protected while closing gaps:

- **Clearance state is explicit.** Six clearances, automatic status, overdue
  flags, closed-record locking and reopening are clearer than a spreadsheet.
- **IT and Admin cannot sign blindly.** Access revocation and asset return
  checklists gate sign-off in the product and database.
- **Money is treated as blocked work.** Final Pay Guard, pay run grouping and
  blocked-money flags make Finance delay visible.
- **Pay data is separated.** Final pay sits in its own RLS table for HR and
  Finance roles instead of being visible to every clearance owner.
- **Audit is server-generated.** Direct client audit insert is denied, actor and
  timestamp are stamped by the server, and audit survives employee deletion.
- **Roles exist.** Workspace membership and department role sign-off are the
  right foundation for a real company workspace.
- **Operations views exist.** Next Actions, role queues, bottleneck and
  department risk already answer who is blocking exits.

The gap is therefore not "add more panels". The gap is workflow depth,
integrations, evidence and employee-facing completion.

## Table stakes versus differentiator

### Table stakes for a real offboarding product

A serious buyer will expect these before calling the product complete:

- HR-triggered or manager-triggered exit creation with employee, manager,
  department, location, exit type, notice date and last working day.
- Configurable task templates by exit type, department, seniority and location.
- Named task owners, due dates, reminders, escalation and completion evidence.
- Employee self-service view for personal tasks, asset return, documents and
  final pay status.
- Manager handover acceptance, not only employee handover submission.
- Asset register with serial numbers, condition, return location and loss or
  damage workflow.
- Access inventory per employee and deprovisioning evidence per system.
- Document collection and generation: resignation letter, acceptance letter,
  clearance form, reference letter process, final payslip and exit certificate.
- Exit interview form, reason coding and confidential handling.
- Final pay calculation inputs, approval, payslip and payment status.
- Notifications by email and at least one chat or messaging channel used by the
  company.
- Search, filters, exports, audit history, retention rules and role-based access.
- Integrations or import paths for HRIS, payroll, identity provider and asset
  records.

ExitDesk has parts of several of these, but templates, named ownership with due
dates, employee self-service, asset identity, documents, exit interview,
notification delivery and integrations are still thin or missing.

### Differentiators worth building

These would make ExitDesk memorable for a Nigerian healthcare company:

- **Patient-access shutdown proof:** a timed evidence record showing when each
  clinical, records, billing, messaging and VPN account was disabled, by whom,
  and whether sessions were revoked.
- **Final pay confidence:** Nigerian payroll inputs, deductions, pension and tax
  treatment shown as an approval pack Finance can sign, with employee-visible
  payslip status.
- **Handover acceptance:** successor confirms files, open cases, passwords or
  keys transferred through approved channels, and unresolved risks.
- **Asset chain of custody:** serial number, photo or condition note, receiving
  officer, return location and loss deduction approval.
- **Exit risk radar:** overdue access, unreturned assets, blocked pay, missing
  handover and repeated department delays ranked by operational risk.
- **WhatsApp-first reminders:** carefully consented, minimal-data reminders that
  fit Nigerian work habits without sending payroll or patient details.
- **Audit pack export:** one signed PDF or ZIP per exit containing clearances,
  audit trail, asset receipts, final pay approval and certificate.

The differentiator is not AI copy or a generic chatbot. It is evidence that a
healthcare exit was safe, complete and paid correctly.

## Ranked gaps

Ranking rule: build now means high user value, clear risk if absent, and
feasible without pretending an integration exists. Build next means important
for adoption but dependent on templates, identity, documents or external systems.
Later means valuable only after the core workflow is trusted.

### Build now

#### 1. Task templates with named owners, due dates and escalation

- **Gap:** ExitDesk has six clearances and role queues, but real offboarding
  needs tasks inside each clearance, assigned to named people with due dates
  relative to notice date and last working day.
- **User value:** HR stops chasing by memory. Managers, IT, Admin, Finance and
  the employee see exactly what they owe and by when.
- **Risk if absent:** Clearances look simple while real work hides inside them.
  Overdue status arrives too late, after the employee has left.
- **Build shape:** Templates by exit type and department. Each task has owner
  role, named assignee, due offset, evidence requirement, reminder schedule and
  escalation owner. Six clearances remain the summary layer.
- **Healthcare note:** Clinical handover, patient records access, controlled
  keys, uniforms, ID badge and facility access should be separate tasks where
  relevant, not buried under generic Admin or IT.

#### 2. Employee and manager self-service exit view

- **Gap:** The departing employee and line manager do not yet have a focused
  view of their own tasks, documents, asset return instructions, handover
  status and final pay progress.
- **User value:** Fewer HR follow-up calls. Employee knows what to return, where,
  and what happens next. Manager can accept or reject handover with reasons.
- **Risk if absent:** HR remains the message relay for every exit. Employees
  dispute what they were told, and managers sign without seeing open risks.
- **Build shape:** Invite-only employee view with least-privilege access. Show
  only own tasks, own documents, own asset list and final pay status. Manager
  view shows direct-report exits and handover acceptance.
- **Healthcare note:** Never expose patient details in the employee view. Handover
  should reference systems and case queues, not copy clinical records into
  ExitDesk.

#### 3. Asset register with serial numbers and chain of custody

- **Gap:** Admin checklist confirms categories such as laptop, phone, keys and
  ID card, but not which asset, serial number, condition, receiver, location or
  loss outcome.
- **User value:** Admin can prove what came back, what is missing, and whether a
  deduction or replacement claim is justified.
- **Risk if absent:** "Laptop returned" is weak evidence when the returned device
  is different, damaged, wiped late or still signed into company accounts.
- **Build shape:** Asset rows per employee with type, serial or tag, issued date,
  condition on return, received by, received at, photo or note reference, status
  returned, missing, damaged or waived, and approval for loss deduction.
- **Healthcare note:** Include facility keys, access cards, uniforms, medical
  devices or tablets where issued, and controlled stationery or stamps if the
  company tracks them.

#### 4. Access inventory and deprovisioning evidence per system

- **Gap:** IT checklist covers broad categories. Real tools maintain a per-user
  access inventory and record disable, session revoke, licence recovery and
  verification for each system.
- **User value:** IT and compliance can prove access ended, not only that a box
  was ticked. Orphan accounts become visible.
- **Risk if absent:** A former staff member may keep patient-system, email,
  messaging, billing or VPN access after HR marks the exit closed.
- **Build shape:** Access rows per employee: system, account identifier, access
  level, owner, disable due time, disabled at, sessions revoked, mailbox or
  files transferred, licence recovered, evidence note and verifier. Start manual
  with structured evidence before claiming automation.
- **Healthcare note:** Patient records, laboratory, pharmacy, billing, claims,
  telemedicine, WhatsApp business tools and shared mailboxes need explicit rows.
  Shared accounts should be flagged for password rotation.

#### 5. Exit interview, reason coding and confidential notes

- **Gap:** ExitDesk tracks clearance completion but not why people leave, whether
  they would return, manager concerns, or confidential HR notes.
- **User value:** Leadership learns whether exits are driven by pay, workload,
  management, relocation, career growth, safety or facility issues.
- **Risk if absent:** The company completes exits efficiently while repeating the
  same retention failures. Sensitive comments may end up in ordinary notes or
  chat threads.
- **Build shape:** Structured exit form with reason codes, rating scales, free
  text, interviewer, completion status and strict HR-only visibility. Separate
  confidential notes from operational audit. Aggregate reporting must avoid
  identifying small groups.
- **Healthcare note:** Capture shift burden, staffing, safety incidents, training
  access and facility constraints without asking for patient-identifiable detail.

#### 6. Document pack and e-sign or acknowledgement flow

- **Gap:** Printable certificate exists, but the full document set is missing:
  resignation or termination letter, acceptance, clearance acknowledgement,
  asset receipt, final pay acknowledgement, reference request and policy return
  confirmations.
- **User value:** HR produces a consistent exit file and employee receives clear
  copies. Disputes are easier to resolve.
- **Risk if absent:** Documents live in email, WhatsApp, paper files and personal
  drives. Version and signature status are unclear.
- **Build shape:** Document checklist with upload, generated templates,
  acknowledgement status, signer, timestamp and export pack. Store files in
  access-controlled storage with retention rules, not public links.
- **Healthcare note:** Professional licence, practising certificate copies and
  credentialing documents need careful retention and access limits.

#### 7. Final pay calculation pack and approval workflow

- **Gap:** Final Pay Guard records gross, deductions and net, but does not yet
  explain salary proration, unused leave, notice pay, loan or advance recovery,
  asset loss deduction, pension, PAYE, benefits end date or approval steps.
- **User value:** Finance can defend the number. Employee can see itemised final
  pay status without seeing other payroll data. HR can answer disputes quickly.
- **Risk if absent:** Correct-looking net pay may still be wrong, late or
  unsupported. Payroll disputes damage trust more than slow clearance.
- **Build shape:** Calculation lines with source, amount, taxable or pensionable
  flag where applicable, preparer, checker, approver, payment date, payment
  reference and payslip generation. Nigerian statutory treatment must be
  reviewed by payroll or legal before automation.
- **Healthcare note:** Shift allowances, call duty, overtime, locum payments and
  uniform or training bond deductions need explicit lines if company policy uses
  them.

#### 8. Real notification delivery with consent and data minimisation

- **Gap:** Reminders outbox queues work, but delivery, bounce handling, retry,
  read or acknowledgement state and channel preference are not complete.
- **User value:** Tasks move without HR manually sending every reminder.
  Escalation reaches the right owner before last working day.
- **Risk if absent:** Outbox becomes another list HR must work manually. Sensitive
  reminders sent through the wrong channel create privacy risk.
- **Build shape:** Email first, then WhatsApp or Slack or Teams where the company
  already works. Templates must contain minimal data, secure links, expiry,
  delivery status, retry limits and opt-out or consent records where required.
- **Healthcare note:** Never send patient information, final pay amounts or
  disciplinary detail in chat reminders. Link to authenticated ExitDesk only.

#### 9. Invite-only account provisioning, password reset and MFA readiness

- **Gap:** Sign-in only cloud workspace is safer than public sign-up, but a real
  company needs HR or IT invite flow, role assignment, deactivation, password
  reset and MFA policy.
- **User value:** New HR, IT, Admin, Finance and manager users can be added
  without developer help. Leavers who used ExitDesk lose access promptly.
- **Risk if absent:** Shared accounts, stale users and manual database edits.
  Role security weakens as soon as more staff join.
- **Build shape:** Workspace admin invites by email, role and department scope,
  invite expiry, acceptance audit, user deactivation, session revoke and MFA
  enforcement option for privileged roles.
- **Healthcare note:** HR and Finance roles should be treated as privileged
  because they can see identity, pay and exit reasons.

#### 10. Audit pack export, retention and privacy controls

- **Gap:** Audit trail exists, but retention period, legal hold, export pack,
  data subject request handling, backup restore proof and privacy notice are not
  productised.
- **User value:** HR can answer audit, dispute and regulator questions from one
  record. Old data is kept only for a defined reason.
- **Risk if absent:** Employee data accumulates forever, exports leak too much,
  and deletion or retention decisions become inconsistent.
- **Build shape:** Per-exit audit pack, workspace retention settings, archive
  state, legal hold flag, export permissions, download audit, backup and restore
  runbook, privacy notice and Nigeria Data Protection Act review.
- **Healthcare note:** Employee health, biometric, disciplinary and credential
  data are sensitive. Collect less, restrict more, and document lawful basis.

### Build next

#### 11. HRIS import and trigger integrations

- **Gap:** Exit creation is manual or CSV-led. Mature workflows start when HRIS
  records resignation, termination, retirement or contract end.
- **User value:** No exit is forgotten because HR forgot to create a tracker row.
  Employee, manager, department and dates arrive consistently.
- **Risk if absent:** Duplicate records, wrong manager, wrong last day and late IT
  notice.
- **Build shape:** Start with scheduled CSV or API import and duplicate checks.
  Add webhooks for common HRIS tools only after field mapping, retry and error
  queues exist.
- **Healthcare note:** Locum, contract, NYSC, intern and permanent staff may live
  in different records. Import must not merge identities casually.

#### 12. Identity provider deprovisioning automation

- **Gap:** ExitDesk records access work but does not disable Google Workspace,
  Microsoft 365, Entra ID, Okta or similar accounts, revoke sessions, transfer
  mailbox or files, or recover licences.
- **User value:** Access ends at the planned time even when IT is busy. Evidence
  is generated by the system action.
- **Risk if absent:** Manual delay leaves live sessions, OAuth grants, shared
  drives and mailboxes exposed.
- **Build shape:** One identity provider first, based on actual customer stack.
  Dry-run mode, approval for immediate termination, disable, session revoke,
  group removal, mailbox delegation or archive, file ownership transfer, licence
  recovery and verification read-back.
- **Healthcare note:** Emergency termination needs immediate disable path.
  Planned resignation needs scheduled disable after last shift, not before
  clinical handover is complete.

#### 13. SaaS access discovery and orphan account detection

- **Gap:** Access inventory depends on IT remembering every tool. Competitors
  increasingly discover SaaS seats and orphan accounts from identity, expense or
  browser signals.
- **User value:** Finds forgotten billing, claims, scheduling, messaging and
  records accounts before they become incidents.
- **Risk if absent:** The checklist is complete for known systems and silent on
  unknown systems.
- **Build shape:** Start with a maintained application catalogue and owner per
  app. Add CSV seat imports and reconciliation against active employees before
  automated discovery.
- **Healthcare note:** Small clinic tools, lab portals, HMO portals and shared
  vendor logins are likely blind spots.

#### 14. Knowledge transfer and successor acceptance

- **Gap:** Handover clearance exists, but structured knowledge transfer tasks,
  document links, open work list, successor name and acceptance quality are not
  deep enough.
- **User value:** Work continues after departure. Manager sees unresolved risks
  before last day.
- **Risk if absent:** Handover becomes a folder dump or verbal briefing. Critical
  passwords, vendor contacts and recurring tasks are lost.
- **Build shape:** Handover plan with topics, linked documents, open tasks,
  successor, due date, acceptance or rejection, and unresolved risk sign-off by
  manager.
- **Healthcare note:** Clinical handover must follow clinical governance. ExitDesk
  should track completion and owner, not store patient case detail.

#### 15. Analytics for cycle time, delay cause and attrition patterns

- **Gap:** Bottleneck and department risk are operational. Leadership analytics
  need trends by department, manager, exit type, tenure, reason, delay cause,
  asset loss and final pay timeliness.
- **User value:** Management can fix staffing, manager, pay or process causes
  instead of only chasing individual exits.
- **Risk if absent:** Every exit is treated as unique. Repeated IT, Admin or
  Finance delay stays anecdotal.
- **Build shape:** SLA metrics, median days per clearance, overdue ageing, exit
  reason trends, regretted loss flag, rehire eligibility and small-group privacy
  suppression.
- **Healthcare note:** Separate clinical, administrative, support and contract
  staff patterns. Do not rank small departments in a way that identifies people.

#### 16. Payroll and benefits integration

- **Gap:** Final pay is calculated and tracked inside ExitDesk, but not yet
  integrated with payroll, pension administrator, tax, HMO or benefits end
  processes.
- **User value:** Less retyping, fewer missed pension or benefit stop dates, and
  clearer payment status.
- **Risk if absent:** Finance copies numbers between systems and errors enter at
  the handoff.
- **Build shape:** Export file first, then API where available. Include final pay
  lines, payment reference, pension remittance status, PAYE treatment, HMO or
  benefits end date and employee payslip delivery.
- **Healthcare note:** HMO enrolment removal timing matters. Ending cover too
  early or too late both create employee harm and cost.

#### 17. Facility and physical access workflow

- **Gap:** Keys and ID card are checklist items, but badge deactivation, biometric
  removal, locker, parking, uniform, pharmacy or records room access and facility
  handover are not modelled.
- **User value:** Physical access ends with digital access. Facility teams get
  their own queue.
- **Risk if absent:** Former staff retain building, records, pharmacy or restricted
  area access after digital accounts are disabled.
- **Build shape:** Facility tasks by location, badge or biometric system, access
  zones, deactivation evidence, key inventory and exception approval.
- **Healthcare note:** Restricted clinical areas, drug stores, laboratories and
  medical records need named facility owners and same-day deactivation for
  high-risk exits.

#### 18. Alumni, rehire eligibility and reference workflow

- **Gap:** Closed exits do not yet support alumni contact consent, rehire
  eligibility, reference requests or return-to-work checks.
- **User value:** Good former staff can return. References are consistent and
  authorised.
- **Risk if absent:** Managers give informal references, rehires repeat credential
  checks from zero, and unsuitable rehires slip through.
- **Build shape:** Rehire flag with reason visibility limits, alumni consent,
  reference request queue, approved reference template and credential expiry
  reminders for returning clinical staff.
- **Healthcare note:** Professional registration and licence validity must be
  rechecked before clinical rehire.

### Later

#### 19. AI assistance for summaries, risk flags and draft communications

- **Gap:** Competitors may market AI exit summaries, sentiment analysis or task
  generation. ExitDesk does not need this before workflow evidence is strong.
- **User value:** Faster HR summaries and earlier risk flags if data quality is
  high.
- **Risk if absent:** Low in the short term. Poor AI would create bigger risk by
  inventing reasons, exposing sensitive notes or sending wrong reminders.
- **Build shape:** Human-approved drafts only, no lead or patient data to models,
  source-linked summaries, and clear retention rules. Start with delay-cause
  classification after enough clean exit data exists.
- **Healthcare note:** Never use exit interview free text for model training
  without explicit governance and consent review.

#### 20. Benchmarks and cross-company insights

- **Gap:** Mature HR platforms can benchmark attrition and process performance.
  ExitDesk has no multi-company dataset to benchmark honestly.
- **User value:** Leadership context for whether delay or attrition is unusual.
- **Risk if absent:** Low. Fake benchmarks would mislead.
- **Build shape:** Only after many workspaces opt in, with aggregation thresholds,
  anonymisation and sector definitions.
- **Healthcare note:** Nigerian healthcare labour patterns differ by state,
  facility type and cadre. Generic global benchmarks may not help.

#### 21. Full HRIS, onboarding and performance suite expansion

- **Gap:** Large competitors bundle onboarding, HR records, payroll, performance
  and offboarding. ExitDesk is focused.
- **User value:** One system for employee lifecycle if the company lacks an HRIS.
- **Risk if absent:** Buyers with no HRIS may still need another tool. Expanding
  too early would dilute offboarding depth.
- **Build shape:** Integrate first. Expand only if customers repeatedly ask for
  adjacent modules and offboarding retention is proven.
- **Healthcare note:** Credentialing, roster, leave and training compliance are
  adjacent needs, but each is a product in itself.

## Nigerian healthcare specifics

A generic global offboarding checklist will miss local operating reality:

- **WhatsApp is operational infrastructure.** Use it for minimal reminders and
  acknowledgement links, not for pay slips, patient details or disciplinary
  documents.
- **Power, network and device constraints matter.** Mobile-first, low-bandwidth,
  printable packs and offline-tolerant task completion are practical features,
  not cosmetic ones.
- **Multiple staff types exist.** Permanent, contract, locum, intern, NYSC,
  outsourced cleaners or security, and visiting specialists need different exit
  templates and access rules.
- **Clinical risk outranks admin convenience.** Patient-system access, controlled
  areas, keys, stamps, prescription or records access and handover acceptance
  need same-day evidence for high-risk exits.
- **Pay trust is fragile.** Itemised final pay, payment date, pension and tax
  explanation, and a named Finance contact prevent disputes from becoming
  reputational harm.
- **Paper still matters.** Printable clearance, asset receipt and audit pack help
  facilities where signatures and physical files remain part of control.
- **Data protection is not optional.** Employee identity, bank, health, biometric,
  disciplinary and credential data require role access, retention, breach process
  and Nigeria Data Protection Act review.
- **State and facility variation matters.** Multi-site healthcare groups need
  location-scoped HR, Admin and facility queues, not one central list only.

## What not to build yet

- Do not build a chatbot before task ownership and evidence are complete.
- Do not claim automated deprovisioning until a real identity provider action is
  performed and read back.
- Do not add public sign-up for HR workspaces.
- Do not store patient records, clinical notes or case detail in ExitDesk.
- Do not send final pay amounts, exit reasons or disciplinary detail through
  WhatsApp, Slack or email reminders.
- Do not expand into full payroll before Nigerian statutory calculation is
  reviewed by qualified payroll or legal advisers.
- Do not use AI to score employees, predict resignation or rank managers from
  thin exit data.

## Recommended sequence

1. Task templates, named owners, due dates, escalation and employee or manager
   self-service.
2. Asset register and access inventory with evidence.
3. Exit interview, document pack and audit pack export.
4. Final pay calculation pack, approval and payslip status.
5. Notification delivery, invite provisioning, MFA readiness and retention
   controls.
6. HRIS import, identity deprovisioning automation and payroll export.
7. Analytics depth, alumni and reference workflow, then cautious AI assistance.

## Bottom line

ExitDesk already beats a spreadsheet and many basic trackers on clearance
control, pay visibility, audit and role security. Competitors with HRIS triggers,
identity automation, employee self-service, asset identity, documents, exit
interviews and analytics will still look more complete to a serious HR buyer.

The fastest credible path is not more dashboard decoration. It is assigned work
with deadlines, employee and manager completion, asset and access evidence,
document and exit interview capture, defensible final pay, real notifications,
and invite-only administration. Those turn ExitDesk from a strong tracker into
an offboarding system a Nigerian healthcare company can trust.
