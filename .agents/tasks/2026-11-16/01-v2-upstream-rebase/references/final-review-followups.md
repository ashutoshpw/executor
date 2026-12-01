# Final review follow-ups

The independent re-review closed the original migration/recording/cutover
blockers at the source and self-host E2E level. Root applied these smaller P2
repairs directly while the preservation worker owns separate framework,
catalog and organization-MCP fixes. Verification results are recorded below.

## Response media and recording admission

Media preparation outside the policy gate remains non-persistent. The detached
response writer now re-reads policy and prepares the currently masked media
under the organization's gate, saves it there, and appends its record before
releasing the gate. A settings update either completes first and prevents the
save, or follows an admitted save and record. It cannot decline a response only
after its file has been persisted. No guessed cleanup deletes a potentially
shared/deduplicated user-content file.

The tool call still does not wait for media I/O. A concurrent settings update
waits for the in-flight admitted response for that organization. Existing file
size/lifetime limits and best-effort usage-store behavior are unchanged. This
orders the reviewed opt-out race; it does not claim a distributed transaction
between user content and DuckDB or cleanup of every independently failed write.

## Malformed custom mask settings

Invalid custom-mask JSON now fails decoding. The recorder's existing unavailable
policy handling turns both payload flags off; the settings API reports the
unavailable policy instead of silently dropping custom masks.

The existing arguments E2E now seeds an invalid stored policy through the
runner-owned database fixture after normal API-driven setup, restarts the
server and makes a fresh MCP call. Metadata must still be recorded while both
payload fields remain null, and the settings API must return 503. Cleanup
restores the valid row before the pre-existing settings finalizer runs.

Authoring gate: the public invariant is fail-closed recording under unreadable
mask configuration. Restoring the old JSON-to-empty-list fallback would store
payloads and fail the added null assertions. Existing cases covered valid masks
and opt-out, not corrupted text. The actual database/server/MCP boundary is
used, with no implementation imports, source greps or test-only product seam.
The case declares legacy-storage access; no production database is touched.

## Lock lifecycle

Organization lock entries count both active and waiting users. The finalizer
removes an entry only after all holders/waiters have finished, including failed
or interrupted acquisitions. Effect construction alone does not retain entries.
This preserves mutual exclusion while allowing inactive organizations to be
collected. No test-only lock counters or implementation-coupled tests were added.

## Durable record

Superseded status notes were preserved as implementation-history.md. The current
status.md now identifies committed product remediation, passed marketing/upgrade
validation, remaining dirty configuration and the active preservation/test work.
No historical failure is presented as the current result.

## Verification

- The first malformed-policy fixture attempt omitted explicitly restarting the
  stopped product and failed before the target assertion. That setup issue was
  corrected using the existing server-control helper; it is not regression proof.
- Negative control: restoring the old JSON-to-empty-mask fallback caused the
  arguments scenario to fail at `expected {text:custom-policy-must-load} to be
null`. The fixed decoder was restored in a finalizer. Report:
  `.local/e2e/2026-11-16T23-42-42.902Z-self-host-2f2b9a`.
- With the fix restored, the named arguments, responses/media and access cases
  passed: 3 passed, 1 filtered. Report:
  `.local/e2e/2026-11-16T23-47-13.738Z-self-host-a47959`.
- `bun run format`, `bun run check` and `bun run lockfile:check` passed together
  after the source changes; all nine projects typechecked, with 1,801 configured
  warnings. Protocol tooling verified 1-13 unchanged and live 14 recorded.
- Managed Cloud support/download validation stopped before either scenario
  executed: its `SELECT 1` connection probe produced
  DevelopmentDatabaseUnavailable. The marketing build succeeded. No native Cloud
  PostgreSQL migration ran, and no underlying connection cause was exposed.
  Report: `.local/e2e/2026-11-16T23-45-09.469Z-cloud-aa2206`.
- React Doctor's default origin/v2 comparison included imported upstream UI
  diagnostics. Its reported account-security hook expression is present in the
  pinned upstream source. The configuration-only regression check against HEAD
  scanned 26 files and found no new issues; existing UI diagnostics were not
  suppressed or treated as part of an unrelated cleanup.
- Exact race interleavings and multi-process coordination remain outside the
  executed E2E evidence; the source ordering and single-writer boundary were
  independently reviewed. No timing retries or internal test seams were added.
