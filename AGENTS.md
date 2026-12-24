# Working on Executor

Read [CONTEXT.md](CONTEXT.md) for product vocabulary and [coding style](notes/coding-style.md) before changing code.

## Architecture & product boundaries

- **Effect v4 internally, ordinary values and Promises at public SDK / `apps` author boundaries.** Compose Effects directly inside the library; convert at the external boundary and derive author callback types from native contracts.
- **Product-owned authorization.** Core SDK ownership is a lookup primitive, not permission enforcement. Share capabilities and UI views by passing product-specific slots from the host; keep local and hosted product models distinct.
- **Zero-downtime online migrations.** Cloud migrations run before replacement servers deploy (`src/migrate.ts` under a Postgres advisory lock) and failed deploys do not roll back SQL. Add schema first, deploy code using it, drop obsolete fields in a later release; shipped migration/data steps are immutable and idempotent; never reset data, relabel a schema version, or run migrations inside HTTP requests. Verify against `packages/sdk/test/storage-versions.test.ts`.

## Verification & testing

- **Every user-visible product change is proven from what a person or agent sees.** For user-visible product behavior changes, update the feature map (`journeys/src/features/` + `bun run features`), then prove the behavior with a journey (`journeys/test/`) or a surface/invariant test (`x.verifies.ts` + `x.test.ts` + `breaks/*.{patch,json}`, regenerated via `bun run tests` and proved via `bun run tests:break <id>`), or block it with a seam reason (`journeys/src/journeys/blocked.ts`). Internal utilities or unwired shared UI primitives do not need feature-map or `blocked.ts` entries.
- **Never bend a test or journey to pass, and never re-run a failed test or CI job to get a pass.** Replay the printed `LAB_SEED` locally; if the map and product disagree, block and report it.
- **Heavy suites go through `bun run remote -- <command>`** on shared hosts (`bun run check`, `bun run test`, `bun run test:hosted`, `bun run journeys`, `bun run typecheck`). Cloud journeys need `--size xlarge`.

## Workflow & releases

- **Workspace:** keep `~/agent-workspace/executor-next` clean on `main`; do work in a rift workspace on a named branch and run `bun install` + `bun run workspace:check --task`.
- **Before pushing:** run `bun run format`, `bun run check`, and targeted `bun run test <path>`.
- **After pushing:** wait with `bun run ci verdict --sha $(git rev-parse HEAD) --pr <N>` (never poll), then verify `bun run ci proof show --pr <N>` before handover. See `bun run ci --help`.
- **Public `v2` mirror:** `UsefulSoftwareCo/executor` `v2` is exported from `main`. Never push or open PRs directly against `v2`; port external `v2` PRs with `Public-PR: UsefulSoftwareCo/executor#<number> <full head sha>`.
- **Release notes:** add `Release-note: Feature|Improvement|Fix: <plain sentence>` in commit bodies for user-visible changes (`node scripts/releases/release-notes.ts --check origin/main`).
- **`apps` versions & protocols:** changes to `packages/apps` require bumping `packages/apps/package.json`, `bun install`, and `bun run apps:record`. Never edit `node_modules` or `packages/apps/protocols/*.json` directly (`bun patch`, `bun run apps:protocols --write`).
- **Cloud Worker budgets:** never raise budgets to fit a change; record justified growth with `bun run hosted:cloud:worker-sizes --record <worker> "<reason>"`.

## This fork (`ashutoshpw/executor`)

The rules above are upstream's. These override them where they differ; every
intentional difference from upstream is listed in [the fork delta](notes/fork-delta.md).

- **Branches & worktrees:** the default branch is `v2` (not `main`); there is no `executor-next` or rift workspace. Do each task on a named branch in a registered worktree under `~/.worktrees/ashutoshpw/executor/<branch-name>` (PRs: `pr-<number>`). Check `git worktree list` first and keep the default-branch checkout clean.
- **No hosted CI:** the fork has no tracked `.github` workflows, so `bun run ci verdict`/`proof`, `bun run remote`, and deployed-stage checks are unavailable. Run `bun run check` and the targeted `bun run test <path>` / journeys locally, and never claim hosted CI, release or deployment validation.
- **Releases fail closed:** the fork owns no npm package, tap, image, domain or signing identity. `ci` release commands refuse upstream-owned destinations (`ci/src/implementation/destination.ts`) and `scripts/releases/config.ts` refuses upstream targets. Never publish to upstream names.
- **Syncing upstream:** merge `upstream/v2` (never rebase or force-push `origin/v2`) on a `sync/v2-upstream-<date>` branch, weekly or per upstream beta, with `git config rerere.enabled true`. Re-check every [fork delta](notes/fork-delta.md) entry during the sync, and drop the ones upstream made unnecessary. Never open PRs against upstream or send it fixes; the fork maintains its own work. `bun run upstream:report` prints how far behind the fork is and which files would conflict.
- **Migrations:** fork and upstream migration IDs overlap. Never renumber a shipped step; reconcile through the ledger-aware planners described in the fork delta.
