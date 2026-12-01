# Independent rebase review and accepted remediation

Reviewed candidate: `97f5d2cc6933154364e70525280782ddccee81af`.
Original supported fork baseline: `df6781b33f5709d97f299e12ebe799bcd995ea61`.
Root accepts these findings as blockers to updating local v2. Configuration work
is still owned by its active worker; product remediation starts after that phase
to avoid concurrent source edits, builds and scenario runs.

## P1: immutable hosted migration identities

Original IDs 11-14 are file_handle_listing, task_insights,
task_insights_responses and task_insights_default_on. The candidate reuses those
IDs for group_account_connections, tool_call_log, personal_accounts and
file_handle_listing, moving previously applied task steps to 15-17.

Root verified both maps directly from the pinned commits. Restore the original
IDs and their behavior; append incoming work under unused IDs. Do not rewrite or
relabel stored journal rows. Add retained-data/repeat/retry coverage seeded with
the actual original fork identities rather than a downgraded candidate ledger.

## P1: payload recording after opt-out and scrub

In task-insights-settings.ts, a pending settings read can return enabled values
after its generation changes; the generation currently guards caching only.
usage.ts can then append a record after usage-store.ts's opt-out scrub has
flushed and removed existing payload. A later buffer flush restores payload.

Coordinate stale reads, record admission and scrub ordering. Cover both arguments
and responses at the real server/storage boundary, with deterministic ordering
where existing external request/database controls allow it. Preserve fail-closed
settings failures, masking, metadata logging and organization isolation.

## P2: shared accounts created during migration handoff

personal-account-schema.ts snapshots shared accounts then converts only the
snapshot. The original server can create another shared account while it remains
online; the current source explicitly leaves that account shared and unusable
after cutover. Recover such writes without stopping traffic or replaying a
completed broad backfill on every deploy. Preserve backup/audit and account/app
links. Verify the old-server write window and retained-data/repeat behavior.

## Required acceptance evidence

- Read original/candidate/upstream source and use public API E2E boundaries.
- Existing successful typechecks and two scenarios do not close these findings.
- Existing migration, task argument/response/access, organization MCP, JWT and
  multi-organization scenarios provide focused follow-up targets.
- Add only meaningful regression coverage; no source-grep tests, implementation
  imports, test-only production seams, retries, skips or weaker assertions.
- Obtain independent Luna review of the fixes and final configuration.
- Do not update original local v2 or publish/deploy until accepted.

## Confirmed configuration input

User confirmed there is no npm package, Homebrew tap or Cloud/publishing domain
for this fork yet. Leave those channels unconfigured and require explicit owned
values before use. Known GitHub repository identity remains ashutoshpw/executor.
