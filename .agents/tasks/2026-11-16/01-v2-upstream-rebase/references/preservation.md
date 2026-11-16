# Preservation ledger

## Fork behavior to retain

- Blob store, ctx.blobs and user-content files, transfer limits and authorization.
- File APIs, CLI, MCP resources, Files dashboard and all existing preview types.
- DuckDB usage/task insights; task/run correlation; argument/response controls,
  masking, scrubbing and organization access restrictions.
- Self-host multiple organizations, owner transfer and SSO auto-join.
- JWT bearer service-account authentication and the associated host protocol.
- Fork apps-framework version and serving the checkout's framework.
- Self-host publishing/catalog alongside the official and public app registries.
- Organization MCP URLs, resource discovery and OAuth restrictions.
- Command bar, live theme choice and settings tabs.
- Explicit HTTP 422 tool/provider/evaluation failures.

## Upstream behavior to retain

- Personal hosted accounts and app-scoped links; no restored shared-account API.
- Activity metadata log, separate from recorded task arguments/responses.
- Rust collector replacing Motel, remote CLI and native MCP media/files.
- Storage migrations 4.0.16/4.0.17 and shared app_event discovery.
- GitHub archive launcher and removal of obsolete v1 import machinery.

## Reconciliation rules

- Inspect conflicts semantically; never select an entire side without evidence.
- Keep existing installations' data and immutable applied migration steps.
- Validate retained-data/repeat/retry behavior through existing E2E boundaries.
- Never read or edit generated protocol JSON; use apps:protocols tooling.
- Record each substantial adaptation and any omitted behavior here.

## Evidence

Preimplementation Luna review accepted before implementation. The upstream target
is an ancestor, and the final range-diff accounting and local verification are in
`../status.md`. Independent review remains pending.

## Rebase decisions

- `27187dfd7` (typed tool failure status): kept upstream's failure messages and
  provenance while setting `AppEvaluationFailed`, `AppProviderFailed`, and
  `ToolCallFailed` to HTTP 422. Updated the retained real-server scenarios at
  each observable boundary, including OpenAPI/log status grouping, dashboard
  batch reads, dynamic skills, local runtime calls and the app-backed catalog.
  This protects the public behavior that keeps a tool's message visible through
  Cloudflare's error handling; it changes assertions in existing E2E journeys
  and adds no test seam. Kept nested provider response statuses such as 502,
  `OAuthRenewalFailed`, raw catalog service failures and platform/runtime 502s.
- `17404fc12` (pending provider hosts): kept the upstream account-health
  `pendingHosts` field, refusal guidance and Accounts-tab reconnect notice in the
  fork's shared UI while retaining its existing `CopyButton` and loading
  `Skeleton` imports and flows. Kept both the fork's underscore-host scenario
  and the upstream added-host/reconnect scenario registered in `test-plan.ts`.
  The new E2E journey covers the public account-health result, outbound refusal
  and reconnect recovery through real hosted APIs; the existing underscore
  scenario does not cover post-connection host changes. No test seam was added.
- `3ef958dfa` (usage insights): kept `HostedUsage` alongside upstream
  `HostedToolCalls` in the API contract and handlers. MCP carries both grant
  attribution and hosted background work; API requests carry both key attribution
  and call-log caller attribution. Approval resumes keep the usage app/tool fields
  inside the upstream call-log wrapper. The DuckDB usage store remains limited to
  call counts, identifiers, outcome, error type and duration; it does not replace
  upstream's richer call lifecycle log or receive arguments/results.
- `77516d417` (self-host multiple organizations): kept the new instance record
  and its append-only `private_self_host_migrations` backfill after hosted schema
  migrations. The registration flow now resolves SSO auto-join to the recorded
  primary organization, while retaining upstream's typed SSO refusal codes. It no
  longer assumes that the instance has exactly one organization. Both the new
  multi-organization scenarios and upstream's LAN HTTP dashboard scenario remain
  registered.
