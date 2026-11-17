# Fork configuration ledger

**Candidate:** `97f5d2cc6933154364e70525280782ddccee81af`  
**Repository:** `ashutoshpw/executor`, public, default branch `v2`  
**Updated:** 2026-11-16

This ledger applies the accepted read-only findings in
[configuration-audit.md](configuration-audit.md). The user confirmed that the
fork does not yet own an npm package, Homebrew tap, or Cloud/publishing domain.
These channels are confirmed unconfigured, not merely unevidenced. No namespace,
domain, contact, account or credential is inferred from that absence. GitHub
verification found Issues disabled and no published releases.

## Fork-owned release and download identity

| Surface                      | Implemented value or guard                                                                                                                                                                              | Paths                                                                                                                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release repository           | Defaults to `ashutoshpw/executor`; rejects UsefulSoftwareCo release repositories. `EXECUTOR_DOWNLOAD_URL` remains a mirror override.                                                                    | `scripts/releases/config.ts`, `scripts/releases/npm-launcher.mjs`, `apps/local/server/src/implementation/standalone-install.ts`, `apps/local/server/src/implementation/update-notice.ts`, `apps/docs/public/install.sh`, `apps/docs/public/install.ps1` |
| Desktop feed and assets      | GitHub Releases API, checksum file, installer URLs and update feed derive from the configured fork repository. Missing fork assets fail or link to the fork Releases page; no upstream binary fallback. | `scripts/releases/config.ts`, `scripts/releases/desktop-feed.ts`, `scripts/releases/publish-npm.ts`, `apps/docs/components/ReleaseDesktopLink.astro`, `apps/docs/release-commands.ts`                                                                   |
| CLI metadata and names       | Source/homepage point to the fork. The executable remains `executor`; versioned archives, release tags and desktop asset/feed names preserve client compatibility.                                      | `apps/cli/package.json`, `scripts/releases/wrapper.ts`, `scripts/releases/standalone.ts`, `scripts/releases/config.ts`                                                                                                                                  |
| Update checks                | Look up the fork GitHub Releases API. npm/Bun/pnpm/yarn/Homebrew update advice is shown only when the matching fork package or tap is explicitly configured.                                            | `apps/local/server/src/implementation/update-notice.ts`                                                                                                                                                                                                 |
| Source install and self-host | Clone the fork at `v2`; docs show a source build while fork release assets/images are absent.                                                                                                           | `apps/docs/release-commands.ts`, `apps/docs/content/run/self-host.mdx`, `apps/hosted/self-host/README.md`                                                                                                                                               |

Focused E2E coverage checks installer and npm-launcher defaults with overrides
removed, and the desktop-download behavior when its API is available. The
installer and launcher cases passed locally. The Cloud run needed for the
desktop-download and hosted-support cases failed before the test environment
became ready; see the validation evidence below.

## Publishing channels confirmed unconfigured

| Channel                            | Required input                                        | Current behavior                                                                                                                                                                                                                  |
| ---------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm                                | `EXECUTOR_NPM_PACKAGE`                                | Unset. The wrapper remains private and npm publication, update checks and release preflight fail before a registry request. Upstream `executor` and `apps` are rejected.                                                          |
| Homebrew                           | `EXECUTOR_HOMEBREW_TAP`                               | Unset. Formula creation and release preflight require an explicit operator-owned repository; `UsefulSoftwareCo/tap` is rejected.                                                                                                  |
| Container release                  | `EXECUTOR_CONTAINER_IMAGE`                            | Unset. Release image build/publication guards stop before a registry request. Compose defaults to building this checkout. Docs show source build or an explicit image override and do not present a fork pull image as published. |
| Release metadata domain            | `EXECUTOR_PUBLIC_SITE_URL`                            | Unset. No guessed domain is used.                                                                                                                                                                                                 |
| Hosted marketing/legal publication | Operator-owned site domain and legal/support identity | Unconfigured. Pages do not claim a hosted fork domain, legal entity, support email or issue tracker.                                                                                                                              |

