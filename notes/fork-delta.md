# Fork delta

Every intentional difference between `ashutoshpw/executor` (`v2`) and upstream
`UsefulSoftwareCo/executor` (`v2`). Review this list at each upstream sync: drop an
entry when upstream ships the same behaviour, and send generic fixes upstream with
`Public-PR:` so they leave the fork. `bun run upstream:report` shows the current gap.

Last reviewed: 2026-12-09, sync of upstream export `f660117e6` (betas 80–83).

## Sync policy

- Ordinary merges of `upstream/v2` on a `sync/v2-upstream-<date>` branch; never rebase
  or force-push `origin/v2`. Keep `rerere` on so repeated resolutions replay.
- The fork uses upstream's test system (`journeys/`, `ci/`, `lab/`, `surface/`,
  `policy/`, package `*.test.ts`). The fork's old `e2e/` tree was retired on
  2026-12-09; fork behaviour still covered only there is listed under "Coverage to port".

## Repository and release configuration (fail closed)

| Area                          | Fork behaviour                                                                                                                                                                                                          | Where                                                                                                                  |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Release destinations          | `ci release` commands and the publisher refuse any destination targeting UsefulSoftwareCo repos, packages, taps, images or `executor.sh`; product builds (`ci products`) still run                                      | `ci/src/implementation/destination.ts`, `ci/src/commands/release.ts`, `ci/src/implementation/publish.ts`               |
| Release settings              | `EXECUTOR_RELEASE_REPOSITORY`, `EXECUTOR_NPM_PACKAGE`, `EXECUTOR_HOMEBREW_TAP`, `EXECUTOR_CONTAINER_IMAGE`, `EXECUTOR_PUBLIC_SITE_URL` default to the fork and refuse upstream targets                                  | `scripts/releases/config.ts`                                                                                           |
| npm queries                   | Published-release lookup uses the configured fork package, none by default                                                                                                                                              | `scripts/releases/published.ts`, `npm-launcher.mjs`                                                                    |
| apps package                  | Never published or compared with npm; hosts serve the checkout's framework. Version carries a `-fork.N` suffix (`0.0.1-beta.151-fork.1`)                                                                                | `scripts/releases/apps-published.ts`, `packages/apps/package.json`                                                     |
| Host protocols                | Fork protocol records 15 and 16 (blob handles, service-account grant)                                                                                                                                                   | `packages/apps/protocols/` (generated; use `bun run apps:protocols`)                                                   |
| Release notes                 | Fork release-note checks and audience rules                                                                                                                                                                             | `scripts/releases/release-notes.ts`                                                                                    |
| Secrets                       | `with:*` scripts read `.env.fork-*.op` files; `dns:deploy` uses `with:cloud`                                                                                                                                            | `package.json`                                                                                                         |
| Cloud infra                   | Alchemy stacks require the fork deployment scope and opt-in variables; GitHub ruleset and release environments only for `ashutoshpw/executor` on `v2`; fork OAuth callback origin `EXECUTOR_FORK_OAUTH_CALLBACK_ORIGIN` | `apps/hosted/cloud/alchemy.*.ts`, `src/infrastructure/deploy-settings.ts`, `src/implementation/test-stage-commands.ts` |
| Workspace check               | `v2` default branch, task worktrees under `~/.worktrees/ashutoshpw/executor`                                                                                                                                            | `scripts/workspace-check.sh`                                                                                           |
| Checks the export cannot pass | `exported-words`, `public-export`, `release-environments`, `release-images` report not applicable; check-docs treats export-stripped paths as present and skips `.agents/tasks` records                                 | `scripts/fork-public-export.ts`, `scripts/check.ts`, `scripts/check-docs.ts`                                           |
| Cloud Worker sizes            | `api`, `app-pages`, `dashboard`, `mcp-server` recorded with the fork features' growth (+90–124 KB each)                                                                                                                 | `apps/hosted/cloud/worker-sizes.json`                                                                                  |
| Marketing                     | `about-executor`, `google-workspace` and `pricing` are fork notices (no hosted service or Google OAuth client)                                                                                                          | `apps/marketing/src/pages/`                                                                                            |
| Feature map                   | Fork features claimed in `fork-*` modules, every behaviour blocked until its journey is ported; fork plumbing in `fork-unclaimed.ts`                                                                                    | `journeys/src/features/*/fork-*.ts`, `journeys/src/journeys/blocked-fork.ts`, `journeys/src/fork-unclaimed.ts`         |
| Docs                          | Fork notes in `AGENTS.md`, `DEVELOPMENT.md`, `RELEASING.md`, `README.md`, self-host and release READMEs; install docs build from source with `bun run ci products build`; changelog links point at fork releases        | those files, `apps/docs/release-commands.ts`, the app-authoring `deploy.md` skill                                      |

