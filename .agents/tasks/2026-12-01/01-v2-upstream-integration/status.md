# Status

- **State:** complete
- **Updated:** 2026-12-01
- **Owner:** Codex implementation sub-agent
- **Checkout:** `/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116`
- **Branch:** `sync/v2-upstream-20261201`
- **Base:** `2050cfbfa2fef21c5ba5fdd55d0a7588cb1a78c2` (`origin/v2`)
- **Commit:** `50bdbd7200bfab1814487264f00559aef1429aa0`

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
- A newer upstream export, `3cecd7141d0a84a485ef2ea5db8eebeabc8c4a53` (parent `ffc88b54af898598a4ff65dcaf6866923495f140`), was merged normally on this same branch; no additional worktree was created. The only content conflict in `packages/app-management/src/cli.ts` was reconciled. Its 200 changed files add app-host limits, app-domain controls, builder fairness, account connect links, and remote-tool revision checks. Config review against the export's merge base found no changes to fork release destinations, installers, runtime provenance, or deploy guards.
- `bun install` after the exported package manifest changes completed without lockfile changes. `bun run e2e:prepare` passed and rebuilt the current app-host test artifacts.
- Focused validation for the new export passed: five app-host/domain scenarios, two remote MCP member-tool scenarios, one local reserved-connect deployment scenario, and one local sandboxed page-build timeout scenario. The two retained local reports and their exact counts are in the integration ledger.
- Final `bun run format`, `bun run check` (31/31), `bun run lockfile:check`, and `bun run apps:protocols` passed. `bun run workspace:check --task` passed after commit and confirmed 191 ahead, 0 behind `origin/v2`. The candidate has two-parent ancestry through the new export and remains local and clean.
- `pr:check --only apps-version` passed. The local description check remains blocked by the earlier candidate's `self-host-sso-auto-join.spec.ts` plan/config mismatch; the branch-wide release-note check is blocked by an earlier commit message containing `<`. The new merge commit's release-note trailer passed its scoped check and was accepted for Cloud, CLI/desktop, and self-host. Details are in `references/integration-ledger.md` for independent review.
- No hosted CI, production, secret validation, push, PR, release, or deployment occurred.