- `dfa8d7df6` (command bar): carried the navigation items and host command items
  into the current shared shell, with upstream's Activity page in both sidebar
  and command palette. Kept the upstream dashboard setup redirect and sign-out
  callback/error handling. Dropped the branch's obsolete `V1ImportNotice`, in
  line with upstream's removal of v1 import.
- `e5dd4b0d6` (theme choice): kept the Light/Dark/System controls and shared theme
  hook in the current account menu. Upstream now owns the shared setup frame and
  its logo, so applied the dark-mode logo treatment there instead of restoring the
  branch's removed `SetupPageFrame` or duplicating its logo in the agent setup page.
- `f922c59aa` (organization MCP URLs): retained organization-bound URLs and names
  in both the current Add App dialog prompts and shared connection installation
  targets. Rebased onto the upstream scoped-connection pages and shared custom
  app form. The standalone custom-app route is already removed upstream, so the
  new scenario follows Apps → Add app → From an MCP server instead of restoring
  the old route.
- `be96e57d9` (public app registry): retained the public publications query,
  reviewed-commit copy mutation, and product-owned app acknowledgement in both
  local and hosted Add App flows. Integrated public rows into upstream's shared
  catalog component while keeping its official `CatalogListing`, feed status and
  error UI, incremental list, page frame, loading states, and make-your-own
  actions. Registry read errors are shown separately and do not hide official
  catalog rows. No protocol JSON was edited; a later accidental broad search is
  recorded in `status.md`.
- `7f0684457` (automation usage and Home landing): retained the upstream
  Activity call log and its pruning while adding the fork's metadata-only DuckDB
  observer for schedule and workflow calls. The observer wraps the automation
  call without replacing the fork's `CallFailureSources` classification or the
  upstream call result. Self-host provides the observer from its local usage
  store; no arguments or responses are recorded. Default sign-in and the
  last-used organization now land on Home, explicit redirects remain unchanged,
  and first-run setup still lands on `/setup/accounts`.
- `30861d854` (instance owner transfer and SSO auto-join): retained the owner-only
  transfer-candidate and transfer endpoints, transactional conditional ownership
  move, and Account Security UI with typed-email confirmation. The UI composes
  with upstream's SSO connection card and coded refusal messages. The existing
  multi-organization E2E scenario covers candidate authorization, invalid targets,
  confirmation, and the old/new owner's organization-creation rights.
- The same commit's SSO scenario is merged into the upstream self-host SSO spec,
  preserving its HTTPS endpoint, UserInfo, email verification, account-linking and
  redirect refusal journeys. The added API journey verifies that a new allowlisted
  user joins the recorded setup organization even when another exists, a returning
  user keeps only their existing organization, and a disallowed domain cannot create
  an account. This is distinct from the existing SSO security assertions.
- The shared IdP keeps exact callback-origin checks and PKCE whenever an application
  origin is configured. Cloud explicitly enables strict Basic client authentication;
  self-host continues to accept its form-based client credentials. The new self-host
  fixture can omit the unknown application port, in which case redirects stay on
  loopback and the product still uses its HTTPS issuer. Docker release login selects
  the setup organization by slug while retaining the upstream stall report.
- `e2874ca93` (dark dialogs and command-bar organization switching): kept upstream's
  first-field focus, focus restoration, viewport-height cap and dialog scrolling, while
  applying the fork's raised popover surface and stronger dark-mode scrim. Retained the
  command-bar scenario's real organization switch without reload, and both dark/light
  dashboard page scenarios.
- `acff40bc4` (streaming blob writes): added `putStream` to the current SDK contract
  without displacing upstream's `removeAll` contract. Memory and filesystem adapters
  stage a complete object before publishing it; the R2 adapter does not retry a
  single-use stream and enforces its known-size limit; the workerd disk adapter streams
  only when length is known and buffers unknown-length writes to avoid publishing a
  truncated body. All adapters preserve source errors and exact-size checks. Kept
  upstream's read-only build adapter refusals and runtime span behavior. The workerd
  adapter also retains the fork's native byte-range request, 416 size lookup, and
  200 whole-object range fallback. Filesystem cleanup still removes temporary staging
  directories after failed or interrupted writes.