The optional GitHub release namespace remains
`ashutoshpw/executor`; this does not imply npm, Homebrew, GHCR or domain
ownership. Signing/notarization identifiers and credentials also remain
unconfigured. Signed builds require explicit fork-owned identifiers. Legacy
macOS credential identifiers remain only for local credential compatibility.

## Hosted configuration and repository automation

Remote Cloud operations require
`EXECUTOR_FORK_DEPLOYMENT_SCOPE=ashutoshpw/executor` after an operator has
configured and verified fork-owned accounts, state, domains and provider
identities. This acknowledgement alone does not establish ownership. Production
v2 hosting is additionally blocked until its topology is fork-owned; DNS and
agent-mail stacks fail closed. Optional PostHog and Sentry reporting default
off. Local Cloud development and self-host do not require these optional
settings.

The following identities have no confirmed fork ownership and remain
unconfigured: Cloudflare account/zone, production origin and OAuth callback,
email domain, billing account, Axiom organization/datasets, PostHog and Sentry
projects, and 1Password values. Fork-specific 1Password file aliases replace
the upstream aliases, but no credentials were read or added.

| Surface                           | Implemented behavior                                                                                                                                                                                                | Paths                                                                                                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub repository                 | The guarded configuration targets only public `ashutoshpw/executor`, default branch `v2`, Issues disabled.                                                                                                          | `apps/hosted/cloud/alchemy.github.ts`                                                                                                                                       |
| Branch rules                      | Disabled unless explicitly enabled after workflows exist; targets `v2`, creates no push key or bypass actor.                                                                                                        | `apps/hosted/cloud/alchemy.github-ruleset.ts`                                                                                                                               |
| Release credentials               | Stack is disabled by default and requires explicit repository, package, tap, image and signing configuration before writing GitHub secrets/variables.                                                               | `apps/hosted/cloud/alchemy.releases.ts`                                                                                                                                     |
| Deploy events                     | Backfill defaults to fork repository and `v2`; writes require an explicit scope matching the repository and an explicitly configured fork-owned Axiom dataset.                                                      | `apps/hosted/cloud/scripts/deploy-events-backfill.ts`, `apps/hosted/cloud/scripts/deploy-events-scope.ts`, `apps/hosted/cloud/src/infrastructure/deploy-events.ts`          |
| Runtime telemetry                 | Hosted exports require `EXECUTOR_TELEMETRY_DATASET_PREFIX`; the inherited `executor-next` prefix is refused. Test-stage cleanup selects only resources under that prefix.                                           | `apps/hosted/cloud/src/infrastructure/fork-config.ts`, `apps/hosted/cloud/src/infrastructure/telemetry.ts`, `apps/hosted/cloud/src/implementation/test-stage-unreadable.ts` |
| Attached E2E and benchmark traces | Require explicit `E2E_AXIOM_DATASET`; no upstream dataset is queried by default. Historical shape data remains labeled as historical input.                                                                         | `e2e/sdk/deployment.ts`, `e2e/benchmarks/run-perf.ts`, `e2e/benchmarks/perf/flamechart.ts`, `e2e/benchmarks/perf/sql-stats.ts`                                              |
| Workspace ownership               | Reads origin's default branch and registered worktree identity. Keeps dirty/divergence guards and never resets, stashes or switches a checkout. New worktrees use `~/.worktrees/ashutoshpw/executor/<branch-name>`. | `scripts/workspace-check.sh`, `README.md`, `AGENTS.md`, `CONTEXT.md`, `DEVELOPMENT.md`                                                                                      |
| Support                           | Links to the working source repository. No dead Issues route, upstream support email or Discord is presented as fork support.                                                                                       | `packages/ui/src/implementation/dashboard/shell.tsx`, `packages/ui/src/implementation/dashboard/support-dialog.tsx`                                                         |

No `.github` workflow files were created; neither compared tree contains
tracked workflows. The release and GitHub automation source is guarded, but
there is no hosted workflow or release evidence for this fork.

## Scoped upstream-reference sweep

The following remaining values are intentional or compatibility-sensitive, not
fork release defaults:

