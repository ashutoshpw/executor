# Fork release and update validation

- Owner: implementation subtask
- Checkout: `/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116`
- Branch: `sync/v2-upstream-20261201`
- Base: `de0a719b9` (`Use fork release pages for desktop update notes`)
- Scope: self-host release checks and update instructions, their named E2E coverage, and named validation of the desktop release-note and app-package repairs at the base.
- Status: implementation and scoped validation complete; committed locally on this branch.

## Ownership

This reference belongs to the update-notice implementation subtask. The shared
plan, integration ledger, and status remain owned by the primary task worker.
Only files directly related to fork release identity, self-host update notices,
and the named validation will be included in this subtask's commit.

## Validation record

- `bun run e2e:prepare --skip apps:build` passed. The app package was then built
  directly with `bun run --cwd packages/apps build`; it completed with existing
  esbuild side-effect warnings. No generated protocol JSON was read or edited.
- The workspace test runner uses Bun 1.4.2. Self-host/local server processes
  used Bun 1.4.4 via `EXECUTOR_E2E_RUNTIME_PATH`, matching the version pinned in
  `apps/hosted/self-host/Dockerfile`.
- `localDesktopUpdateNotes` passed (1 passed, 1 filtered):
  `.local/e2e/2026-12-01T17-39-29.800Z-local-778401`.
- The self-host `appPackage` framework-selection scenario passed (1 passed):
  `.local/e2e/2026-12-01T17-39-57.418Z-self-host-5a7c79`.
- All nine self-host update-check scenarios passed: default fork repository,
  configured repository/image, channel selection, daily cache across restarts,
  record failure, plain-HTTP mirror with proxy variables, disabled checks,
  unreachable API, and unanswered API. The first six have individual reports at
  `.local/e2e/2026-12-01T17-44-26.489Z-self-host-0f8665`,
  `.local/e2e/2026-12-01T17-45-04.167Z-self-host-a68b1c`,
  `.local/e2e/2026-12-01T17-45-27.800Z-self-host-b6c992`,
  `.local/e2e/2026-12-01T17-45-59.232Z-self-host-414f70`,
  `.local/e2e/2026-12-01T17-46-54.532Z-self-host-d686aa`, and
  `.local/e2e/2026-12-01T17-47-37.483Z-self-host-51dfd3`. The last three passed
  in `.local/e2e/2026-12-01T17-41-58.410Z-self-host-517da7`; that run filtered
  the other six, which were subsequently run individually.
- Targeted `oxfmt --check` passed for the 12 owned source, test, and deployment
  files.
- The hosted app desktop-install scenario was attempted to exercise
  `desktopHostAbsent`, but failed first in `retainedAppIcons` because the page
  showed only two `favicon.png` images. It did not reach the release API
  intercept. The fork API default and matching `desktop-host.ts` intercept were
  traced in source; this scenario does not provide runtime evidence for that
  intercept.
- `notes/test-accounts.md` is absent in this fork. The E2E scenarios used the
  harness's synthetic actors and isolated local servers; no shared stage or
  production account was used.
- No hosted CI, release, or production validation was performed.

## Dashboard icon and release links

The dashboard now uses a deployed app's retained icon when it has no declared or catalog icon. The previously failing self-host desktop-install scenario passed with its original assertions, including the browser download journey. One invocation supplied the Bun executable instead of its directory in the runtime PATH and failed during setup. The corrected run passed one scenario in `.local/e2e/2026-12-01T18-14-37.415Z-self-host-384755`.

The account guide describes the fork's actual support menu. Changelog generation now uses the repository recorded in the release snapshot. The checked-in historical snapshot identifies its upstream publisher, and future captures record their configured release repository. All 40 generated reference pages passed the generator check. The current self-host guide documents fork update and image settings separately from the historical environment reference.