- `4a2cb9cc4` (code-mode output statement): kept upstream's current guidance that
  Executor imposes no output cap and returns values and logs whole. Current source
  documents the 32 MiB Workers RPC per-value ceiling and Cloud's 128 MB session memory;
  the MCP forwarder states there is no Executor result cap, and the large-result E2E
  scenario covers values far above 100,000 bytes. The fork commit's 100,000-byte
  truncation statement is therefore stale. The required `bun run executor:intro`
  generator refreshed the digest, leaving the commit empty after conflict resolution.
  The E2E scenario has not yet run in this task.
- `940ddb038` (`ctx.blobs` API): retained the fork's author-facing blob handle
  contract, runtime adapter and current protocol 14 blob messages. The frozen protocol
  13 source files match the reviewed upstream target. To avoid inspecting or hand-editing
  the conflict-marked JSON record, removed it and regenerated the snapshots with
  `bun run apps:protocols --write`; the generator reported protocols 1–13 unchanged,
  recorded protocol 14, and confirmed compatibility. A plain `bun run apps:protocols`
  check then passed. The only JSON contents came from the project generator.
- `60ed6c563` (user-content file handles): retained the product-owned file store,
  invocation-bound blob controls and worker-side streaming transfer. Conflict resolution
  keeps upstream's revision-aware outbound callback and typed `runnerReply` wrapper,
  forwarding the optional blob callback through that same wrapper. Hosts without a
  user-content store still expose no file capability.
- `e9878a4ed` (organization file retention): kept the fork's existing
  `10_file_handles` journal identity, then appended upstream's group-account,
  tool-call-log and personal-account migrations as steps 11, 12 and 13. Effect's
  `Migrator.fromRecord` parses the numeric prefix as the persisted migration ID; an
  existing step 10 cannot be reinterpreted as a different migration or relabeled.
  The upstream account steps are not present in this fork's migration history, so
  appending them preserves the completed file-handle step and applies each new step
  once. The personal-account migration remains data-backed and keeps the legacy
  columns, which the pre-rebase fork server reads; it does not drop or rename fields.
  Existing personal-account and legacy-profile E2E scenarios now target step 13 and
  retain their migration data, retry and repeat assertions. No scenarios were added
  or removed.
- `e0eff4ca8` (organization file listing): kept fork hosted migration steps 10–13
  at their recorded IDs and appended the upstream listing index as step 14. Its
  `create index if not exists` is additive and safe for the running server; no
  completed migration was renamed or replayed. The hosted legacy-profile E2E ledger
  now asserts steps 1–14 in order and verifies the pre-step-9 fixture replays the
  whole suffix once while preserving converted links and personal account ownership.
  The commit's organization-file E2E scenario is retained for member visibility and
  owner/admin deletion behavior; focused execution remains pending.
- `ebd5bfb8d` (legacy migration replay): kept the targetless hosted-connection
  scenario's schema-version snapshot and broadened fixture cleanup to remove step 7
  and all later hosted migration records at each rollback boundary. It now verifies
  that step 7 and its suffix actually run, preserve the targeted connection and
  discard legacy targetless rows, then remain stable on restart. The real-server
  scenario has not yet run.
- `a53483c0e` (hosted Files page): added the organization file list to both hosted
  dashboards through one shared page while keeping the fork's Activity page, search
  and filter pending UI, and connection-item title behavior in the same navigation
  contracts. The fork's local file previews and MCP resource reads remain separate
  consumers of the same file store; the organization Files page is an administrative
  list with member-scoped visibility. No E2E scenario changed in this replay.
- `9e894c415` (fork apps framework version): carried the fork's unpublished
  prerelease identity forward from the old beta.92 base to
  `0.0.1-beta.138-fork.1`, matching the reconciled framework source while avoiding
  the upstream npm version. The E2E loopback registry serves the current source at
  that version; historical package tests retain the real npm beta.91 and beta.95
  archives with their existing integrity pins. `bun.lock` records the workspace
  version, and no unrelated dependency resolution changed.
