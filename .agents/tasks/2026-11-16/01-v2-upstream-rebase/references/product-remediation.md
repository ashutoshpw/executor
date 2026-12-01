# Product remediation

## Ownership and scope

- Owner: product remediation in `/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116`.
- Branch: `rebase/v2-upstream-20261116`.
- Starting HEAD: `97f5d2cc6933154364e70525280782ddccee81af`.
- The configuration worker's dirty files, task `plan.md` and `status.md`, the root configuration ledger, and the original `localv2` checkout were left untouched. No generated protocol JSON was read or edited.

## P1: immutable hosted migration identities

The original fork journal maps IDs 11–14 to `file_handle_listing`, `task_insights`, `task_insights_responses`, and `task_insights_default_on`. Those names and implementations remain at those IDs. The installed Effect migrator reads the latest numeric ID and skips every migration at or below it; it does not reconcile the journal name. The current source map also confirms the original names at the pinned fork baseline.

Incoming work now follows the immutable fork steps: step 15 installs the personal-account compatibility bridge, step 16 removes and audits group-shared pending connections, step 17 creates the tool-call log schema, and step 18 converts the one-time shared-account snapshot. Step 15 commits separately from the bulk conversion so its trigger table locks are released first and the bridge survives a later migration rollback.

The primary migration scenario now reconstructs the true original 1–14 journal, keeps original account, app-link, file-handle and task-setting rows, confirms the original task row omitted an explicit response choice, forces step 18 to fail and roll back, retries, starts again, and verifies steps 15–18 are recorded once. It also checks account ownership, app links, group grants, pending sign-ins, settings, file visibility, audit rows and backup rows. Group-pending sign-ins are deleted by step 16 and now receive their own append-only backup entry in that same transaction.

The temporary file fixture now connects an app-scoped `team` account before calling the file tool, then unlinks and deletes that fixture account. The late-write assertions now read the results of the seven SQL mutations separately from the subsequent `SELECT` results.

## P1: recording opt-out and scrub ordering

`readableRecordingSettings` checks the organization generation after an asynchronous database read. If a setting update published while the read was pending, the reader returns the newly published cached settings instead of returning its stale value.

The self-host `UsageStore` now has an organization-scoped admission lock. Settings updates hold it through database save, cache publication and payload scrub. Argument admission holds it through the policy read and synchronous store append. Response admission reacquires it after media saving, re-reads current argument/response flags and masking keys, then appends the payload. This orders setting changes against buffered as well as persisted payloads. Metadata-only tool-call logging, fail-closed settings reads, organization filtering, masking and independent argument/response switches remain in their existing paths.

The deterministic concurrency regression requested for the two in-flight windows remains unverified. The task-payload store is a process-owned DuckDB buffer; the available SQL fixture helper stops the server before it can write SQL, and the existing request holds cannot stop execution between the settings read and the synchronous buffer append. A stress race would depend on timing, and adding a production test seam would violate the E2E boundary. The existing argument, response, access and metadata E2Es passed, but they do not prove those exact interleavings or demonstrate a pre-fix negative control. The generation cache and admission lock are process-local; this evidence does not establish cross-process coordination if multiple self-host processes share storage.

## P2: old-server shared-account writes during cutover

Step 15 installs database triggers that remain after step 18. They convert legacy shared-account inserts and kind changes to personal ownership, audit the original row, remove and audit later group grants, normalize pending shared sign-ins, and reconcile late user links with the same app-link eligibility rules as the one-time backfill. Existing app links remain usable. This avoids another global backfill on later starts.

The primary E2E performs a legacy-shaped account, group, user-link, app-link and connection-access write through the runner's real self-host PGlite database after the migration journal reaches step 18. The current server then restarts, exposes the account to all callers through its app link, restricts the personal link to its owner, retains the expected backup rows, and accepts the pending connection as personal. The test also covers the rollback/retry path after step 15 has committed.

This verifies the database trigger boundary with legacy-shaped SQL and the replacement server. It does not run the original server process concurrently with migration. The Cloud target's migration plan is `N/A` because its shared Worker database cannot use the runner-owned legacy-storage fixture. No Cloud PostgreSQL stage or production database was used, so native Cloud PostgreSQL execution remains unverified.

## Verification

`bun run e2e:prepare` passed after the product migration change. `bun run format` passed. `bun run check` passed all static guards and typechecked all nine projects; it reported 1,801 configured warnings.

Named self-host scenarios passed:

- `bun run e2e:self-host --test-name 'upgrading hosted storage makes each shared account'`: 1 passed, 1 filtered; report `.local/e2e/2026-11-16T22-55-36.915Z-self-host-7636cb`.
- `bun run e2e:self-host --test-name 'upgrading hosted storage turns a member|hosted profiles upgrade to members'`: 2 passed, 1 filtered; report `.local/e2e/2026-11-16T22-57-42.692Z-self-host-4fdc0a`.
  The local E2E runner's retention step removed this raw report on 2026-11-17 before runtime-origin validation; its directory is no longer available. The command and observed count above are retained, but not the run artifacts.
- `bun run e2e:self-host --test-name 'Task insights keep tool arguments by default|Task insights keep tool responses by default|Members cannot read tasks or change the task insights setting'`: 3 passed, 1 filtered; report `.local/e2e/2026-11-16T22-58-19.788Z-self-host-62f5e5`.
- `bun run e2e:self-host --test-name "Usage insights count each agent's tool calls"`: 1 passed, 2 filtered; report `.local/e2e/2026-11-16T23-03-48.640Z-self-host-bade9f`.

The initial migration runs also exposed and corrected three separate issues: the file fixture lacked its required app account; the group-connection cleanup left its deleted row unaudited; and the late-write test destructured SQL mutation results instead of the later reads. The broad first migration filter also selected one unrelated app-account upgrade scenario, which passed. Narrow filters above are the final evidence. All failed-run reports remain under `.local/e2e/` except folders pruned by the E2E runner's documented retention policy.

## Handoff

No independent re-review has run on this product remediation. Root owns the later independent check and final combined documentation/configuration commit. No push, PR, release, deployment or production access occurred.