| Remaining reference                                                                                                                                                                                                                                                                   | Classification                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UsefulSoftwareCo/workerd` in `apps/hosted/self-host/workerd.json` and `apps/hosted/self-host/scripts/package-runtime.ts`                                                                                                                                                             | Retained dependency source. The runtime binary was not redirected.                                                                                                                                                                                            |
| `UsefulSoftwareCo/motel` in collector/viewer README files and `packages/telemetry/collector/NOTICE`                                                                                                                                                                                   | Retained source and license attribution.                                                                                                                                                                                                                      |
| `catalog.executor.sh` and `api.executor.sh` in `apps/hosted/cloud/src/infrastructure/app-catalog.ts` and self-host configuration comments                                                                                                                                             | Intentional official upstream catalog and public registry.                                                                                                                                                                                                    |
| `@team.executor.community` in `apps/docs/content/author-an-app.mdx`                                                                                                                                                                                                                   | Upstream catalog publisher example; the page says this fork does not claim that namespace.                                                                                                                                                                    |
| `executor.sh`, `executor.community`, `executor.engineering`, `executor.website`, `executor.app` in `apps/hosted/cloud/src/infrastructure/fork-config.ts` and release checks                                                                                                           | Explicitly rejected as fork-owned production domains.                                                                                                                                                                                                         |
| `https://executor.sh` in `apps/hosted/cloud/src/contracts/edge-contract.json`, its generator, `edge-paths.ts`, `stage.ts` and `deploy-settings.ts`                                                                                                                                    | Upstream v1-edge compatibility origin and examples. The fork does not own this production topology; the non-dev v2 hosting stage is blocked until an operator configures a fork-owned topology.                                                               |
| `https://posthog.demo-org.executor.website` in `apps/marketing/src/components/app-visuals.tsx` and upstream author quotes in marketing blog posts                                                                                                                                     | Existing upstream demo visual and attribution; not the fork's hosted product URL, support destination or domain claim.                                                                                                                                        |
| Upstream issue and run citations in `patches/effect-mcp-result-content.md`, `patches/better-auth-userinfo-claims.md`, `e2e/README.md` and `e2e/ci-selection.ts`                                                                                                                       | Historical source/CI evidence, not feedback destinations or workflow configuration.                                                                                                                                                                           |
| `UsefulSoftwareCo/executor` in `README.md`                                                                                                                                                                                                                                            | Executor 1 is explicitly described as remaining on upstream `main`; this is not the fork's default branch.                                                                                                                                                    |
| `executor-next` root workspace name in `package.json`/`bun.lock`, local Compose project name in `apps/hosted/self-host/compose.yaml`, and Alchemy IDs such as `executor-next-hosted`, `executor-next-ci`, `executor-next-billing`, `executor-next-posthog` and `executor-next-sentry` | Private, stateful or provider-local compatibility identifiers. Remote Cloud stacks require explicit fork scope; billing also requires its separate scope. Production v2 hosting, DNS and agent-mail remain blocked. Changing IDs could orphan existing state. |
| `executor-next-hosted-api-v2-qs32brgjwvt7ytx4` in `apps/hosted/cloud/src/infrastructure/stage.ts`, and `executor-next-${stage}` in `billing-catalog.ts`                                                                                                                               | Existing upstream Worker and billing resource identities. Production hosting is refused and billing writes require explicit fork account scope; these are not published fork endpoints.                                                                       |
| `executor-next-*` values in `e2e/support/emulators.ts`, `e2e/support/billing.ts`, `e2e/support/runtime-crashes.ts`, `e2e/support/cloud-environment.ts` and test-stage fixtures                                                                                                        | Local emulator identifiers, historical Cloud test resources and test fixtures; not production targets. Cleanup remains restricted by test-stage ownership tags and explicit dataset prefixes.                                                                 |
| `executor-next-v2-traces` in `e2e/benchmarks/perf/shape.ts`                                                                                                                                                                                                                           | Historical data provenance for the checked-in aggregate performance shape only. Live query tools require an explicit dataset.                                                                                                                                 |
| `defaultBranchName: "main"` in `apps/hosted/cloud/alchemy.test-infrastructure.ts`                                                                                                                                                                                                     | Neon database project's initial branch, not a GitHub repository branch. GitHub repository automation uses `v2`.                                                                                                                                               |
| `com.usefulsoftware.executor.v2` and `com.usefulsoftware.executor.v2.cli`                                                                                                                                                                                                             | Legacy local signing/keychain compatibility identifiers. Signed fork release paths require explicit signing identity configuration.                                                                                                                           |
| `UsefulSoftwareCo/executor` / `UsefulSoftwareCo/executor-next` and `UsefulSoftwareCo/tap` in installers, release config, upgrade checks and publish guards                                                                                                                            | Explicit rejection cases that prevent upstream binary, npm or Homebrew use; they are not defaults.                                                                                                                                                            |
| `https://catalog.executor.sh/index.json`, `https://api.executor.sh`, and `@team.executor.community` in self-host docs and catalog contracts                                                                                                                                           | Intentional official app catalog, read-only upstream registry and upstream publisher example. Self-host publication remains separate and requires an operator-owned domain.                                                                                   |
| `https://executor.sh/docs/` in the self-host onboarding fixture and `https://executor.sh/missing.md` in app-template fixtures                                                                                                                                                         | Product/integration example and a Markdown-link test fixture, not fork support or deployment configuration.                                                                                                                                                   |