- The target upstream removed `cloud-v1-sign-in.spec.ts`, its `v1SignIn*` plan
  entries, and the v1 membership-gate implementation. Commit `7f0684457` only
  changes that scenario's expected post-sign-in URL, so the obsolete test and
  scenario entries remain deleted instead of restoring coverage for removed
  production behavior. Current v1 handoff and shutdown coverage remains in the
  upstream test plan.
- `950c0495a` (user-content product wiring): kept Cloud's upstream tool-call-log
  job and the fork's file-handle expiry job. The file sweep reports its outcome
  through the current handled-job contract. Reused one R2 read-write adapter for
  builds and user content while retaining provider error annotations, single-use
  stream behavior, and the upstream batched `removeAll` contract. Cloud's executor
  keeps its revision-aware hosted API and request-scoped telemetry drain while
  adding organization file handles, size limits, and retention policy. Self-host
  keeps the current `systemGit` repository backend and API revision while adding
  user content and its expiry loop; the packaged worker binds both `USER_CONTENT`
  and the upstream Rust `COLLECTOR`, with no legacy `MOTEL` binding. Local storage
  keeps user content, Markdown refusals, and `catalogFeedSetting`; the old
  `officialCatalogUrl` import is unused at this callsite and the live dashboard
  reads the configurable setting. No E2E scenario was added or removed.
- `13bc700f6` (app-authoring `ctx.blobs` guide): kept the fork's file-handle API
  and typed failure documentation, but removed the guide's stale claim that tool
  results have a 100,000-byte product cap. The current upstream contract has no
  Executor-imposed result cap; the guide now describes when storing a file as a
  handle is useful. Regenerated the skill digests with `bun run executor:intro`,
  retaining both the fork's published skill files and current upstream entries.
- `c588a79c1` (transfer reservation and commit safety): kept pending-reservation
  renewal, safe cleanup after a commit may have landed, typed `BlobExpired` before
  sweeping, and size-aware streaming. The development self-host filesystem allows
  unknown-size streams; the packaged workerd disk binding still requires a known
  size to avoid buffering a large body in the product Worker. The self-host
  repository backend continues to use the current `systemGit` service.
- `5f1bf9a19` (shared range serving): replaced duplicate ETag and Range handling
  for stored files with the new shared `serveRangedFile` implementation, retaining
  HEAD-without-read behavior and the existing asset conditional requests. Kept the
  fork's `appFile` route and current inline watcher source, and exported upstream's
  `appWatchScript`, `RangedFile`, and `serveRangedFile` host surfaces together.
  No E2E scenario was changed in this commit.
- `17b1450c3` (signed links and uploads): retained hosted `HostedFileTransferApi`
  and upstream `RequestRejection` handling; organization requests use upstream
  `CurrentPolicy`, with `privateByDefault` preserving explicit private download
  cache headers. Self-host keeps `systemGit`, permits unknown-size development
  uploads, and uses the `nodeSha256` adapter. Local keeps `bundledGit`/`systemGit`,
  Markdown refusals, the live `catalogFeedSetting`, `/api/file-links/*` routes, and
  the same digest adapter. App management exports both `./tools-cli` and `./files`;
  the SDK runtime keeps `HostApiCheck` and adds `CurrentActor`. File-transfer
  handlers and sources were merged with the upstream paths, retaining signed-link
  authorization, streaming and size limits, hashing, deduplication, ranges, and
  Cloud's declared-size requirements. No E2E scenario changed in this commit.
- Generated conflict resolution for `17b1450c3`: removed the invalid conflicted
  protocol 13 snapshot entry without inspecting it, then ran
  `bun run apps:protocols --write` to record protocol 13 from its frozen source
  and re-record the live protocol 14 snapshot from current sources. The checker
  reported protocol 13 unchanged and protocol 14 compatible with released bundles;
  `bun run apps:protocols` passed afterward. `bun run executor:intro` regenerated
  the skill digest; no conflict markers remain. No generated protocol JSON was
  manually read or edited.
- `673d5806a` (files CLI): retained `executor files get` and `put`, including
  byte-range resume, final SHA-256 verification, refusal to overwrite an existing
  output unless resuming, and streamed uploads. Adapted the commands to the fork's
  shared named/remembered/local host resolver and request revision header, so they
  use the same host and credentials as app commands. Kept the fork's top-level
  tools CLI and local service lifecycle. Also retained upstream's `executor apps
