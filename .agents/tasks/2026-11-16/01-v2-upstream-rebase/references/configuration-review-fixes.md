# Configuration review repairs

Root accepted the independent configuration review. The reviewer made no edits.
The configuration worker left its work uncommitted over 97f5d2cc6. Root owns the
small review repairs below; the product remediation worker owns separate
migration/privacy files and the main product build/test phase.

## Source repairs

- Bind the marketing `gh` prop before rendering its links; the previous Cloud
  log establishes this was a real build failure introduced by configuration work.
- Replace the unavailable Cloud card with app-authoring guidance and omit the
  sign-in CTA unless an app origin is configured. Remove the unverified funding
  claim while retaining upstream source and license attribution.
- Encode scoped npm names as one registry path segment consistently across
  channel reads, archive checks, publication checks and published-release reads.
- Write the configured release repository and homepage into the built wrapper
  metadata so the launcher respects the release repository override.
- Restrict EXECUTOR_WORKSPACE_BASE to task mode; default mode always checks
  origin's actual default branch.

## Existing E2E coverage extended

Authoring gate: these assertions protect externally configured repository,
package-path and workspace-base behavior. Credible regressions are the exact
reviewed failures above. Existing cases used an unscoped package, only the
default repository and no leaked task-base override, so they did not cover these
inputs. All changes exercise real CLI/process/HTTP boundaries; no production
test seam or implementation import was added.

- Workspace checker: the primary checkout must pass with a nonexistent
  task-only base in the environment; task checks retain their own base behavior.
- Publish guards: use @fixture/executor with a literal encoded path at the
  local registry boundary, retaining existing status/integrity assertions.
- npm-channel: supply the required explicit scoped package to the real command;
  the old fixture omitted the new mandatory configuration.
- Launcher: the existing scenario can validate an externally supplied expected
  release repository, allowing the actual wrapper builder to be checked with
  a repository override as well as the default.

## Local verification so far

- Scoped formatting and `git diff --check` passed for root's changed files.
- Workspace checker named scenario: 1 passed.
- Publish guard named npm-tag and archive-integrity cases: 2 passed, 36 filtered.
- npm-channel named already-published case: 1 passed, 10 filtered.
- Negative controls restored each reviewed bug separately. The workspace case
  failed because `origin/task-only-base` was used in default mode; the scoped
  package case failed because the guard treated an unreadable path as naming no
  release. Fixed files were restored in `finally`, then both cases passed again
  (workspace 1 passed; publish guards 2 passed, 36 filtered).
- Private local wrapper archives were built for default ashutoshpw/executor and
  override SyntheticOrg/executor-release-fixture from the same existing Linux
  runtime. No npm package or GitHub asset was published. The default archive's
  named launcher scenario passed, including download/hash/entry/exit/signal
  behavior (1 passed, 1 filtered). The override archive passed the same named
  launcher scenario against SyntheticOrg/executor-release-fixture (1 passed,
  1 filtered), proving the wrapper builder carries the configured repository
  into the launcher at its download boundary.
- These dedicated configuration cases use isolated temporary processes and
  fixtures; they do not rebuild shared product or Cloud assets.
- `bun run marketing:build` passed after the prop/card/sign-in fixes, building
  all 18 static pages. No browser preview or external publication was used.
- The named local CLI-upgrade scenario passed (1 scenario, 60.9 seconds), report
  `.local/e2e/2026-11-16T23-11-03.729Z-local-0ed5d9`. Registry evidence records
  HTTP 200 for `/repos/ashutoshpw/executor/releases?per_page=100` and
  `/%40fixture%2Fexecutor/2.999.0`; configured scoped metadata and fork release
  lookup both reached the fixture. Earlier wrapped failures remain historical
  evidence; no claim is made that their precise cause was established.
- Final combined static checks and independent recheck remain pending.

## CLI upgrade failure reassessment

Three earlier attempts ended with a wrapped registry-unavailable message and
no request/response evidence. The review could not establish their cause. Root
added synthetic registry request URL/status evidence to the existing scenario
and its assertion message. Do not blindly rerun the same failing approach.
The diagnostic run after shared product build ownership was released passed
with the current wildcard fixture. Its observed URLs/statuses close the current
validation gap without a further production-code change or additional retries.
