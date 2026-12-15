# Dokitami Spin Agents Test: Agent Log

Candidate: Obadasa Kayode Benjamin
Date: 15 December 2026
Started: 12:00 WAT
Product: Dokitami ExitDesk, Mini Employee Offboarding Tracker
Orchestrator: Obadasa Kayode Benjamin, directing Muse
Rule for this run: four agents, four separate jobs, disjoint file ownership, run in parallel. The orchestrator merges, resolves conflicts, verifies, and deploys. Phase 1 ClearExit is not touched.

## Shared contract given to every agent

- Stack: React, Vite, TypeScript, custom CSS, localStorage. No heavy UI library.
- Brand: Dokitami navy #0B1F35, royal blue #1450B4, green #00A651, pale mint #EAF7F0, white cards, pill buttons, mobile responsive.
- Required: add and edit employee (name, department, exit type, last working day); six clearances (Handover, Manager, IT, Admin, Finance, HR) each Done or Pending; automatic status; final pay in NGN plus pay date; dashboard (total exits, fully cleared, total final pay); filter by status or department; persistence after refresh; search; overdue flag.
- Exact note in the app: "Final pay will be paid when salaries are paid, except where stated otherwise by Management."
- Domain contract in src/domain.ts:
  - ClearanceKey = 'handover' | 'manager' | 'it' | 'admin' | 'finance' | 'hr'
  - ExitStatus = 'Not Started' | 'In Progress' | 'Ready for Final Pay' | 'Closed'
  - Employee = { id, name, department, exitType, lastWorkingDay, clearances: Record<ClearanceKey, boolean>, finalPay: number | null, payDate: string, closed: boolean }
  - getStatus(employee), isOverdue(employee, today?), canClose(employee), dashboardTotals(employees)
- localStorage key: dokitami-exitdesk-v1

## Agent 1: Spec

Session ID: 0faf1720-cd8c-45fb-8245-f6d822fc6061
Files owned: docs/SPEC.md only

Brief verbatim:

"You are Agent 1, Research and Spec, in a 4-agent parallel build of Dokitami ExitDesk, a Mini Employee Offboarding Tracker. Your one job: write the 1-page product spec. Do not write app code. Create only ~/workspace/dokitami-exitdesk/docs/SPEC.md. Cover: the six required features, exact status rules for Not Started, In Progress, Ready for Final Pay and Closed, and edge cases: blank final pay, zero final pay, missing pay date, overdue exits, editing an employee without wiping clearances, deleting, empty dashboard, duplicate names, and what happens after refresh. State your decision and reason for each edge case, especially whether Closed is automatic or an explicit HR action, and exactly when an exit counts as overdue. Include acceptance criteria the QA agent can test. Keep it tight and decision-complete. Report back with the file path, your key decisions, and anything you think the Build agent is likely to get wrong."

Returned: completed 12:01 WAT. Created docs/SPEC.md only. Key decisions: Closed is explicit HR action, never automatic; blank pay is unknown and blocks closing while zero pay is valid; overdue only after last working day while a clearance is Pending, never for Ready for Final Pay or Closed; editing preserves clearances, pay and closed state; closed records locked until reopened; duplicate names allowed with generated IDs; dashboard totals cover all records regardless of filters.

## Agent 2: Build

