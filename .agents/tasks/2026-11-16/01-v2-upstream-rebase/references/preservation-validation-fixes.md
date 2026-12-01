# Bounded preservation validation fixes

- **Date:** 2026-11-16
- **Owner:** implementation sub-agent
- **Checkout:** `/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116`
- **Branch:** `rebase/v2-upstream-20261116`
- **Base HEAD:** `1a8d3ea3fe8cf4dd001fe5bb905b3735c9f33418`

This note covers the three newly failing self-host scenarios from
`.local/e2e/2026-11-16T23-13-02.123Z-self-host-d7e1f8`. The other dirty taskworktree
files remain outside this change.

## Diagnosis and repair

### Host framework build error

The failed request was HTTP 422 and returned the typed public error
`VersionBuildFailed`. `packages/sdk/src/contracts/version.ts` defines that
error for a deploy whose build failed and explicitly documents that deploys
report it; the app-management and hosted API contracts expose the same type.
The scenario's `DeploymentBuildFailed` expectation was stale. It now expects
`VersionBuildFailed`, while keeping its checks that the host serves its own
framework version, a published version installs from the registry, a disabled
host framework refuses that version, and the retained app still runs.

### Self-host public listing

The preserved run reached publication successfully: the publish request returned
200 with the expected package name and commit. Its unauthenticated public list
then returned `[]`. The fixture used `@<slug>.executor.invalid/<label>` but sent
no `executor-wire-revision` header. `requestWireRevision` treats an absent
header as revision 0. `registryForRevision` adapts that old client format, and
`revisionZeroCatalog` only exposes names the old package-name schema can read;
it cannot represent a dotted, configured publishing scope such as
`<slug>.executor.invalid`.

The public list request now sends `currentClient`'s revision 1 header while
remaining unauthenticated. The fresh self-host fixture explicitly sets
`EXECUTOR_PUBLISHING_DOMAIN=executor.invalid`, a reserved synthetic domain, so
the test proves current-client discovery without claiming or using a public
namespace. The existing checks still prove that the public registry serves only
this host's source and that the organization catalog composes this host's and
the upstream registry's listings.

### Organization MCP install instructions

The captured failure screenshot shows `/org/<slug>/connect` now renders the
Connections overview, with a Full access card and its Connect button. The
shared `ConnectPage` and `ScopedConnectionsPage` source opens a dialog from
that button; the dialog renders `McpInstallInstructions` with the organization's
endpoint. The test now opens that full-access dialog before selecting Prompt,
MCP URL, Command and personal access token instructions. Existing assertions
continue to require the organization name, slug, and `/org/<slug>/mcp` in the
prompt and install details. The separate `mcp-organization-oauth` scenario
continues to own protected-resource metadata, the organization-specific OAuth
grant and token behavior.

No production source change, test seam, retry, skip, assertion relaxation or
deadline change was needed.

This verifies only the local self-host flows and public contracts exercised
here. It is not hosted Cloud, release, deployment or production evidence; root
owns the independent review and final Cloud check.

## Validation

Initial failed evidence:

- Diagnostics: `.local/e2e/2026-11-16T23-13-02.123Z-self-host-d7e1f8/self-host/report/diagnostics/results.json`
- Browser failure capture: `.local/e2e/2026-11-16T23-13-02.123Z-self-host-d7e1f8/self-host/report/evidence/897eb3adcbdf7932/failure.png`
- Publication request evidence: `.local/e2e/2026-11-16T23-13-02.123Z-self-host-d7e1f8/self-host/report/evidence/7c732220fe5bdcb8/requests.json`

Commands and outcomes:

- `bun run e2e:prepare`: passed; all preparation steps were restored from the
  existing cache.
- `bun run e2e:self-host --test-name 'The self-host product builds an app pinned|Self-host organizations publish apps to the server|self-host agent prompts and install instructions name the organization|A self-host server publishes under its configured domain'`: 4 passed, 0
  failed across 3 spec files. One local-only framework scenario was not run by
  the self-host target. Report:
  `.local/e2e/2026-11-16T23-27-45.257Z-self-host-2f860b`.
- `bun run format:check`: passed across 2,923 files. `bun run format` completed.
- `bun run check`: passed, including lint, 9/9 typecheck projects, protocol,
  telemetry, API-error and E2E-boundary checks. The typecheck reported 1,801
  configured warnings.

The unrelated resource-file, multi-organization, JWT initial and concurrent-
renewal scenarios passed in the initial run and were not rerun.

The pre-existing root-owned `.executor.invalid` namespace substitutions in
`e2e/tests/self-host-publishing.spec.ts` remain unstaged. This commit stages only
the current-client header and explicit synthetic-domain fixture additions from
that shared spec.