The workflow-cache E2E parser no longer treats
`usefulsoftwareco/executor-next` as this repository; self-checkouts use
`${{ github.repository }}`. Historical test fixtures that model existing
Cloudflare stack tags remain fixtures, not a deployment target.

## Validation evidence

- The prior implementation pass ran `bun run check` twice, `bun run format`,
  `bun run hosted:cloud:web:build`, and `bun run e2e:prepare` successfully. A
  final format/check pass is recorded in `status.md` after the last documentation
  and E2E-fixture edits.
- A sanitized local `bun run release:cli` build succeeded for Linux x64 and
  produced `.local/releases/2.0.0-beta.54-linux-x64/executor-2.0.0-beta.54-linux-x64.tgz`.
  The first invocation used the same `/dev/null` path for npm user and global
  configuration and failed with a duplicate-config error; the successful retry
  used separate empty config files. The build reports GLIBC 2.34 and was local
  only.
- `bun run release:wrapper` succeeded locally. The resulting package is named
  `executor`, version `2.0.0-beta.54`, and marked `private: true`; it contains
  only the locally built Linux x64 runtime. It was not published.
- Passed named scenarios: release workflow requires owned npm/image/Homebrew
  destinations (1 passed, 37 filtered); workspace checker uses origin's `v2`
  default (1 passed); deploy-event recorder/backfill refuse missing or mismatched
  scope before reading GitHub (1 passed); the local installer verifies its
  release archive (1 passed); the npm launcher verifies its runtime once,
  through all entry points and the default fork repository (1 passed, 1 filtered);
  and the local support dialog links to the fork source (1 passed; report at
  `.local/e2e/2026-11-16T20-48-54.359Z-local-fcaa2e`).
- The named CLI-upgrade scenario did not pass after three attempts. The initial
  failure exposed a scoped-package registry route mismatch in the E2E fixture.
  The fixture was updated to serve the encoded package path and use npm's scoped
  global-install layout, but the third run still failed while reading package
  release metadata. The configured GitHub release repository assertion was not
  reached. Reports for attempts one through three are at
  `.local/e2e/2026-11-16T20-50-02.469Z-local-f6bb47`,
  `.local/e2e/2026-11-16T20-52-22.068Z-local-855b0d`, and
  `.local/e2e/2026-11-16T20-55-25.933Z-local-964c19`. No more attempts were
  made; this CLI update path remains unverified.
- `bun run e2e:cloud --test-name='^(?:Homepage desktop downloads|Cloud support dialog)'`
  failed before readiness. Its local site build reported
  `ReferenceError: gh is not defined` while rendering `/` in
  `apps/marketing/src/components/variants/doc-body.astro`; local development
  migrations also reported the development database unavailable. Neither Cloud
  browser scenario started. The run report is at
  `.local/e2e/2026-11-16T20-44-32.183Z-cloud-972cd0`. This product path was left
  unchanged.
- Do not interpret a local build or a mocked API scenario as proof of published
  assets, hosted CI, or live deployment. No external publication, push, PR,
  release, deployment, production data, or secrets were used.