Session ID: c994911d-5f73-4c68-b7e0-13b3c62baec8
Files owned: package.json, index.html, vite.config.ts, tsconfig.json, tsconfig.node.json, src/*

Brief verbatim:

"You are Agent 2, Build, in a 4-agent parallel build of Dokitami ExitDesk, a Mini Employee Offboarding Tracker. Your one job: build the working app. Work only in ~/workspace/dokitami-exitdesk and own only package.json, index.html, vite.config.ts, tsconfig.json, tsconfig.node.json and src/*. Do not edit docs/ or tests/. Stack: React, Vite, TypeScript, custom CSS, localStorage key dokitami-exitdesk-v1, no heavy UI library. Implement: add and edit employee (name, department, exit type, last working day); six clearances Handover, Manager, IT, Admin, Finance, HR, each Done or Pending; automatic status (0 done Not Started, 1 to 5 In Progress, 6 Ready for Final Pay, Closed only after final pay, pay date and an explicit Close action); final pay NGN plus pay date with the exact note 'Final pay will be paid when salaries are paid, except where stated otherwise by Management.'; dashboard total exits, fully cleared, total final pay; filters by status and department; search; overdue flag; persistence after refresh; labelled demo records on first visit with a clear reset. Signature feature: a Next Actions queue that puts overdue IT and Admin access removal first, then blocked final pay. Brand: navy #0B1F35, royal blue #1450B4, green #00A651, pale mint #EAF7F0, white rounded cards, pill buttons, mobile responsive. Put pure logic in src/domain.ts exporting ClearanceKey, ExitStatus, Employee, getStatus, isOverdue, canClose and dashboardTotals with the shared contract from the orchestrator. Run npm install and npm run build if needed and fix errors in your files. Report back with files created, build result, decisions you made where the brief was ambiguous, and known gaps. Do not deploy and do not send anything externally."

Returned: completed 12:02 WAT. Built the full ExitDesk app in its owned files only, production build passed, and it ran the QA agent tests against its domain code: 36 of 36 passed. Decisions: zero pay counts as entered, overdue means past last day with clearance incomplete, stale closed flag does not fake Closed status, demo dates relative to today. Gaps declared: localStorage only, no accounts or audit trail, no visual browser check by Build.

## Agent 3: QA

Session ID: dd2610bf-a7b5-4af8-b7ba-a3a1544d3722
Files owned: tests/* and docs/QA_LOG.md

Brief verbatim:

"You are Agent 3, Test and QA, in a 4-agent parallel build of Dokitami ExitDesk, a Mini Employee Offboarding Tracker. Your one job: try to break it on paper and in tests before the orchestrator merges. Work only in ~/workspace/dokitami-exitdesk and own only tests/* and docs/QA_LOG.md. Do not edit src/, README.md or docs/SPEC.md. The Build agent is creating src/domain.ts in parallel exporting ClearanceKey, ExitStatus, Employee, getStatus, isOverdue, canClose and dashboardTotals. Employee shape: id, name, department, exitType, lastWorkingDay, clearances record for handover, manager, it, admin, finance, hr, finalPay number or null, payDate string, closed boolean. Write tests in tests/domain.test.ts using Vitest syntax covering: status at 0, 1, 5 and 6 clearances; Closed requires pay, pay date and explicit close; blank pay and zero pay; overdue past last working day; edit preserving clearances at the data level; dashboard totals with blank pay; filters or totals on an empty list. Also write docs/QA_LOG.md with a browser check list for persistence after refresh, mobile layout, search, filters and overdue flag, plus every ambiguity or likely bug you can foresee, ranked by severity, with the behaviour you believe is correct and why. If src/domain.ts already exists when you finish, try running the tests and log the real result; if it does not exist yet, say so plainly. Report back with files created, test result or why it could not run, and your top three risks."

Returned: completed 12:02 WAT. Created tests/domain.test.ts (36 Vitest tests) and docs/QA_LOG.md (browser checklist plus 20 ranked ambiguities). Real run against Build agent domain code: 36 of 36 tests passed. Top risks flagged: Closed versus Ready for Final Pay, persistence traps unit tests cannot see (demo resurrection after reset, edit wiping clearances, corrupt localStorage), and zero pay treated as blank.

## Agent 4: Polish and Docs

Session ID: 980aca51-b32a-4ae8-ac29-41caa02aa4af
Files owned: README.md, docs/AGENT_MAP.md, docs/POLISH.md

Brief verbatim:

"You are Agent 4, Polish and Docs, in a 4-agent parallel build of Dokitami ExitDesk, a Mini Employee Offboarding Tracker. Your one job: documentation and polish guidance. Work only in ~/workspace/dokitami-exitdesk and own only README.md, docs/AGENT_MAP.md and docs/POLISH.md. Do not edit src/, tests/ or docs/SPEC.md. README.md must cover: what ExitDesk is, the six required features, the Next Actions signature feature, how to run it in 2 to 3 lines (npm install, npm run dev), stack, persistence, brand colours navy #0B1F35, royal blue #1450B4, green #00A651 and pale mint #EAF7F0, and honest limits (demo data, localStorage, no accounts). docs/AGENT_MAP.md must have a table for the four agents (Spec, Build, QA, Polish and Docs) with job, files owned and what each returned, leaving return cells marked pending for the orchestrator to complete, plus a section for the conflict the orchestrator resolved, also marked pending. docs/POLISH.md must list concrete UI polish checks for mobile, empty states, status colours, focus states and the overdue flag, written as checks the orchestrator can verify, not vague advice. Do not invent live links, users, revenue or test results. Report back with files created and any claim you deliberately left out because it was not yet verified."

Returned: completed 12:01 WAT. Created README.md, docs/AGENT_MAP.md and docs/POLISH.md only. Deliberately left out live links, test results and shipped claims for bonus features because Build and QA had not returned yet. Agent returns and conflict sections marked pending for orchestrator.

## Orchestrator merge notes

All four agents returned by 12:02 WAT. Orchestrator read SPEC.md, QA_LOG.md, domain.ts and App.tsx before merging.

Conflict 1: Spec said Closed records are fully locked including edit and delete until reopened. Build locked clearances and pay but left Edit and Delete active. Decision: Spec wins, because a closed exit is a payroll and access record. Fix: Edit and Delete disabled on Closed records with reopen-first explanation, plus a guard in the edit handler.

Conflict 2: Spec said corrupted storage starts empty and never invents records. Build fell back to demo records on corruption. Decision: demo seeds only on genuine first visit when no storage key exists; corrupted storage starts empty; cleared workspace stays cleared after refresh. This also closes QA demo-resurrection risk.

Extra fix found at merge: Build locked inputs on the raw closed flag, so a stale flag could trap an incomplete record. Changed to lock on derived Closed status. Also hardened dashboard totals against negative stored pay and overdue against invalid date strings.

Verification after merge fixes: npm test 36 of 36 passed; npm run build passed, JS about 160 kB, 51 kB gzip. Live deployment and browser checks recorded in the submission email.

Deployment: user chose Vercel. Production deployment dokitami-exitdesk reached READY state; live URL https://dokitami-exitdesk.vercel.app/ returned HTTP 200. Netlify deploy was stopped before completion at the user's request.

Browser verification passed all nine orchestrator checks. Placeholder truncation found, fixed, 36 of 36 tests passed again, redeployed to Vercel production READY.


## Wave 2, after user feedback that wave 1 was too basic

User direction at 12:09 WAT: continue with the remaining time, make it really functional, no AI placeholders or comments, add code to GitHub for review, deploy on Vercel.

Agent 5, Upgrade QA, session 72d9d062-b3eb-4962-99d9-d918b50f7390: briefed to own only tests/upgrade.test.ts and test accessComplete, assetsComplete, netFinalPay, payRun, bottleneck, departmentRisk, parseEmployeeCsv and toCsv against contracts given by the orchestrator. Returned 59 tests; first run 57 of 59 passed and found two real CSV bugs, all-empty row handling and invalid calendar date 2026-02-30. Orchestrator fixed src/csv.ts; final run 95 of 95 passed.

Agent 6, Upgrade Docs, session 570ac576-cb4f-4330-b033-ce83eab04d1c: briefed to own only README.md and docs/AGENT_MAP.md and document the operations layer with honest limits. Returned updated docs, deliberately claiming no wave 2 test result or live link before integration.

Orchestrator built and integrated: signed clearance audit trail with operator name and reopen reason; IT access revocation checklist gating IT sign-off; Admin asset checklist gating Admin sign-off; Final Pay Guard gross, deductions, net and Finance-pending warning; final pay run by pay date with blocked money; clearance bottleneck; department risk; CSV import with template and validation, CSV export with formula sanitisation; role queues; copy-ready reminders; printable clearance certificate; undo delete; duplicate record warning. Source comments stripped except the required Vite type reference.


## Wave 2 briefs verbatim

Agent 5 brief: "You are Agent 5, Upgrade QA, in wave 2 of the Dokitami ExitDesk Spin Agents build. The orchestrator is adding functional depth while you write tests in parallel. Your one job: tests for the new contracts. Own only ~/workspace/dokitami-exitdesk/tests/upgrade.test.ts. Do not edit src/, docs/, README.md or tests/domain.test.ts. Contracts the orchestrator will implement in src/domain.ts: Employee gains optional accessChecklist (record of email, patientSystems, messaging, crm, vpn booleans), assetChecklist (idCard, keys, laptop, phone booleans), grossPay number|null, deductions number|null, audit array. Exported functions: accessComplete(employee) true only when every access item is true; assetsComplete(employee) likewise; netFinalPay(employee) returns null when grossPay is null, otherwise gross minus deductions (deductions null counts 0, result never below 0); payRun(employees) returns array of { payDate, count, total, blockedTotal } grouped by payDate, where blockedTotal is pay for records not fully cleared or Finance pending; bottleneck(employees) returns array of { key, label, pending } for the six clearances sorted by pending descending, counting open records only; departmentRisk(employees, today?) returns array of { department, open, overdue, payAtRisk } sorted by overdue then payAtRisk descending. In src/csv.ts: parseEmployeeCsv(text) returns { employees: array of {name, department, exitType, lastWorkingDay}, errors: string[] } accepting headers name,department,exitType,lastWorkingDay with aliases full name, dept, exit type, last working day; skipping blank rows; reporting rows missing name or with invalid date. toCsv(employees) returns CSV text with header row and sanitises cells starting with =, +, -, @ by prefixing a single quote. Write thorough Vitest tests for all of these, constructing Employee objects with the existing required fields plus the new optional ones. If the new functions do not exist yet when you finish writing, say so plainly and do not fake a run; if they exist, run npm test and report the real result. Report files created, test count, run result or why not, and any contract ambiguity you found."

Orchestrator clarification sent to Agent 5: "Contract clarification from orchestrator: departmentRisk payAtRisk means sum of entered finalPay for overdue open records in that department only. payRun groups include a 'No pay date' group for records with entered finalPay but blank payDate, and records with blank finalPay are excluded from payRun entirely. bottleneck pending counts open records only, Closed excluded. accessComplete and assetsComplete return false when the checklist is undefined."

Agent 6 brief: "You are Agent 6, Upgrade Docs, in wave 2 of the Dokitami ExitDesk Spin Agents build. Your one job: update documentation for the functional upgrade the orchestrator is building in parallel. Own only ~/workspace/dokitami-exitdesk/README.md and ~/workspace/dokitami-exitdesk/docs/AGENT_MAP.md. Do not edit src/, tests/, docs/SPEC.md, docs/QA_LOG.md, docs/AGENT_LOG.md or docs/POLISH.md. The upgrade adds: signed clearance audit trail with operator name, timestamps and reopen reason; IT access revocation sub-checklist (email, patient systems, messaging, CRM, VPN) that must complete before IT clearance can be Done; Admin asset checklist (ID card, keys, laptop, phone) gating Admin clearance; Final Pay Guard with gross, deductions and calculated net, Finance-pending warning; final pay run grouped by pay date with blocked money flagged; CSV import with template and validation plus CSV export with formula-injection sanitisation; role queues and clearance bottleneck panel; department risk panel; copy-ready reminder text for pending clearance owners; printable clearance certificate per employee; undo delete. Update README features, signature section and honest limits to match, without inventing live results, users or revenue. In AGENT_MAP.md add a wave 2 section listing Agent 5 Upgrade QA and Agent 6 Upgrade Docs with jobs and files owned, returns marked pending for the orchestrator, and note the orchestrator integrated wave 2 after user feedback that wave 1 was too basic. Keep the existing wave 1 agent map, conflict and 6-agent sections intact. Report files changed and any claim you left unverified."


## Wave 3, backend with RLS

User approved isolated tables in the existing portfolio Supabase project at 12:19 WAT and asked for a backend with RLS in each table, competitive with other candidates.

Agent 7, Backend QA, session 1ac871ca-3876-4a2f-9605-f9df7a1c35e6: owned tests/cloud.test.ts, 22 tests, full suite 117 of 117 passed. Flagged client-clock audit timestamps, free-text actor spoofing, audit employee ownership and JSON shape validation. Orchestrator added server stamp trigger, actor_email from the auth token, audit insert ownership policy and JSON shape constraints.

Agent 8, Backend Docs, session eefa6fce-5dc2-4ace-badc-7a4471ab8a8a: owned README.md and docs/AGENT_MAP.md, documented the RLS model with honest limits and no unverified live claim.

Backend built: exitdesk_employees and exitdesk_audit_events, RLS enabled on both, 4 owner policies on employees, select and insert only on audit, anonymous access denied, closed-record database trigger, sign-in only cloud workspace, demo workspace signed out, Supabase lazy-loaded so first paint stays fast. Verified live: demo account seeded 5 employees and 5 audit events, owner select 5, anonymous denied, audit update and delete 0 rows, closed update rejected by trigger. Demo credentials are kept out of the repository and submission.


## Wave 4, production layer

User direction at 12:26 WAT: do not treat this as just an assessment, work like already hired at a real company.

Agent 9, Production Security Review, session 7e573a01-e7e3-4740-bf71-afcf2e1be242: owned docs/PRODUCTION_SECURITY.md. Top must-fix items were workspace membership, role escalation, database sign-off guards, final pay visibility by role, and server-generated durable audit.

Agent 10, Production QA, session c4ef6aa7-06d4-490a-9646-b37827f8e9ec: owned tests/roles.test.ts, 80 tests, full suite 197 of 197 passed.

Orchestrator implemented profiles, workspaces, workspace members, notification outbox, workspace-scoped RLS, role-enforced sign-off in UI and database, clearance dependency guards, separate final pay table readable only by HR and Finance, profile role lock trigger, audit through security-definer RPC with direct insert revoked, audit surviving employee deletion, and GitHub Actions CI. Verified live with direct API calls: role escalation rejected, forged audit insert denied, audit RPC succeeded, anonymous pay and outbox denied, IT sign-off without complete access rejected.


## Wave 5, competitor depth

User direction at 12:32 WAT: make it better, competitors can build more, and keep the submission short because the reviewer does not need internal detail.

Agent 11, Analytics QA, session 47fe84f3-0616-4cd8-8d50-5c6903e32206: owned tests/analytics.test.ts, 50 tests. Caught ageing bucketing a fully cleared record as overdue while overdue reported zero. Orchestrator fixed ageing to count only overdue records in overdue buckets. Full suite 247 of 247 passed.

Agent 12, Competitor Gap Review, session d5b18a97-a382-4e68-9924-8225d00f2151: owned docs/COMPETITOR_GAP.md. Build-now items were task templates with owners and escalation, self-service exit view, asset register, access evidence and exit interview.

Orchestrator built offboarding analytics, exit interview with HR-only detail visibility, asset serials and condition, employee self-service exit view with pay hidden from non-HR and non-Finance roles, and task escalation levels.


## Wave 6, polish only

User direction at 12:36 WAT: no more features, make existing features better, nothing that slows the site.

Agent 13, UX Polish, session 4363544e-3551-4bdc-9e4d-7a150e392168: owned src/styles.css. Fixed unstyled ops panels and checklist boxes, touch targets, focus states, reduced motion, print and small-screen wrapping.

Agent 14, Performance and Quality Review, session 56c76822-273d-4963-bf21-6a91910e6e6d: owned docs/POLISH_REVIEW.md. Top findings were full cloud re-upload per edit, Supabase chunk loading for demo users, reset and clear fighting cloud sync, per-keystroke storage writes and missing role gates.

Orchestrator fixed changed-record-only cloud sync with audit event tracking, Supabase loading only with a stored session or sign-in, signed-in reset and clear guards, debounced search and local storage, role gates on access and asset evidence, final pay visibility in cards, reminder dedupe, cloud Mark sent persistence, asset serials for Admin, immutable asset caching and security headers.