## Product features only in the fork

- **File handles / user content**: `ctx.blobs`, signed upload/download links, `/api/file-links/*`, `executor files get|put`, MCP file resources (`executor-file://`), Files page and preview drawer (PDF, Markdown, images, CSV/TSV, Excel, HTML, audio/video), retention settings, hosted `file-handle-expiry` job (every 10 min).
- **Task insights**: task and run IDs through MCP calls, argument/response recording with credential masking, admin Tasks view, Home usage insights (DuckDB). Upstream now has its own tool-call log and Activity page; both run side by side. Candidate to converge on upstream's log in a later sync.
- **Organization MCP URLs**: `/org/<handle>/mcp` with OAuth discovery, grants and pinned-organization consent. Upstream retired per-app MCP pass-through; the fork followed that on 2026-12-09.
- **Self-host**: multiple organizations, ownership transfer, publishing apps to the host's own catalog beside the upstream registry, serving the checkout's built apps framework, update notices from fork releases.
- **Service-account JWT bearer grant** (host protocol 14+).
- **Dashboard**: command bar, theme choice, organization settings tabs (`?tab=`), retained app icons, public registry apps in Add app.
- **API**: failed tool calls answer 422 so Cloudflare keeps the tool's message.

## Migration reconciliation

Fork and upstream shipped different steps under the same IDs. Planners pick the plan
from the names recorded in the ledger; no shipped step is renumbered.

- **Hosted** (`apps/hosted/server/src/implementation/migrations.ts`): both existing fork
  ledgers (1–14 then 15–18, and the older origin layout 15–19) are unchanged; upstream's
  `oauth_token_indexes` runs as ID 20 after them. Upstream-origin databases
  (row 10 `group_account_connections`) run upstream 11/13 if missing, then the fork's
  steps at IDs 21–27. Unknown ledgers stop with `UnsupportedHostedMigrationLedger`.
- **Local** (`apps/local/server/src/implementation/storage.ts`): fork `3_file_handles`,
  upstream's tool-call table as `4_tool_calls`; an upstream-first store (ID 3 = tool calls)
  gets file handles at ID 4.

## Coverage to port into upstream's test system

The retired `e2e/` scenarios covered these fork behaviours; port them as journeys or
`*.verifies.ts` surface tests (`bun run tests`, `bun run tests:break <id>`):

- Hosted and local migration ledgers above (fork, origin, upstream-origin, repeat runs).
- File handles: uploads/downloads, ranges, links, MCP resources, files CLI, previews.
- Task insights recording, masking, access and resumed approvals.
- Organization MCP URLs as OAuth resources; refusals.
- Self-host publishing, own framework version, multi-organization, ownership transfer.
- Release fail-closed guards and fork release-note rules.

## Open decisions

- **`executor apps login`**: the fork keeps a separate sign-in for `executor apps` commands.
  Upstream's map (`sign-in.cli-sign-in/apps-use-login`) and its journeys
  `cli-sign-in.approved-cloud` / `cli-sign-in.approved-self-host` expect app commands to use
  `executor login`, so those journeys are expected to fail on the fork until it converges on
  upstream's single sign-in or the disagreement is resolved another way.
