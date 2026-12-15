# Agent Map: Dokitami ExitDesk

Four agents ran in parallel, each with one clear job and its own files. The orchestrator (candidate) briefed each agent, merged their work, resolved conflicts, and verified the final product. No single agent built everything. Full verbatim briefs and session IDs are in `docs/AGENT_LOG.md`, attached with the submission.

Candidate: Obadasa Kayode Benjamin
Date: 15 December 2026
Started: 12:00 WAT
Stack: React, Vite, TypeScript, custom CSS, localStorage
AI tool: Muse, with four parallel subagents

| Agent | Job | Files owned | What it returned |
|---|---|---|---|
| Agent 1: Spec | Turn the brief into a 1-page spec: features, status rules, edge cases | `docs/SPEC.md` | Decision-complete spec. Closed is explicit HR action, never automatic. Blank pay blocks closing, zero pay is valid. Overdue only after last working day with a clearance Pending. Closed records locked until reopened. Dashboard totals cover all records. |
| Agent 2: Build | Build the working app with Next Actions queue | `src/`, `index.html`, build config | Working ExitDesk: add and edit, six clearances, auto status, final pay with exact Management note, dashboard, search, filters, overdue, localStorage, labelled demo records, Next Actions queue. Production build passed. |
| Agent 3: QA | Tests and bug hunt | `tests/upgrade.test.ts` | 36 Vitest tests and a QA log with browser checklist plus 20 ranked risks. Real run against Build code: 36 of 36 passed. |
| Agent 4: Polish and Docs | README, agent map, polish checks | `README.md`, `docs/AGENT_MAP.md`, `docs/POLISH.md` | README with honest limits, agent map skeleton, and pass or fail polish checks for mobile, empty states, status colours and focus. Deliberately left out live links and test claims until verified. |

## Agent log / proof

Session IDs, all spun in parallel at 12:00 WAT on 15 December 2026:

- Agent 1, Spec: `0faf1720-cd8c-45fb-8245-f6d822fc6061`, returned 12:01 WAT
- Agent 2, Build: `c994911d-5f73-4c68-b7e0-13b3c62baec8`, returned 12:02 WAT
- Agent 3, QA: `dd2610bf-a7b5-4af8-b7ba-a3a1544d3722`, returned 12:02 WAT
- Agent 4, Polish and Docs: `980aca51-b32a-4ae8-ac29-41caa02aa4af`, returned 12:01 WAT

Each brief verbatim is in `docs/AGENT_LOG.md`. File ownership was disjoint, so no agent overwrote another agent's work.

## Conflict resolved by the orchestrator

Conflict 1, closed-record locking:

- Spec agent: a Closed record is fully locked. Clearances, employee details, final pay, pay date, edit and delete all stay locked until HR explicitly reopens it, so a finished HR record cannot be quietly changed or deleted.
- Build agent: clearances and pay were locked on Closed records, but Edit and Delete stayed active for convenience.
- Decision: Spec wins. A closed exit is a payroll and access record; convenience editing breaks trust in it. The orchestrator disabled Edit and Delete on Closed records with a "reopen first" explanation, and added guards in the edit handler.
- Verified by: production build passed after the fix, and the 36 QA tests still passed.

Conflict 2, damaged storage:

- Spec agent: missing or corrupted storage should start empty, never invent records.
- Build agent: corrupted storage fell back to demo records so the app never looked broken.
- Decision: split the difference. Labelled demo records seed only on a genuine first visit when no storage key exists. Corrupted storage starts empty, and a cleared workspace stays cleared after refresh, which also answers QA's demo-resurrection risk.
- Verified by: code inspection of the load path plus build and tests passing. Browser persistence checks are listed in `docs/QA_LOG.md`.

## What an agent got wrong

1. Build left Edit and Delete active on Closed records, against the Spec lock rule. Fixed at merge as above.
2. Build locked clearances and pay using the raw `closed` flag. A stale flag on an incomplete record would have trapped HR out of fixing it, even though QA's tests proved status itself fell back correctly. Fixed to lock on derived Closed status only.
3. Build treated corrupted localStorage as a reason to reseed demo records, which could resurrect demo staff over damaged real data. Fixed to start empty on corruption.
4. Build's first production build failed on `String.replaceAll` under the ES2020 library setting. Build fixed it with a regex replace and the build passed.
5. Two agents hit an npm install filesystem error on first attempt. Both retried once, installed cleanly, and reported it honestly instead of hiding it.
6. Docs agent described bonus features as "covered where implemented" because Build had not returned yet. That was cautious, not wrong, and the orchestrator upgraded the wording only after tests and build verified the features.

## With 6 agents instead of 4

1. Split Build into two agents: one for domain logic and storage, one for UI, so the interface gets full attention instead of sharing one brief.
2. Add a dedicated Browser QA agent to run persistence, mobile and keyboard checks live, while the unit QA agent keeps the logic tests.
3. Add a Security and Privacy agent to review localStorage data, delete flows and what a real HR version must never store in a browser.
4. Give Spec a second pass after QA returns, so every QA ambiguity becomes a written decision before merge, not during it.
5. Keep disjoint file ownership and the shared domain contract; they are what made parallel work merge cleanly here.

## Wave 2: functional upgrade

Wave 1 worked, but the candidate judged it too basic for the time available and asked for something really functional, with no placeholder features. The orchestrator therefore integrated a wave 2 upgrade after that feedback, adding a signed clearance audit trail with operator name, timestamps and reopen reason; IT access revocation and Admin asset sub-checklists gating their clearances; Final Pay Guard with gross pay, deductions and calculated net; a final pay run grouped by pay date with blocked money flagged; CSV import with template and validation plus CSV export with formula-injection sanitisation; role queues and a clearance bottleneck panel; a department risk panel; copy-ready reminder text; a printable clearance certificate per employee; and undo delete.

Two more agents ran in parallel with the orchestrator's upgrade work, each with one job and disjoint files:

| Agent | Job | Files owned | What it returned |
|---|---|---|---|
| Agent 5: Upgrade QA | Write and run tests for the wave 2 upgrade: audit trail, sub-checklist gating, Final Pay Guard maths, pay run grouping, CSV import validation and export sanitisation | `tests/upgrade.test.ts` | 59 tests, found 2 CSV bugs, fixed at merge, 95 of 95 passed |
| Agent 6: Upgrade Docs | Update README features, signature section and honest limits for the upgrade, and record wave 2 in this agent map, without inventing live results | `README.md`, `docs/AGENT_MAP.md` | README and agent map updated with honest limits |

Wave 2 briefs, session IDs, returns, conflicts and verification results are recorded by the orchestrator in `docs/AGENT_LOG.md` once integration is complete. The wave 1 agent map, conflict resolutions and 6-agent reflection above are unchanged.


Wave 2 returns:

- Agent 5, Upgrade QA: created tests/upgrade.test.ts with 59 tests. First real run found two CSV bugs: an all-empty-cells row was reported instead of skipped, and 2026-02-30 was accepted as a date. Orchestrator fixed both in src/csv.ts. Final run: 95 of 95 tests passed across both test files.
- Agent 6, Upgrade Docs: updated README.md and this agent map, with honest limits: operator name is self-entered, role queues are views not permissions, audit trail is local and not tamper-proof, reminders are copy-ready and nothing sends automatically.
- Orchestrator integration: signed audit trail, IT access and Admin asset gating, Final Pay Guard, pay run, bottleneck, department risk, CSV import and export, role queues, reminder copy, printable certificate, undo delete, duplicate warning. Comments stripped from source. Live deployment and GitHub repository verified before submission.
