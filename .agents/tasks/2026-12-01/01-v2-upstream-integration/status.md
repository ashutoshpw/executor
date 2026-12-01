# Status

- **State:** done
- **Updated:** 2026-12-01
- **Owner:** Codex implementation sub-agent
- **Checkout:** `/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116`
- **Branch:** `sync/v2-upstream-20261201`
- **Base:** `2050cfbfa2fef21c5ba5fdd55d0a7588cb1a78c2` (`origin/v2`)

## Notes

- The second ordinary merge is committed as a two-parent merge of `47bf7d4c7` and `a124f45c1`. The SDK worker bridge was reconciled to preserve upstream grouping/cache lifetimes and fork blob handles.
- `bun run e2e:prepare` passed. The reviewed-fork, partial-origin, complete-origin, and app-link migration scenarios passed; blob transfer, MCP file resources, task argument/response masking, media storage, organization access, and task/run approval-resume scenarios also passed. Evidence and the one corrected client-mode fixture are in `references/integration-ledger.md`.
- The original task branch `rebase/v2-upstream-20261116`, primary checkout, backup refs, and stash are retained. The task worktree is now on the new integration branch.
- The ordinary merge of upstream `ffc88b5` is committed as `47bf7d4c7`. It has the pinned base and upstream snapshot as its two parents. It had 118 path conflicts; decisions are in `references/integration-ledger.md`.
- Protocol 15 is frozen and the live protocol is now 16. `bun run apps:protocols --write` and the read-only generator check pass.
- The upstream-only intermediate failed `bun run check` after 23/32 checks passed; this is recorded as incomplete integration evidence, not final candidate validation. Lockfile verification passed after `bun install`.
- Required `notes/coding-style.md`, `notes/project-orientation.md`, and `notes/deferred.md` are absent from this pinned tree; see `plan.md` for substitute guidance sources.
- The self-host publishing failure was traced to looking up upstream package source through the host-only registry snapshot. Package copies now stage through the shared copy path and deploy from the saved workspace. The named publishing scenario passed once after the fix; see `references/integration-ledger.md` for the failure history and run evidence.
- Final `bun run format`, `bun run check` (31/31), `bun run lockfile:check`, `bun run apps:protocols`, and `bun run workspace:check --task` passed. Only the unrelated configured-domain publishing scenario was skipped by the focused E2E filter. The candidate descends from the pinned base, upstream snapshot, and reviewed fork candidate; it is clean locally. No push is authorized.
