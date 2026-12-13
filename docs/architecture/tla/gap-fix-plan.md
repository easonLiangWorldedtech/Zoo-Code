# TLA+ Gap-Fix Plan

Status: Stage 1. This document plans the TLA+ work for 85 open PRs and lands the carrier spec baseline.

## 1. Purpose and policy

Purpose:

- Close the TLA+ spec gaps that five scope deep-dives found across the 85 open PRs.
- Give each PR one clear spec task: verify a carried spec, extend an existing spec, author a new spec, or ship no spec.
- Land the carrier specs first, so Stage 2 extenders can start from main.

Policy notes:

- docs/architecture/tla/AGENTS.md defines the spec policy. The policy is a trial. A maintainer decides when it ends.
- While the trial runs, write one spec for each implemented change. Cost is not a reason to skip a spec.
- This plan uses spec-first timing: a carrier spec can land before the code PR that uses it. The spec describes the verified model, not the merged code. See reviewer question 2.
- Procedure 1 in AGENTS.md governs each implementation PR: search this folder for a spec of the same subsystem. If one exists, extend it.
- Sources: .dsh/tla-gap-plans/ROADMAP.md (source of truth), the five scope plans, and .dsh/tla-gap-plans/phase0-verify.md.

## 2. Scope table

| Scope                                | PRs | Verify-only                | Extend           | New modules | Test-only / no-spec |
| ------------------------------------ | --- | -------------------------- | ---------------- | ----------- | ------------------- |
| file-safety (#1375)                  | 25  | 1 (#1918 carrier, 6 specs) | 11               | 10          | 0                   |
| view-state (vps2)                    | 16  | 1 (#1565, 4 families)      | 9                | 3           | 3                   |
| abort / cancellation                 | 18  | 3 (#2626, #2803, #1545)    | 9                | 5           | 0                   |
| checkpoints / history / stream-state | 13  | 1 (#2846)                  | 5                | 7           | 0                   |
| lifecycle obligations + misc         | 13  | 1 (#1321)                  | 2 (#1925, #1523) | 6           | 4                   |
| Total                                | 85  | 7                          | 36               | 31          | 7                   |

Notes:

- Verify-only PRs (7): #1918, #1565, #2626, #2803, #1545, #2846, #1321.
- #1552 is a verify+extend hybrid. Phase 0 verified its 2 carried specs (12 cfgs), and it also extends ViewStateRegistration. The table counts it as extend.
- Test-only / no-spec rows: view-state 3 (#1921 property-test, #1567 routed to the webview-recovery checker, #2226 retired by #2411+#2414); misc 4 (#2793, #1924, #2450, #1763).

## 3. Carrier baseline landed here

This PR lands 13 spec modules and 73 cfgs. Phase 0 verified every config (78/78 runs matched expectations; the two extra runs are #1545 and #1321, which are not in this baseline).

| Carrier PR | Scope       | Spec modules                                                                                                                            | Cfgs (base + variants) |
| ---------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| #1918      | file-safety | MoveSourceRemoval, PreviewObservationRestore, ReadIdentityBinding, StagingIdentityBinding, WriteChainReservation, WriteChainTargetCheck | 29 (6 + 23)            |
| #1565      | view-state  | MentionRequestOrder, ProfileRecordRevision, SiblingOverlayOwnership, ViewStateRegistration                                              | 25 (4 + 21)            |
| #1552      | view-state  | PinClearRecovery, ProfileSelectionSettings                                                                                              | 12 (2 + 10)            |
| #2626      | abort       | AbortBridge                                                                                                                             | 7 (1 + 6)              |

Base state counts (Phase 0): MoveSourceRemoval 52, PreviewObservationRestore 863, ReadIdentityBinding 128, StagingIdentityBinding 512, WriteChainReservation 338, WriteChainTargetCheck 338, MentionRequestOrder 60, ProfileRecordRevision 68, SiblingOverlayOwnership 181, ViewStateRegistration 2257, PinClearRecovery 7, ProfileSelectionSettings 384, AbortBridge 68.

Why these land here:

- They unblock the Stage 2 extenders. All extenders use base=main.
- 11 file-safety PRs extend the six modules of #1918.
- 6 migration PRs (#2628-#2633) extend AbortBridge.
- #2414, #2237, and #1557 extend ViewStateRegistration.
- The carriers exist only on PR branches today. Land them first, or each extender rebranches onto the carrier branch.

Byte source and normalization:

- Canonical bytes: .dsh/tmp/tla-verify/{p1918,p1565,p1552,p2626}/. Phase 0 hash-matched every .tla file against the fork head.
- The copy did two normalizations only: strip a UTF-8 BOM and convert CRLF to LF. The sources were already canonical, so no body text changed.
- MentionRequestOrder: main carries the #2421 version of this family. The landed #1565 version extends it. The spec body adds the SubmitGuard block (+25/-2). Each inherited cfg adds one constant line, SubmitGuard = "On". MentionRequestOrder.SubmitGuardOff.cfg is new.

Known deviations from the folder rules (carry them into Stage 2):

- MC module rule (File layout 6): the landed specs keep the Mode and sabotage constants inside the spec body, as Phase 0 verified. No SpecMC.tla exists. A split can follow later; see reviewer question 3.
- 300-line rule (File layout 7): ViewStateRegistration is 439 lines, ProfileSelectionSettings is 492 lines, and StagingIdentityBinding is 343 lines. PreviewObservationRestore sits exactly at 300 lines.
- EXTENDS uses builtin modules only (Naturals, Sequences, Integers, FiniteSets, TLC). No Common.tla dependency yet.

## 4. New spec modules (31) and extend targets (36)

### 4.1 New modules by scope

- file-safety (10): AtomicTextPublish (#1910/#1395), LockKeyIdentity (#1911/#2368/#2393/#2452), RecoveryReader (#1917/#2452), ChangeJournal (#1406), RollbackRestore (#1410/#1412), CheckpointCadence (#1404), ChangeCardDetail (#1411), PostSaveDiagnostics (#1403), SkillPublish (#2806), TaskHistoryDelete (#2445).
- view-state (3): ViewStatePortability (#2411), ViewStateDurability (#2227, family root), ViewStateReadMerge (#1550).
- abort (5): ProviderAbortErrors (#2800+#2627 shared; invariants ReportKeepsPhaseAndCause, HttpIdentitySurvivesRacingAbort, PhaseNamedPerCallSite, CauseKeptWhenAttributed), KenariCancellation (#2500), GatewaySiblingCancellation (#1653), OpencodeGoCancellation (#1652, 3 wire formats), RequestyCancellation (#1538).
- checkpoints (7): CheckpointJournal (#2707; its :65 thread asks for the spec), CheckpointRestore (#2708), RollbackResolve (#2709; Common.tla extracted for the shared journal-entry read), WriteToFileStreamState (#1931 creator), DiffViewTeardown (#1930 creator), AbandonedSaveGuard (#1496, minimal source-and-sink), CheckpointBaselineBroadcast (#2399).
- misc (6): LabelReviewState (#2489+#1925 shared), ThinkingEffortPrecedence (#1522+#1523 shared), ChatDiffDefault (#1384), ExportSaveLocation (#2311), TitleBarCommandTarget (#1528), MutationGateOverCap (#2661).

### 4.2 Extend targets by scope

- file-safety (11): PRs that extend the six #1918 carrier modules. PreviewObservationRestore gets the observation-completeness block. WriteChainReservation gets CancelledWriteDoesNotPublish. All depend on #1918 landing.
- view-state (9): #2414, #2236, #2237, #2416, #1557 extend ViewStateRegistration or ViewStateDurability; #1552 extends ViewStateRegistration; the rest follow the landing order in section 5.
- abort (9): 6 migration PRs (#2628 codex, #2629 openai-native, #2630 lm-studio/qwen-code, #2631 bedrock, #2632 native-ollama, #2633 vscode-lm), one variant cfg each, on AbortBridge.tla; and 3 PRs on OpenAICompatibleResponses.tla (#2801 openai family, #2802 zai, #2922 per-request listener bound; ListenerReleased extends to all 4 exits).
- checkpoints (5): the #1066 series extenders #1929, #2435, #2434, #1928 extend WriteToFileStreamState; #1932 and #2434 extend DiffViewTeardown. Cross-half invariant (revert-before-release) on the tool side; revertChanges is an oracle.
- misc (2): #1925 and #1523 extend their series roots. #2489 -> #1925 (LabelReviewState), #1522 -> #1523 (ThinkingEffortPrecedence).
- ViewStateRegistration is 439 lines (over the cap). #2414 and #2237 extend it with a split-to-ViewStateOwnership.tla escape hatch.

## 5. Merge order and the carrier-order rule

Carrier-order rule:

- An extender needs the carrier spec on its base tree before it writes its spec commit.
- Every PR uses base=main. So the carrier PR must land first, or the extender rebranches onto the carrier branch.
- This PR lands the carrier specs on main. Stage 2 extenders can then branch from main.

Named carrier-order cases:

- #1565: ViewStateRegistration, ProfileRecordRevision, and SiblingOverlayOwnership exist only on the #1565 branch. #2414 (order step 2), #2237, and #1557 extend them. This PR resolves the order for the spec part.
- #2626: AbortBridge.tla exists only on the #2626 branch. The six migration extenders (#2628-#2633) are base=main. They need #2626 to land first, or a rebranch, before their spec commits.

Per-scope order (ROADMAP section 6):

- Phase 1, file-safety: unblock #1918 first (upstream refresh, then thread triage). Then the gen-1 chain #1395/#1403 and #1404 -> #1406 -> #1411 -> #1410 -> #1412. Then the #1991 chain: U1 #1910 -> U2 #1911 -> U3 #1912 -> U5 #1914 -> U6 #1915 -> U7 #1918 -> U8 #1916 -> U9 rungs #2452 -> #1917 -> #2444 -> #2445.
- Phase 2, view-state: #2411 -> #2414 -> #2227 -> #2236 -> #2237 -> #1550 -> #1552 -> #1919 -> F2b -> #2416 -> #1921 -> #1560 -> #1562 -> #1557 -> #1565 -> #1567. (#2235 is out of scope. The spec commits of #2414/#2237/#1557 need the carrier, which this PR lands.)
- Phase 3, checkpoints: the #1066 series #1931 -> #1929 -> #1930 -> #2435 -> #1932 -> #2434 -> #1928. Then the #2703 family #2707 -> #2708 -> #2709. Then #1496 and #2399.
- Phase 4, abort: verify the carried three (#2626 carrier lands here; #2803 and #1545 verify on their own PRs). Author ProviderAbortErrors (#2800+#2627). Extend OpenAICompatibleResponses (#2801/#2802/#2922). Extend AbortBridge for the six migrations. Then the five provider NEW specs.
- Phase 5, misc: #2489 -> #1925; #1522 -> #1523; #1384; #2311; #1528; #2661.

Bottlenecks to watch (ROADMAP section 5):

- #1918 is the file-safety bottleneck: CONFLICTING, 30 threads, mutation-diff red. All 11 file-safety extenders assume its modules land.
- The U9 chain (#2452 -> #1917 -> #2444 -> #2445) must merge in order.
- #1915 has 48 unresolved threads (territory-mapped only).
- CONFLICTING PRs need an upstream refresh before fix commits run configs: #2311, #1523, #1384, #1496, #2399.
- #1528 is a draft with 12 unresolved threads (largest ratchet payload in misc).
- #1930 thread-count drift (triage 12 vs GraphQL 7): count once, at the landing PR.
- #2661: theme-fixtures check red. Observation only, not acted on.

## 6. Cross-scope reconciliation

Two scope plans proposed different spec names for the same source files. Apply the first-writer rule before authoring: the PR that lands first writes the module and its Spec.cfg. The other PR extends it. Record the decision in both spec headers (AGENTS.md Procedure 1 and File layout 4).

| file-safety proposal                             | checkpoints proposal                    | Shared source                                                 | Proposed pick                                                                                                                              |
| ------------------------------------------------ | --------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| ChangeJournal.tla (#1406)                        | CheckpointJournal.tla (#2707)           | src/core/checkpoints/changeJournal.ts + changeJournal.spec.ts | #2707 is the first writer: its :65 thread asks for the spec. Unless #1406 merges first.                                                    |
| RollbackRestore.tla (#1410 first, #1412 extends) | RollbackResolve.tla (#2709)             | src/core/checkpoints/rollback.ts + rollback.spec.ts           | One rollback module. #2709 reads journal entries through a shared Common.tla operator. Extract the operator when the second spec needs it. |
| CheckpointCadence.tla (#1404)                    | CheckpointBaselineBroadcast.tla (#2399) | src/core/checkpoints/checkpoint.ts + checkpointJournal tests  | CheckpointCadence carries the baseline-suppression invariant. #2399 extends it, unless the suppressBroadcast threading proves disjoint.    |

These picks are reviewer questions (section 11).

## 7. Ratchet policy

From AGENTS.md (Review ratchet) and ROADMAP section 9:

- After each review round, read each finding. Use it to grow the spec.
- Count covered, added, and gap in the spec header. Count findings about the spec files too. A maintainer uses the counts to decide scope.
- covered: the first spec version already covered the finding.
- gap: the spec cannot express the finding. Say why.
- added: a new invariant or input rule. Cite the PR and the thread in a comment.
- Cumulative-diff threads count once, at the landing PR.
- Run each TLC config on the next fix commit.

Payload snapshot at plan time:

- checkpoints: 79 unresolved threads -> added 66 / gap 15 / covered 1 (the #1932:26 finding, fixed by #1928).
- file-safety: #2444 covered 2 / added 2 / gap 1 / pending 3; #2445 covered 2 / added 8 / gap 6 / pending 3; #2452 covered 1 / added 10 / gap 2.
- abort: every unresolved thread mapped (2801: 14, 2802: 16, 2803: 14 incl. KimiOAuthRefresh.tla:67, 2922: 5, 1652: 10, 1653: 3). 12 PRs have 0 unresolved. #1652 edelauna threads: 5 added / 3 gap + covered rows.
- view-state: per-PR thread maps (file:line) with proposed covered/added/gap. #2237's 11 follow-on threads have a fix list.
- misc: #1528 has the largest payload (12 threads to classify). #2661 is observation only.
- Spec-file findings: 2, on #2846 HistoryStoreCache (:260 disputed-save needs a scan guard; :312 sabotage writes an unchanged field).

## 8. Toolchain runbook

Verified independently by all five scopes:

- java: C:/tools/jdk21/jdk-21.0.12.1+1/bin/java.exe (Temurin 21.0.12.1+1). Not on PATH. Stderr in PowerShell is normal, not a failure.
- jar: C:/tools/tla2tools.jar (2,274,532 B).
- check.sh: bash script (1,643 B) in this folder. Run it with C:/Program Files/Git/bin/bash.exe from this folder, with TLA_JAR=C:/tools/tla2tools.jar.
- Usage: TLA_JAR=<jar> ./check.sh <Spec> [<Spec> ...]. Run ./check.sh all only for a release or a change to check.sh.
- TRAP 1 (PATH): check.sh calls bare java and needs Git usr/bin tools (grep, mktemp, sed). Export both into the Git Bash PATH, or every config gives 'got unknown'.
- TRAP 2 (verdicts): judge by strings, not exit code. pass = 'No error has been found'; fail = 'violated'.
- TRAP 3 (metadir): one shared TLC metadir across configs gives spurious 'unknown' verdicts. Use a fresh metadir per config, outside the repo. check.sh does this.
- TRAP 4 (BOM): pwsh Out-File/Set-Content utf8 adds a BOM. The TLC cfg parser rejects it ('constant parameter Mode is not assigned'). Strip the BOM before porting spec files.
- TRAP 5 (fetch): the upstream contents API 404s on fork PR head refs. Fetch from the fork easonLiangWorldedtech/Zoo-Code using headRefOid.
- Cap: TLC runs about 3 min each. The largest landed state space is ViewStateRegistration.cfg (2257 states).
- Module choice: check.sh runs <Spec>MC.tla when it exists, else <Spec>.tla. None of the landed groups has an MC module.
- 300-line rule: keep each spec under 300 lines. Split by subsystem when it is longer. The landed carriers keep Mode inside the body, as verified; a split can follow later (reviewer question 3).

## 9. Lifecycle obligations

Folder rule 2: the repo has TypeScript model checks. Do not replace them with specs.

- pnpm lifecycle:model-check runs 11 bounded checkers in order: check-task-lifecycle.ts, check-task-store-concurrency.ts, check-provider-handoff-scheduler.ts, cleanup-protocol:model-check, parser-scope:model-check, check-completion-persistence.ts, check-file-replacement-restart.ts, check-delegated-mode-readers.ts, tool-turn:model-check, check-queue-ask-landing.ts, check-run-state-kernel.ts.
- Two checkers are independent and optional: webview-recovery:model-check and fanout-protocol:model-check.
- Rationale (docs/architecture/task-lifecycle-model.md): the risk is finite safety properties, not temporal liveness or fairness. The explorers call the production transition functions, so there is no spec drift. BFS gives deterministic shortest counterexamples. No Java toolchain is needed.
- TLA+ or Quint fits when temporal properties, fairness, unbounded queues, or refinement between protocol layers are needed.
- Production mapping: delegate(parent,child)=ClineProvider.delegateParentAndOpenChild; interrupt(child)=markDelegatedChildInterrupted; complete(child)=reopenParentFromDelegation; abandon(child)=abandonSubtask.
- PRs carrying the obligation: file-safety 19; view-state 6 (#1552, #1557, #1560, #1562, #1565, #1567); checkpoints 6 (#1496, #2399, #1930, #1929, #2435, #1932).
- RunStateKernel.tla covers the run-state kernel event-order aspect only. #1496 cites it but does not extend it. Lineage variables would multiply the state; the #1021 witness stays in the TS model.
- A checker printing 'passed' proves only its own bounded invariants.

## 10. Stage 2 protocol (per implementation PR)

Follow AGENTS.md Stance and Procedure:

1. Search this folder for a spec of the same subsystem. If one exists, extend it (Procedure 1).
2. Write each failure that the change must prevent as one sentence. Write the sentences from the PR body, before you read review threads.
3. Write each invariant as the opposite of one failure.
4. Run TLC on the unfixed code shape. If the code has no known bug, run the sabotage check: the invariant must fail.
5. Replay each counterexample on the real code. Keep the leaks. Record the false alarms.
6. Write a property test from the same invariant sentence. Run it on the real code.
7. On each fix commit, run check.sh for each changed spec. Spec.cfg must pass. Each Spec.Variant.cfg must fail. Write the result in the spec header.
8. Grow the spec through the ratchet (section 7).

## 11. Reviewer questions

1. Carrier picks (section 6): is #2707 the first writer for the journal module (CheckpointJournal)? Is #2709 the first writer for rollback (RollbackResolve)? Should CheckpointCadence carry the baseline-suppression invariant, with #2399 extending it?
2. Specs before code: this PR lands carrier specs that describe code that is not merged yet. The carriers were verified on PR branches, not on main. MentionRequestOrder also replaces the #2421 version on main. Is landing specs before their code acceptable?
3. MC module split timing: the landed specs keep Mode and sabotage inside the spec body, as verified. When should the split to SpecMC.tla happen: with the first extender of each family, or later?
4. Over-cap specs: ViewStateRegistration (439 lines), ProfileSelectionSettings (492 lines), and StagingIdentityBinding (343 lines) exceed the 300-line cap. Split now, or with the first extender?
