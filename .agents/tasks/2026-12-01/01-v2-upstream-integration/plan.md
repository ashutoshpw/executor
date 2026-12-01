# Integrate current upstream v2 into the fork

**Date:** 2026-12-01  
**Task:** 01-v2-upstream-integration  
**Owner:** Codex implementation sub-agent  
**Checkout:** `/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116`  
**Branch:** `sync/v2-upstream-20261201` tracking `origin/v2`  
**Base:** `2050cfbfa2fef21c5ba5fdd55d0a7588cb1a78c2`

**Follow-up export:** `3cecd7141d0a84a485ef2ea5db8eebeabc8c4a53` (parent `ffc88b54af898598a4ff65dcaf6866923495f140`)

## Objective

Integrate upstream `ffc88b54af898598a4ff65dcaf6866923495f140` and the previously reviewed local candidate `a124f45c1f61623beaafeb2d19279d7cd38e517d` with ordinary Git merges. Preserve upstream and fork behavior, migrations, immutable protocol history, and fork-owned release/configuration boundaries. Produce a clean local commit candidate for independent review; do not publish it.

## Context

The previous rebase and ledgers are in `.agents/tasks/2026-11-16/01-v2-upstream-rebase/`. Remote `origin/v2` is the merge of the original fork tip `df6781b` and upstream `825cce0`. Migration IDs 15–17 overlap with different meanings in the two histories, so the existing migration runner's numeric-only applied-step checks need forward-only reconciliation.

The checkout's `AGENTS.md` points to `notes/coding-style.md`, `notes/project-orientation.md`, and `notes/deferred.md`, but none exist in the pinned tree. Use the available `DEVELOPMENT.md`, `CONTEXT.md`, `RELEASING.md`, and prior task ledgers as repository guidance; record this path gap.

## Approach

1. Merge pinned upstream normally, then merge the reviewed local candidate normally.
2. Resolve conflicts by combining independently owned behavior and recording material choices in the integration ledger.
3. Reconcile migration histories without changing applied identities, replaying destructive work, or breaking earlier server versions.
4. Preserve generated protocol JSON without inspecting it; use `bun run apps:protocols` and `--write` for current boundary records.
5. Run scoped migration/privacy and fork/runtime E2E scenarios plus the required local checks. Commit the completed candidate for root review.

## Steps

- [x] Create the named branch from the pinned `origin/v2` base and record task ownership.
- [x] Merge upstream and reviewed local candidate; record conflict decisions.
- [x] Reconcile schema migrations and add named E2E coverage for both prior ledgers.
- [x] Verify preservation/configuration boundaries and live app protocol output.
- [x] Format, run focused E2E and static checks, commit, and verify ancestry/cleanliness.

## Follow-up export

- [x] Merge the newly fetched `3cecd7141d0a84a485ef2ea5db8eebeabc8c4a53` export on the existing branch and reconcile the CLI help conflict.
- [x] Install the changed app manifests, prepare local E2E assets, and run named app-host, domain, account-connect, remote-tool, and page-build scenarios.
- [x] Adapt local pre-push checks to the fork's `v2` default and absent hosted workflows; preserve the release/runtime provenance guards.
- [ ] Commit, run scoped `pr:check` gates, verify ancestry and cleanliness, and record any independent-review blocker.

## Acceptance criteria

- Candidate descends from `2050cfb`, `ffc88b5`, `a124f45`, and the follow-up export `3cecd714` with normal merge commits retained.
- Existing fork and upstream product capabilities are represented, including migration data safety and fork release/runtime provenance.
- Focused named E2E scenarios and `bun run check` / `bun run lockfile:check` results are recorded without treating skipped or blocked runs as passing.
- Protocol history is handled without reading or displaying protocol JSON contents.
- Candidate is committed and clean locally; no push, PR, release, or deployment occurs.

## References

- [references/integration-ledger.md](references/integration-ledger.md) — merge decisions, preservation/configuration matrix, migration reconciliation, and validation evidence.
- [2026-11-16 prior task](../../2026-11-16/01-v2-upstream-rebase/plan.md) — prior rebase scope and accepted behavior.
- [Prior status](../../2026-11-16/01-v2-upstream-rebase/status.md) — previous candidate, checks, and known gaps.
- [Prior preservation ledger](../../2026-11-16/01-v2-upstream-rebase/references/preservation.md) — accepted fork/upstream behavior.
- [Prior configuration ledger](../../2026-11-16/01-v2-upstream-rebase/references/configuration-ledger.md) — fork-owned and unconfigured release targets.
