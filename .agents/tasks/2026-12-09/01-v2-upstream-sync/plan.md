# Sync upstream v2 through export f660117e6

**Date:** 2026-12-09
**Task:** 01-v2-upstream-sync
**Owner:** Claude Code session (root), with sub-agents for conflict areas
**Checkout:** `~/.worktrees/ashutoshpw/executor/sync-v2-upstream-20261209`
**Branch:** `sync/v2-upstream-20261209` tracking `origin/v2`
**Base:** `05d1bf67f` (`origin/v2`); upstream `f660117e6` (betas 80–83); merge base `3cecd7141`

## Objective

Merge the 68 upstream export commits into the fork with an ordinary merge, adopting
upstream's new test system (the user's decision: retire the fork's `e2e/` tree as upstream
did), keep fork behaviour, and leave `bun run check` green. Establish the ongoing sync
process: fork-delta ledger and an upstream gap report.

## Steps

- [x] Create the worktree and branch; enable `rerere`.
- [x] Merge `upstream/v2`; accept deletion of `e2e/` and upstream-retired scripts; restore
      upstream's apps-next fixture suites the fork had retired.
- [x] Resolve 59 content conflicts (four parallel sub-agents by area, root for docs, package
      files, release scripts and lockfile); follow-up wiring (CLI files command, job crons).
- [x] Typecheck; commit the merge (`8ee253fbd`).
- [x] Fix check fallout: export-only checks, docs references, apps record, apps-off
      reference, lint rules, break patches, dropped organization root route, feature map,
      surface snapshots, Worker sizes, broken marketing notice pages.
- [x] `notes/fork-delta.md`, `bun run upstream:report`, fork section in `AGENTS.md`.
- [x] Targeted `bun run test` runs for migrations, MCP, CLI sign-in, API conformance, release
      rules (see status).
- [ ] User review, then fast-forward `v2` and push (not yet authorized).

## Follow-ups

- Port the coverage listed in `notes/fork-delta.md` ("Coverage to port") into journeys or
  surface tests and remove the matching `blocked-fork.ts` entries.
- Decide on `executor apps login` vs upstream's single sign-in (open decision in the ledger).
- ~~Consider converging the fork's task insights on upstream's tool-call log.~~ Decided: keep
  them, on a SQL store (third pass).

## Status (2026-12-09)

Targeted `bun run test` (no containers): storage versions, job crons, CLI sign-in renewal,
local MCP round trip, local generated API, release rules and release decision pass.

- `local-mcp.lists-tools-then-skills`: the fork's task insights add `_meta["executor/runId"]`
  to every tool result, which shifted normalised IDs; snapshot updated intentionally.
- `local-api-generated`: the fork answers `AppEvaluationFailed` as a declared 422, so the
  `built-in-app-fails-to-evaluate` known defect was retired into a regression case. The built-in
  Executor app still throws `Cannot read properties of undefined (reading 'accounts')` when a
  schedule is configured on a fresh install; that remains a real defect to fix.
  Runs raised from 7× to 10× endpoints: the fork's 93 endpoints left
  `POST /v1/account-connections/oauth/start` unreached at the fixed seed.
- Not run: hosted tests (`bun run test:hosted` needs containers, which need the user's approval).
- `bun run check`: 35/35 after regenerating `policy/coverage.md`.

## Status (2026-12-09, second pass)

- `4bd40cad8`: self-host image builds again (DuckDB external, capnp comma, Go duplicate), Cloud
  file links restored (`fileLinkSecret`), streamed file routes declare their answers.
- `b38c19ad7`: fork coverage (13 journeys, 3 in-process tests), seams for what stays blocked.
- Hosted tests: Cloud `mcp-round-trip`, `registry-cors`, `hosted-api-conformance` pass. Self-host
  cannot be reached from this host: the iptables OUTPUT chain drops 172.16.0.0/12 before Docker's
  rules, so the lab's proxy times out; the product itself answers inside its network.
- Weekly `upstream:report` scheduled in T3 (Mondays 09:00).
- Recommendations recorded in `notes/fork-delta.md`: converge on upstream's single sign-in and on
  its tool-call log.

## Status (2026-12-09, third pass: insights store)

- `35593cc93`: hosted migration planners accept step 28 `usage_records`. Deploy this release
  first; the next one creates `hosted_usage_tool_calls` (two-release rollout).
- Commit B: task and usage insights on a SQL store (`hosted_usage_tool_calls`) for Cloud and
  self-host; self-host's DuckDB store and dependency removed; hourly scrub and 90-day prune jobs;
  Cloud `/org/<slug>` serves Home instead of redirecting to Apps; the insights settings form keeps
  "Saved" across its remount.
- Journeys: `fork-insights.{tasks,usage,own-usage,mcp-task}-{cloud,self-host}` and
  `fork-insights-web.{tasks,home,own-usage,settings}-{cloud,self-host}`, each with a break.
  The `unavailable` behaviours and their seams are gone; linked task files and the
  recording-off deletion stay blocked as "not yet proven".
- Ledger breaks re-proved (3/3); `storage-versions` passes; `bun run check` 35/35, no worker-size
  growth.
- Commit C: the Files lifetime form keeps "Saved" across its remount
  (`fork-files-web.ttl-saved-{cloud,self-host}`); `executor files put` sends the file's length,
  which Cloud and self-host require, instead of a chunked stream that self-host refused with 411
  `FileLengthRequired` (Effect's fetch client drops `content-length` from stream bodies; the CLI
  now sends a file-backed Blob) (`fork-files.cli-put-self-host`).
