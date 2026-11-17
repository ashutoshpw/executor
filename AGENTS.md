# Working on Executor

Before changing code, read:

1. [Coding style and engineering direction](notes/coding-style.md).
   This is Rhys's guidance for Effect, typed contracts, package layout, public
   SDK imports, sharing between products, UI, testing and collaboration.
2. [Project orientation](notes/project-orientation.md).
   This explains the goal, accepted model, product boundaries and current state.
3. [Deferred work](notes/deferred.md) when choosing what to build next.
   Parked ideas and historical experiments are not implementation instructions.

Apply that guidance across the whole change, including contracts and consumers.
New instructions from Rhys take precedence. Update these notes when a decision
changes instead of leaving conflicting instructions.

The key boundaries are Effect v4 inside the framework, Promise APIs for app
authors, and product-owned authorization. Share capabilities and typed views
without forcing hosted organizations into local. Use public SDK surfaces and
the existing shared UI. See the coding note for details and the pinned Effect
reference.

## Migrations must keep the app online

Cloud migrations run before the replacement server deploys. Every migration
must leave the currently deployed server able to serve requests. A later deploy
failure does not undo committed SQL; the old server must still work afterward.

Add schema first, deploy code that uses it, then remove obsolete fields in a
later release after no running code needs them. Never drop or rename a required
column before deploying its replacement. Do not install a maintenance Worker,
change production routes, or stop traffic to make a migration work. If an online
path is not available, stop and explain the blocker before changing production.

Only our own installs currently need upgrades. Use the supported current baseline
and preserve their data; do not keep obsolete upgrade paths for hypothetical
installs. Never reset data or relabel a schema version to bypass an upgrade.
Record completed steps, keep them immutable, and make repeat runs safe. Do not
replay backfills or rebuild constraints and triggers on every deploy. Bound lock
waits and review write blocking, including index builds.