skills` list/read command and its hosted organization route rewrite, using the
  same host resolver for local and hosted calls. No E2E scenario changed in this
  commit.
- `7bc888676` (file-transfer hardening): retained link redemption tombstone checks
  for user and app subjects, safe stored/downloaded media types, upload-link and
  filename bounds, bounded upload time, and 416 responses for ranges on empty files.
  `executor files get --resume` saves the response ETag beside partial bytes, sends
  `If-Range`, restarts from byte zero when the representation changed, and removes
  the validator after completion. The existing file-transfer E2E boundary now also
  checks that a hostile content type cannot inject a response header, empty suffix
  and open-ended ranges return 416, and a stale resume validator produces the exact
  current file bytes. These assertions cover user-visible HTTP and CLI outcomes the
  existing valid-type/range and same-file resume cases did not establish; they use
  real servers and the real CLI without a production test seam.
- `7eff65a21` (MCP file links and `resources/read`): retained the fork's
  organization-owned FileTransferHost and local user's file owner, with user-bound
  hosted signed links. Kept hosted tool-call recording and selection read-ahead,
  operation telemetry, shared skill decoding, event definition discovery, and the
  fork's all-app `McpEventTarget` authorization. `restrictMcpBackend` allows file
  stat/read only for an all-app grant; scoped OAuth grants receive `FileForbidden`.
  Execution programs can return file handles, but their broker refuses file reads so
  only the authenticated MCP resource request returns bytes. Added event-definition
  dispatch through the execution broker and both product request adapters. No E2E
  scenario changed in this replay; focused verification remains pending.
- `10d140264` (MCP file documentation): documented `resource_link`, the bounded
  `resources/read` response, the signed download and CLI fallback, and scoped-grant
  refusal. Removed the obsolete 100,000-byte tool-result cap from MCP docs and the
  code-mode guide; Executor still imposes no tool-result cap, while runtime transport
  and memory limits remain documented. Kept upstream Quick Add instructions together
  with the fork's `organization.catalog`, `apps.install` and `apps.importCustom`
  guidance. Regenerated `executor-intro.gen.ts` and skill digests with
  `bun run executor:intro`; the intro is within its 48-line limit. No E2E scenario
  changed; focused verification remains pending.

## E2E boundary evidence

- `e2e/tests/organization-mcp-urls.spec.ts`, scenario
  `self-host agent prompts and install instructions name the organization and its own MCP URL`:
  the observable contract is that the custom-service prompt and all full-access
  connection install methods use `/org/<slug>/mcp`, name the organization, and
  keep one `executor-<slug>` server entry. A regression to bare `/mcp` or generic
  `executor` would connect to the wrong organization or overwrite another entry.
- Non-test callers: hosted Apps page -> Add App menu -> shared custom-app form;
  hosted Connect page -> scoped-connection list -> MCP install instructions;
  both use the hosted organization URL and prompt helpers. Existing
  `mcp-connections.spec.ts` independently covers scoped links and their token URL,
  but does not own the prompt, command, URL and custom-service handoff contract.
- The upstream rebase removed the standalone custom-app route. Retarget the
  existing scenario to the current Apps/Add App flow rather than restoring that
  route. The test uses real hosted HTTP and browser behavior, with no test-only
  production seam. Focused verification remains `bun run e2e:prepare` followed
  by the named self-host scenario; neither has run yet.
- `e2e/tests/self-host-sso.spec.ts`, scenario
  `self-host SSO auto-joins only new allowlisted users to the setup organization`:
  the observable contract is that a new approved identity joins the recorded
  primary organization, a returning identity keeps its existing organization,
  and an unapproved domain creates no account. The upstream SSO scenarios cover
  provider security and account linking but not those multi-organization
  membership transitions, so this scenario adds an independent product contract.
  It uses the real self-host HTTP API and disposable HTTPS IdP without a
  production test seam. The separate instance-transfer scenario remains the
  browser boundary for owner visibility and typed-email confirmation.
- `e2e/tests/command-bar.spec.ts`, scenario
  `The command bar opens with Ctrl+K or its trigger, filters, navigates and closes with Escape`:
  the added journey creates another organization, filters the Organizations group,
  switches to it with Enter, and verifies the current page does not reload. Existing
  command-palette assertions did not cover organization switching.
- `e2e/tests/blob-handles.spec.ts` retains the public file-handle lifecycle and
  transfer boundary. The expiry journey checks that an expired but unswept file
  is denied as `BlobExpired`, then becomes `BlobNotFound` after sweeping while a
  live file remains readable. The transfer journey stores an empty file, proves
  concurrent identical uploads converge to one handle/object, and holds an
  upstream response past the reservation interval while the real self-host
  sweeper runs; final bytes and digest must be whole. These assertions cover
  product storage and upload races through the real server, not a test seam.
  Focused verification remains pending rebase completion and static checks.

### JWT bearer and hosted OAuth reconciliation

- `2251b7704` keeps the fork's service-account key parser, RS256 assertion
  exchange, encrypted JWT bearer grant and renewal, service-account UI, and
  protocol 14 support. The later protocol bump restores upstream's frozen
  protocol 13 source unchanged. Protocol 14 carries its native JWT declaration;
  protocol 13 and earlier receive a `secrets` form through their adapter, which
  also preserves upstream's underscored-host filtering. Account matching keeps
  upstream host/help/request normalization on the declared provider.
- Kept upstream client-credentials request telemetry and secret redaction,
  RFC 8707 resource-refusal classification, stored-client grant batching,
  first-party client setup, imported OAuth grant behavior, and revoke routing.
  JWT bearer renews through the same machine-grant completion path and carries
  the token endpoint host in telemetry; deleting a JWT grant has no token
  revocation endpoint and remains a provider-side key rotation action.
- The shared machine-grant completion path now calls
  `resumeWaitingSources` after reconnecting an existing account, preserving the
  behavior in upstream's former client-credentials path.
- Rejected the replay's changed frozen protocol 13 record. Restored that
  generated snapshot from upstream `HEAD`; `bun run apps:protocols --write`
  recorded only protocol 14, and `bun run apps:protocols` verified protocols
  1–13 unchanged. The generated JSON was not inspected or hand-edited.
- The JWT documentation replay keeps upstream provider/account guidance and adds
  service-account grant setup, key/endpoint matching, delegated subject behavior,
  encrypted storage, renewal, and failure outcomes.
- E2E review for `750e00109` and `2675299b1`: retained the self-host JWT bearer
  journeys through the real account/app API and a scoped loopback token server.
  `Service account JWT bearer holds a long-lived token, then renews once for
