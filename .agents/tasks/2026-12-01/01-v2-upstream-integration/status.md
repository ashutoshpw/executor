# Status

- **State:** in-progress
- **Updated:** 2026-12-01
- **Owner:** Codex implementation sub-agent
- **Checkout:** `/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116`
- **Branch:** `sync/v2-upstream-20261201`
- **Base:** `2050cfbfa2fef21c5ba5fdd55d0a7588cb1a78c2` (`origin/v2`)

## Notes

- The original task branch `rebase/v2-upstream-20261116`, primary checkout, backup refs, and stash are retained. The task worktree is now on the new integration branch.
- The ordinary merge of upstream `ffc88b5` is resolved but not committed pending formatting, checks, and lockfile verification. It had 118 path conflicts; decisions are in `references/integration-ledger.md`.
- Protocol 15 is frozen and the live protocol is now 16. `bun run apps:protocols --write` and the read-only generator check pass.
- Required `notes/coding-style.md`, `notes/project-orientation.md`, and `notes/deferred.md` are absent from this pinned tree; see `plan.md` for substitute guidance sources.