Verify fresh setup, retained data, repeat runs, rollback/retry, and compatibility
with the running server before release. Use the real database adapter for each
affected product. See [storage migrations](notes/storage.md#current-baseline-and-migrations).

## Tests are E2E only

The only tests in this repository live in `e2e/`. Every test is an E2E scenario
that drives a real server through HTTP, MCP, the CLI or the browser. Unit tests
are banned: do not add `*.test.*`, `*.spec.*`, type tests, `test/` or
`__tests__/` directories anywhere else, including packages, scripts and helpers,
and do not import application implementations into tests. `bun run check` fails
on any test outside `e2e/`.

There are two exceptions. The first is the Go host in
`apps/hosted/self-host/native`. Its `go test` suite covers timing races between
the host's proxy and workerd, and response compression cases such as streamed
chunks, that a real image cannot hit reliably. Run `go test` in that directory
when changing the host; this fork has no tracked workflow to run it for you.

The second is the telemetry collector crate in `packages/telemetry/collector`.
Its `cargo test` suite in `tests/` is limited to seven files, which share
`tests/support/` (scratch directories, and removing those a killed run left):

- `otlp_mapping.rs`: the OTLP/JSON field mapping, the span event limit, the
  name limit, the decoding budget and the row limit, through the crate's
  library.
- `body.rs`: that a response body's end never overtakes a chunk queued before
  it, placed at the exact interleaving and raced, through the crate's library.
  The interleaving cannot be placed from outside the process.
- `memory.rs`: what decoding, the writer and a reader hold, counted by an
  allocator that wraps the system one (and SQLite's own statistics), for a
  corpus of export shapes and the densest exports at the default limit against
  what the code allows each; the writer's fixed state per trace; what one
  export writes to the data directory against the limit the writer enforces, at 1, 4 and 16 MiB, and an export touching many stored pages refused by it (under `target/tmp`, as their files pass 100 MB). One test at a time, as the counter sees
  the whole process.
- `store.rs`: the store's handling of resent and changed spans, trace summaries
  (written in batches, their upkeep counted in SQLite's work), resource
  references and service names stored once, an export past its write limit rolled back with every table as it was, that an export is all or nothing, creating a new
  file, and that operation and body matching agrees with SQLite's FTS5
  `unicode61` tokenizer for every code point and with Motel's full-text and
  `LIKE` queries, through the crate's library. A failure part way through a
  transaction cannot be caused from outside the process, and the comparison
  needs SQLite's own tokenizer beside the collector's.
- `retention.rs`: eviction by age and by size and its order, the bound on one
  retention step with a very large trace, a span that arrives for a trace being
  evicted, resource references through deletion, returning free pages, the store
  format policy (which files it refuses with nothing changed, which links and
  file types at its names it refuses, which stores it empties in place, SQLite's
  own tables after `ANALYZE` or `AUTOINCREMENT` included, that a reset failing
  part way changes nothing, the last checks before a store is served or a reset
  commits, and every state a cut-off first start can leave, a hot journal over
  the application id included), stamps that never go back when the host's clock
  does, that queries, the service list included, leave out a trace being
  evicted, that a trace past the skeleton ceiling is answered in part, keeps its
  earliest spans by either cut and says so, that a read asked to give way is answered so after the request is
  withdrawn, that a query ends at its deadline inside SQLite and while
  matching text, and that a busy, locked or locking-protocol read answers 503
  and a fault 500, through the crate's library.
  Clocks of hours and those file states cannot be set up from outside the
  process.
- `lifecycle.rs`: that the shutdown drain ends however the stop and the drain
  are ordered, through the crate's library. The order cannot be forced from
  outside the process.
- `process.rs`: the built binary as a process, over HTTP and its socket. It
  covers stop signals and the shutdown deadline, a socket path that already
  exists, not acknowledging an export it did not store, gzip bodies, deep nesting
  at the size limit and with a small stack in the environment, a first start cut
  off while creating the store at several points, a drain killed part way, a store
  of another format emptied in place at start and killed while it is emptied, one
  collector per directory with its lock file untouched, a store start-up cannot
  read ending the start, the data directory named in each way, a foreign store
  with a live log refused with nothing changed, the first status after an export,
  the status while rows expire with the writer idle, the write-ahead log's bound
  under sustained ingest with readers, eviction and queries with a small
  `RUST_MIN_STACK`, each query route's fields and types against Motel's recorded
  answers in `tests/fixtures/motel`, every filter and parameter of every route by
  the rows it selects, malformed query strings on every route, lookbacks,
  repeated parameters, malformed cursors, exact cursors at page boundaries and
  paging while traces move, each route's default and maximum limit, a trace's
  logs within its lookback, bounded readers and their deadline, text matching cut
  off by the deadline, a caller hanging up (in SQL or the query's loops) and
  stopping, responses holding their reader until sent, 64 KiB chunks, memory with
  large resources, large names, very large traces, an event-dense span and
  exports made only of events, span events past the limit dropped, counted and
  warned, names past the decoded depth, after the 128th event or in a repeated
  key accepted and named nowhere, refused exports answered briefly (wrong kinds included), an export that writes too much to disk refused and counted, a lowered
  export limit emptying the store and a raised one keeping it, every
  transition of the
  read gate, a gate opening when checkpoints fail, readers held at the gate so
  exports are not refused, reads during eviction, resident memory returned
  after a burst, and the viewer's files: served only from what was read at start,
  never a path a request names, only GET and HEAD, and every viewer directory it
  cannot serve ending the start before the store is touched.
  These run the binary alone, with stores, clocks and resource limits a scenario
  through the product cannot set up.

The fork has no tracked `.github` workflows or collector build actions. Run the
collector's native checks locally when changing it; do not treat inherited
workflow descriptions or caches as active validation.

Tests are not sacred. Delete a scenario when it no longer proves behavior a user
or public API caller depends on, or when other scenarios already cover it. Say
what it covered and why that coverage is not needed. Deletion is not a fix for
a flaky scenario that still guards real behavior: find the race in the product
or the scenario instead.

## Checks

For application features, fixes, and behavior-preserving refactors, use the
[executor-e2e skill](.agents/skills/executor-e2e/SKILL.md).

Run only named scenarios that exercise the code you changed. Never run a full
suite (`e2e:self-host`, `e2e:local`, `e2e:cloud` or `e2e:deployed` without
`--test-name`). This fork has no tracked GitHub workflows, so there is no hosted
suite or post-merge Cloud run to rely on. When a change is cross-cutting, pick one or two
scenarios per changed path and name them in the handoff. Investigate a failure
instead of re-running suites to look for one.

For authenticated testing and bug reproduction, use
[test accounts](notes/test-accounts.md). The fixture command provisions
synthetic users, organization roles and short-lived sessions for self-host,
cloud dev and running test stages. Deployed email-code testing requires an
operator-owned mail domain and inbox service; this fork has none configured.
Do not use upstream inboxes. Keep any session files private and out of tool
output.

Run `bun run format` before committing. `bun run check` runs the format check,
`oxlint`, and the typecheck; use it for local static verification.

`packages/apps/protocols/*.json` are generated records of the app host
protocols. Never read, grep or edit them; run `bun run apps:protocols` and read
its output, and `--write` to record a boundary change. See
[host protocols](notes/apps-publishing.md#host-protocols). Lint rules
live in `.oxlintrc.jsonc`, formatter settings in `.oxfmtrc.json`.

`bun run check` first runs `patches:check` (`scripts/check-patches.ts`): every
`patchedDependencies` selector must name an installed version, and every
installed copy must hold the whole patch: `git apply --reverse --check` at the
exact lines, the file modes the patch names, and no forward apply. Bun skips a stale selector and still exits 0,
so move a patch with its dependency's version, or remove both. Git is stricter
than Bun: after `bun patch --commit`, drop `.bun-tag-*` sections and sections
whose `b/` path is outside the package, and keep `\ No newline at end of file`
markers. Its fixtures are in `scripts/check-patches-fixtures.ts`.
Never edit files under `node_modules` directly; run `bun patch <pkg>` first. On Linux those
files can be hard links into Bun's install cache, which every workspace on the host shares.

Pin every dependency to one exact version; `versions:check`
(`scripts/check-exact-versions.ts`) fails on anything else, including in
`overrides`, `resolutions` and `patchedDependencies` selectors. The only ranges
are the peers `apps` publishes, listed in that script, and they must be plain
npm comparator ranges such as `^16.11.0`. Its fixtures are in
`scripts/check-exact-versions-fixtures.ts`. `bunfig.toml` makes `bun install`
and `bun add` skip versions published less than a day ago.

`bun install --frozen-lockfile` accepts a lock that records an old version of a
workspace package. After changing any `package.json`, including a version bump,
run `bun install` and commit any resulting lockfile change. Use
`bun run lockfile:check` to check the checkout. The release lock-repair scripts
are not run by a tracked workflow in this fork; inspect their guards before
invoking them manually.

The typecheck runs `tsc-rs`, a Rust port of the TypeScript 7 compiler that is
about twice as fast as Go's `tsc` here and has the Effect language service
diagnostics built in. It reports the Effect diagnostics configured in
`tsconfig.json`; it warns that `unstableApiUsage` and `experimentalApiUsage` are
unknown rules because its Effect rules predate them. Effect errors fail the
typecheck; warnings mark rules with too many existing sites to fix at once.
`bun run typecheck` prints errors in full and counts the warnings: the last lines
give each rule's count and the files with the most. `--all-warnings` or
`TYPECHECK_WARNINGS=all` (which also works through `bun run check`) prints each
warning.
Editors still use TypeScript 7 (`tsc` is the native Go compiler), which
`bun install` patches with `@effect/tsgo` in `prepare` for the same diagnostics.
TypeScript 7 has no JavaScript compiler API. The `packages/apps` build scripts
and `e2e/check-boundary.ts` import TypeScript 5.9 as `typescript-5` for it;
do not use that package to typecheck.

## CI

The pinned public fork has no tracked `.github` workflows. The workflow names,
job details, release automation and hosted-runner descriptions from the upstream
repository are not active here. Do not claim hosted CI or release validation,
and do not create placeholder workflow files as part of an unrelated change.

Run local checks directly. Use `bun run format` before committing and
`bun run check` for formatting, lint, typecheck and boundary checks. For product
changes, run only the named E2E scenarios that exercise the changed behavior.
Release, publishing and deployment commands require the explicit fork-owned
configuration described in `RELEASING.md` and fail closed when it is absent.

## Workspace lifecycle

The fork's verified default branch is `v2`. Do not assume a shared preview path,
`main`, or a directory named `.rifts`. Discover registered checkouts with
`git worktree list --porcelain`; check the current branch, upstream and dirty
files before acting. The original checkout and task worktrees have distinct
owners and must remain separate.

Run `bun run workspace:check --default` in the clean default-branch checkout or
`bun run workspace:check --task` in a registered task worktree. The check
reports the remote default branch, current worktree, dirty files and divergence.
It never stashes, resets, switches branches or changes worktree files. Resolve
reported work without discarding it.

Each implementation task gets a named local branch in a registered worktree,
created from the correct base. Use paths under
`~/.worktrees/ashutoshpw/executor/<branch-name>`; PR worktrees use
`~/.worktrees/ashutoshpw/executor/pr-<number>`. Record the owner, branch and
base in `.agents/tasks/`. Do not create another checkout for work already
assigned to an existing task worktree. Give task previews separate ports and
scratch data.

Commit coherent pieces of authorized task work before starting a different task.
Unfinished work stays on a named branch with an explicit owner and status.
A task handoff must name its checkout, branch, commit or PR, checks, and remaining
uncommitted files. Do not leave work only in a dirty shared preview.

A merge is complete only after verifying the remote result and fast-forwarding
the clean default-branch checkout to it. Run `bun run workspace:check --default`
again. Preserve local edits and report a sync blocker instead of resetting.
Keep active task worktrees unchanged until their owners reconcile with the
merged default branch.

Develop locally and keep secrets in 1Password. Publishing, merging, deployment,
and deferred features still require the user's authorization. This workflow
permits local commits for an authorized implementation task; it does not grant
blanket merge or deployment permission.