concurrent reads` covers expiry, reconnect from the encrypted key, one shared
  renewal under concurrent calls, and use of the still-valid token after a
  provider refusal. `Service account JWT bearer backdates its assertion for a
provider clock behind the host's` covers acceptance under 30 seconds of clock
  skew and the public `invalid_grant` failure under 10 minutes of skew. Existing
  sign-in/cache and error scenarios did not prove those concurrency and clock
  contracts. The issuer is an external HTTP fixture, not a production test seam;
  no retries, skips, deadline inflation, or implementation-coupled tests were
  added. E2E scenarios remain unrun pending rebase completion.
- `2675299b1` moves the provider-to-secrets conversion into the adapter for
  protocols 13 and earlier, and composes it with upstream's host filtering for
  every invocation and workflow account. The protocol 13 source remains exactly
  the upstream frozen version. Service-account inputs now enforce the 16 KiB key
  and 320-character email bounds, trim key fields, and backdate assertions 60
  seconds while keeping a 3300-second lifetime. `bun run apps:protocols --write`
  recorded protocol 14; `bun run apps:protocols` verified protocols 1–13 and
  the live adapter compatibility. `bun run executor:intro` regenerated the skill
  digest. `git diff --cached --check` passed; compilation and static checks remain
  pending.

### Self-host's local catalog beside upstream

