# Releasing this fork

## Current state

This checkout is the public `ashutoshpw/executor` repository. Its default branch
is `v2`. The repository has no tracked hosted release workflows, and GitHub had
no releases for it when this configuration audit was performed on 2026-11-16.
This document describes the verified local configuration and the inputs an
operator must confirm before enabling distribution.

The fork has no evidenced npm package or Homebrew tap, and no owned container
registry namespace, publishing domain, Cloudflare account, OAuth clients, email
identity, billing account, analytics projects, signing credentials or legal
operator identity. Do not publish to upstream package names, tap, container
images or domains. Do not add hosted workflow files until their behavior and
required checks have been reviewed for this fork.

## Local builds

These commands build artifacts in the checkout and do not publish them:

```sh
bun run release:cli
bun run release:wrapper
bun run release:desktop
```

The build keeps the public executable name `executor`, versioned archive names,
GitHub release asset layout and desktop feed filenames compatible with the
existing CLI and desktop clients. Download and update defaults point to
`ashutoshpw/executor`. If a fork release or asset is absent, clients report that
absence; they do not download upstream binaries.

For self-hosting, build the Docker image from this source checkout. The Compose
file under `apps/hosted/self-host/compose.yaml` uses `build:` and does not claim
that a fork image is available. See the [self-host guide](apps/hosted/self-host/README.md).

## Fork-owned inputs

The release scripts read these settings. Empty or missing publishing targets
stay disabled, and publication commands refuse to run until every required
target is explicit.

| Setting                             | Current value         | Requirement before use                                                                                                         |
| ----------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `EXECUTOR_RELEASE_REPOSITORY`       | `ashutoshpw/executor` | Defaults to the verified fork; an override must be an owned repository.                                                        |
| `EXECUTOR_RELEASE_BRANCH`           | `v2`                  | Must name the fork's intended release branch.                                                                                  |
| `EXECUTOR_NPM_PACKAGE`              | unset                 | Confirm an owned package name; upstream `executor` and `apps` are refused.                                                     |
| `EXECUTOR_HOMEBREW_TAP`             | unset                 | Confirm an owned `owner/repository` tap. `UsefulSoftwareCo/tap` is refused.                                                    |
| `EXECUTOR_CONTAINER_IMAGE`          | unset                 | Confirm an owned GHCR image, such as `ghcr.io/<owner>/<repository>`. Upstream images are refused.                              |
| `EXECUTOR_PUBLIC_SITE_URL`          | unset                 | Confirm an HTTPS origin and domain ownership before using it in release metadata.                                              |
| `EXECUTOR_TELEMETRY_DATASET_PREFIX` | unset                 | Confirm a fork-owned Axiom namespace before enabling hosted telemetry; the upstream `executor-next` prefix is refused.         |
| `EXECUTOR_DEPLOY_EVENTS_DATASET`    | unset                 | Confirm a fork-owned Axiom dataset before enabling deploy-event writes; the upstream `executor-next` namespace is refused.     |
| `EXECUTOR_DESKTOP_APP_ID`           | unset                 | Choose a fork-owned reverse-DNS bundle identifier; signed desktop builds refuse the upstream `com.usefulsoftware.executor.v2`. |
| `EXECUTOR_MAC_SIGNING_TEAM_ID`      | unset                 | Confirm the Apple Team ID; signed CLI and desktop builds compare it with the Developer ID certificate's subject.               |
| `EXECUTOR_MAC_NOTARIZATION_TEAM_ID` | unset                 | Confirm it belongs to the same Apple Team as signing; notarization refuses a missing or different ID.                          |

Before setting repository or registry credentials, verify package ownership,
repository permissions, asset visibility, signing/notarization identity and the
exact publication flow. The Alchemy release credential stack is disabled by
default; it requires `EXECUTOR_ENABLE_RELEASE_CREDENTIALS=true` plus the owned
npm package, tap, GHCR image, desktop bundle ID and matching Apple Team IDs
above. It never targets the upstream release repository.

The signed CLI keeps the macOS Keychain service
`com.usefulsoftware.executor.v2` and code-signing identifier
`com.usefulsoftware.executor.v2.cli` for credential compatibility. These are
local credential identifiers, not evidence that the fork owns the upstream
Apple signing identity. Do not change them without a credential migration plan.
Desktop signing requires `EXECUTOR_DESKTOP_APP_ID`; its unsigned development
build may still use the legacy bundle ID for compatibility. Signed CLI and
desktop builds require `EXECUTOR_MAC_SIGNING_TEAM_ID`, and notarization also
requires the same value in `EXECUTOR_MAC_NOTARIZATION_TEAM_ID`. The certificate's
Apple Team ID is checked before any signing keychain is created. The App Store
Connect key remains an operator-supplied credential whose team must be confirmed
before the release credential stack is enabled.

The GitHub ruleset stack is also disabled by default. Enable it only after the
fork has workflows reporting the required `checks / check` and `checks / e2e`
contexts on `v2`. It creates no deploy key or bypass actor. GitHub Issues are
disabled on the repository; the release issue helpers make no API calls unless
`EXECUTOR_ENABLE_GITHUB_ISSUES=true` is explicitly set after Issues are enabled.

## Apps framework

Keep the fork framework version at `0.0.1-beta.138-fork.1` until a deliberate
compatible version decision is made. The self-host host serves its checkout's
built framework from `packages/apps/dist`; this lets fork apps use their matching
host version without publishing the upstream `apps` package. The release helper
refuses `--publish` and `--await` for that package.

## Hosted deployment

Production Cloudflare, DNS, OAuth, email, billing, Axiom, PostHog and Sentry identities
remain upstream-owned or unverified. Remote Alchemy state is disabled unless
`EXECUTOR_FORK_DEPLOYMENT_SCOPE=ashutoshpw/executor` is explicitly supplied after
all fork-owned account, state, domain, Axiom dataset prefix and provider settings are configured. The
deploy-events stack also requires an operator-selected
`EXECUTOR_DEPLOY_EVENTS_DATASET`; its recorder and backfill refuse writes until
the deployment scope matches the repository and the Axiom destination is confirmed.
The GitHub CI stack also requires an operator-owned OAuth callback origin. Do
not use `executor.sh`, `executor.community`, `executor.engineering`,
`executor.website` or `executor.app` as fork-owned domains.
Attached E2E and benchmark trace reads require `E2E_AXIOM_DATASET` to name the
same explicitly configured fork-owned dataset; the tools have no upstream dataset default.

Public marketing/legal text needs a confirmed operator identity and owned
publication domain before a hosted fork deployment. This repository does not
supply a substitute legal entity, support email or customer contact.
