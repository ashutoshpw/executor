# Accepted fork configuration audit

Audit reviewed by root on 2026-11-16. Evidence is pinned to fork df6781b33 and
upstream dd65fc971; line positions will move during rebase. This is the input to
the configuration phase after the rebase worker returns. Do not edit active
rebase files from another worker while that worker owns the checkout.

## Adapt to evidenced fork identity

| Surface                              | Files or owner                                                                                              | Accepted direction                                                                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Binary archives and checksums        | scripts/releases/config.ts, npm-launcher.mjs, standalone-install.ts, docs/public/install.sh and install.ps1 | Default release/download repository ashutoshpw/executor; preserve mirror override                                                       |
| Desktop feeds and release asset URLs | release config and desktop-downloads E2E                                                                    | Derive from the fork release repository                                                                                                 |
| CLI repository metadata              | apps/cli/package.json and generated package metadata                                                        | Point owned package source/issues to the fork                                                                                           |
| Self-host source instructions        | self-host README and run documentation                                                                      | Clone ashutoshpw/executor, branch v2                                                                                                    |
| Container release target             | release config, image/compose documentation                                                                 | Fork namespace candidate ghcr.io/ashutoshpw/executor-selfhost; do not claim an image exists before verifying publication                |
| Release/API helper defaults          | alchemy.releases.ts, deploy-events-backfill.ts, install-desktop-runner.sh, bun-runtime/pin.sh               | Target this fork where managing this repository; retain dependency sources                                                              |
| Branch and repository management     | alchemy.github.ts, alchemy.github-ruleset.ts, releases/workflow.ts                                          | Use verified fork visibility and v2; avoid self-export, upstream private-source assumptions or accidental repository visibility changes |
| Workspace lifecycle                  | workspace-check.sh, README, AGENTS.md                                                                       | Support fork default v2 and actual canonical/task-worktree conventions without discarding work                                          |
| Feedback                             | shared dashboard shell/support UI                                                                           | Fork-owned destination when available; do not link to disabled Issues or invent email/Discord; retain upstream attribution              |
| Framework version and serving        | packages/apps, build/publishing guards and hosts                                                            | Retain fork suffix and source-checkout serving; choose version from final reconciled upstream baseline                                  |

## Retain intentionally upstream

- UsefulSoftwareCo/workerd dependency release source and other actual dependencies.
- Official app catalog at catalog.executor.sh and remote official/public registry.
- Copyright, license, collector NOTICE and source attribution.
- Upstream service/integration examples that genuinely describe those services.

## Require evidence or explicit configuration

- No fork npm package or Homebrew tap is evidenced. Do not enable publishing to
  upstream executor npm or usefulsoftwareco/tap on the strength of a GitHub fork.
- Do not guess a Cloud/publishing domain from the GitHub owner. executor.sh and
  executor.community identify upstream services/namespaces, not fork ownership.
- No fork Cloudflare account, zone, Alchemy state, database, email identity,
  OAuth clients, Autumn, PostHog or Sentry projects are evidenced. Avoid implicit
  upstream production targets; keep optional reporting disabled unless configured.
- No signing, notarization, GitHub App, npm or runner credentials are evidenced.
- No tracked .github workflows exist in either compared tree. Private-to-public
  export scripts described by the old README are also absent at the fork tip.
  Do not invent workflow contents or claim hosted CI/release validation.
- Vercel references are integration examples, not a configured deployment target.
- Support email/Discord and legal/operator identities need confirmed ownership
  before publishing fork-hosted marketing/legal pages.

Root asked an optional asynchronous question for existing fork npm/tap/domain
names. Proceed with known repository identity while retaining unresolved inputs.

## Live repository verification

`gh api repos/ashutoshpw/executor` on 2026-11-16 confirms visibility `public`,
default branch `v2`, and `has_issues: false`. The releases API returns an empty
array. Preserve public visibility and do not claim artifacts or a working issue
tracker exist. No repository settings were changed. Choose a working fork
repository link or an explicitly configured support destination in the UI;
enabling GitHub Issues is a separate external setting change.

## Validation and evidence gaps

Use source-level cross-checks plus existing named installer, launcher,
desktop-download and release-archive E2E cases at their real CLI/archive boundary.
Existing download-base overrides do not independently prove the default fallback.
Choose a focused boundary test if needed; do not add implementation string greps.
Relevant product paths also include own publishing, organization MCP, task
insights, files, multi-organization and framework-version scenarios.

Publication of binaries/images/packages and hosted deployment remain outside this
local task. Missing credentials or unpublished artifacts cannot count as passing
runtime, installer or hosted CI evidence.