- `efe335a5c` adds self-host-owned publication storage and scopes, then layers the
  upstream registry into `publications.catalog` and app copies. The public
  `/api/registry/*` routes remain local-only so every exposed source is served by
  this host; the Add app discovery catalog and SDK copy path use the layered
  local/upstream view.
- Kept the fork's `catalogFeedSetting` for `EXECUTOR_CATALOG_URL`, including its
  official-feed default and explicit `off` behavior. It remains the feed passed
  to `catalogLive`; no second raw option was introduced.
- Kept the hosted auth options' explicit `null` SSO discovery input and ran the
  registry migration after the existing self-host instance migration. Organization
  access continues through `BearerAuthentication`, `SessionAuthentication`,
  `CurrentPolicy`, and caller attribution; the configured publishing domain feeds
  API and Git namespaces.
- Retained wire-revision name translation for the layered catalog and copy-name
  resolution, while keeping source reads local on the public registry routes.
  `git diff --check` passed after conflict resolution. Static checks and named
  E2E remain pending rebase completion.

### DuckDB task insights beside Activity logging

- `0e0576019` keeps task/run correlation and the fork's DuckDB read path as a
  separate product feature beside upstream's Activity call log. MCP call-log
  context and `CurrentToolArguments` are both provided when resuming a saved
  invocation; the DuckDB observer records task, MCP-session, run and call-start
  attribution without replacing Activity metadata.
- At step 15, argument recording started off by default. A later replay adds the
  final on-by-default behavior in step 17 while preserving explicit choices.
  Stored values remain masked and byte-bounded, with organization-controlled
  retention and custom mask keys, and owner/admin-only access to task details.
  Stored arguments remain in the host-owned usage store, never the Activity log
  or product analytics. Read or recording-setting failures do not send unmasked
  data to another store.
- Preserved existing DuckDB usage rows while adding nullable task/session/run/
  argument columns and advancing the usage-store version transactionally. The
  hosted settings and audit tables are additive at migration step 15 after the
  fork's existing steps 10–14; no applied migration identity is changed.
- `git diff --cached --check` passed at the time of replay. Final verification is
  recorded below and in `../status.md`.

## Final post-replay decisions

- Task insights retain the final fork defaults: argument and response recording
  are on for organizations that have never saved the setting. Existing explicit
  recording choices remain authoritative. The migration that enables response
  recording for organizations already recording arguments checks the audit trail
  and preserves an explicit response opt-out. Recording controls remain separate;
  credentials are masked, values and responses are bounded, disabling recording
  removes previously stored values, and failed settings reads fail closed. Task
  payloads remain in the host-owned DuckDB usage store, separate from upstream
  Activity metadata and product analytics.
- Hosted migration IDs 1–14 retain their existing identities, including the
  fork's file-handle and tool-call steps and upstream's personal-account and file
  listing steps. Step 15 adds task settings/audit tables; step 16 adds the
  response-recording choice; step 17 changes defaults and performs the narrow,
  audit-aware response backfill. These are append-only, journaled steps. The last
  step updates only eligible rows, is safe to retry before its journal commit, and
  does not rebuild tables, indexes or triggers. Older task-insights code can
  ignore the added `record_responses` column; its defaults keep that code
  compatible while the new server reads and writes both choices. The implementation
  phase did not run the migration upgrade E2E scenario; that remains a validation
  item before release.
- The task settings UI keeps the organization tabs selected by `?tab=`. Files
  previews now include image, text, CSV, TSV, Excel and HTML in addition to PDF,
  Markdown, video and audio; file metadata, links and app filter remain addressable.
- Integration fixes are recorded in `../status.md`; they adapt merged contracts
  and consumers together. The retained E2E scenarios guard externally observable
  HTTP, MCP, CLI and browser behavior. This phase added no unit tests or
  production-only test seams.
- Two old commits replayed empty and were dropped: `4a2cb9cc4` asserted a
  100,000-byte code-mode output cap contradicted by the current runtime contract;
  `a98b98161` expected a supported-protocol message already present upstream.
  The old-base merge commit was not replayed. `git range-diff` identified no
  other missing non-empty fork commit.
