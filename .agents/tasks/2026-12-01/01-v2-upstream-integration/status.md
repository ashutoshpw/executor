# Status

- **State:** done
- **Updated:** 2026-12-01
- **Owner:** Codex implementation sub-agent
- **Checkout:** `/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116`
- **Branch:** `sync/v2-upstream-20261201`
- **Base:** `2050cfbfa2fef21c5ba5fdd55d0a7588cb1a78c2` (`origin/v2`)
- **Export merge commit:** `50bdbd7200bfab1814487264f00559aef1429aa0`
- **Acceptance implementation commit:** `51e610ed1153d736f207de13d9a692dea0567e52` (parent `de0a719b9d717f26353c9502f17ed7000b7e8d3d`)

## Notes

- The second ordinary merge is committed as a two-parent merge of `47bf7d4c7` and `a124f45c1`. The SDK worker bridge was reconciled to preserve upstream grouping/cache lifetimes and fork blob handles.
- `bun run e2e:prepare` passed. The reviewed-fork, partial-origin, complete-origin, and app-link migration scenarios passed; blob transfer, MCP file resources, task argument/response masking, media storage, organization access, and task/run approval-resume scenarios also passed. Evidence and the one corrected client-mode fixture are in `references/integration-ledger.md`.
- The original task branch `rebase/v2-upstream-20261116`, primary checkout, backup refs, and stash are retained. The task worktree is now on the new integration branch.
- The ordinary merge of upstream `ffc88b5` is committed as `47bf7d4c7`. It has the pinned base and upstream snapshot as its two parents. It had 118 path conflicts; decisions are in `references/integration-ledger.md`.
- Protocol 15 is frozen and the live protocol is now 16. `bun run apps:protocols --write` and the read-only generator check pass.
- The upstream-only intermediate failed `bun run check` after 23/32 checks passed; this is recorded as incomplete integration evidence, not final candidate validation. Lockfile verification passed after `bun install`.
- Required `notes/coding-style.md`, `notes/project-orientation.md`, and `notes/deferred.md` are absent from this pinned tree; see `plan.md` for substitute guidance sources.
- The self-host publishing failure was traced to looking up upstream package source through the host-only registry snapshot. Package copies now stage through the shared copy path and deploy from the saved workspace. The named publishing scenario passed once after the fix; see `references/integration-ledger.md` for the failure history and run evidence.
- Final `bun run format`, `bun run check` (31/31), `bun run lockfile:check`, `bun run apps:protocols`, and `bun run workspace:check --task` passed. Only the unrelated configured-domain publishing scenario was skipped by the focused E2E filter. The candidate descends from the pinned base, upstream snapshot, and reviewed fork candidate; it is clean locally. No push is authorized.
- A newer upstream export, `3cecd7141d0a84a485ef2ea5db8eebeabc8c4a53` (parent `ffc88b54af898598a4ff65dcaf6866923495f140`), was merged normally on this same branch; no additional worktree was created. The only content conflict in `packages/app-management/src/cli.ts` was reconciled. Its 200 changed files add app-host limits, app-domain controls, builder fairness, account connect links, and remote-tool revision checks. Config review against the export's merge base found no changes to fork release destinations, installers, runtime provenance, or deploy guards.
- `bun install` after the exported package manifest changes completed without lockfile changes. `bun run e2e:prepare` passed and rebuilt the current app-host test artifacts.
- Focused validation for the new export passed: five app-host/domain scenarios, two remote MCP member-tool scenarios, one local reserved-connect deployment scenario, and one local sandboxed page-build timeout scenario. The two retained local reports and their exact counts are in the integration ledger.
- Final `bun run format`, `bun run check` (31/31), `bun run lockfile:check`, and `bun run apps:protocols` passed. `bun run workspace:check --task` passed after commit and confirmed 191 ahead, 0 behind `origin/v2`. The candidate has two-parent ancestry through the new export and remains local and clean.
- At the time of the first validation, the local description check was blocked by the duplicate `self-host-sso-auto-join.spec.ts` plan/config mismatch, and branch-wide PR-squash release-note validation was blocked by `<` in an earlier commit. The merge commit's own trailer passed its scoped check and was accepted for Cloud, CLI/desktop, and self-host. The duplicate was later verified and removed; the direct-sync check now models preserved commit messages. Details are in `references/integration-ledger.md`.
- No hosted CI, production, secret validation, push, PR, release, or deployment occurred.
- Root confirmed that `e2e/tests/self-host-sso-auto-join.spec.ts` duplicates `selfHostSsoAutoJoin` in `self-host-sso.spec.ts` after normalizing the session type. Its staged deletion removes duplicate execution, not SSO auto-join coverage; the plan entry remains mapped to the retained scenario.
- The acceptance follow-up was handed off at `7b3aa0994229982b9d2eed2a60169dd1724f7054` and resumed on the same branch at `de0a719b9`. Seventeen other shared-worktree paths and one untracked task reference remain untouched. See the latest ledger section for scope and checks.

## Direct-sync acceptance follow-up

- **State:** implementation committed in `51e610ed1`; acceptance record committed in `de0a24182`
- Added `pr:check --direct-sync` for a no-workflow fork sync. It verifies fetched `origin/v2` ancestry and checks each preserved first-parent release-note commit. The normal PR squash path and hosted deployed-stage checks remain in place.
- The no-workflow selector reports deployed-only scenarios as unverified. The release-note regression covers an ordinary merge, first-parent file reach, and rejection of an unrelated base. `localAppsCliRelease` checks that help text describes today's and new framework formats; its runtime check reads only the current framework version (`2.0.0-next.4`), so both formats are not runtime-tested.
- `bun run e2e:prepare`, named release-note and no-workflow selection scenarios, retained SSO auto-join, and the local CLI scenario passed after fixing two stale test expectations/fixtures. `bun run lockfile:check` passed.
- `bun run e2e:check` passed. After commit `51e610ed1`, the direct-sync release-note and description gates each passed again on the committed head.
- Full `pr:check --direct-sync --description /tmp/executor-v2-local-description.md` passed description, apps-version and release-note gates. Static remains red in the shared dirty tree: 29/31 checks passed; two outside paths fail formatting, and the self-host typecheck reports errors. `apps 2 pins` passed after staging the duplicate deletion. The Cloud release pin warning remains visible.
- A broad format check was not rerun over newly appeared shared edits. No push, PR, release, deployment, hosted CI or production validation occurred.
- `bun run workspace:check --task` reported 194 ahead and 0 behind `origin/v2`, then exited 1 because the task ledger and shared worktree edits were uncommitted at the time. The implementation commit is cleanly recorded.

## Independent review follow-up (2026-12-01)

- Corrected the stale pending-commit label and narrowed the CLI coverage claim above. The implementation and acceptance-record commits are already present on this branch.
- The P1 fixture-test conflict remains under root review. `packages/apps-next/test-apps/README.md` identifies the 96 `*.test.ts` files as repository-only, and `packages/apps-next/vitest.config.ts` plus `apps-next:test` execute them. The package's public `apps/testing` helper is documented in `packages/apps-next/src/testing.ts` as a local author test runtime that runs app code without Executor.
- Product E2E already covers the user-facing connect path in `e2e/tests/local-apps-host-3.spec.ts` (`localAppsHostMemberConnectAnswer`) and OpenAPI listing/calls in `e2e/tests/cloud-apps-openapi.spec.ts` and `e2e/tests/live-openapi-import.spec.ts`. These do not assert every `apps/testing` helper contract or the fixture's exact multi-account, custom `connect` collision, and composed-client cases.
- The same package Vitest config runs 15 more tests in `example/`, `template/`, and `skills/app-authoring/samples/`. No files in the SDK, examples, templates, skills, fixture apps, or runnable tests were changed in this follow-up. Resolution requires a root choice between a narrowly documented policy exception, retiring the in-process suites and moving distinct product behavior to public-boundary E2E, or redesigning the public testing helper for a supported process/server boundary.

## Apps-next in-process test retirement follow-up (2026-12-01)

- **State:** implementation committed as `2d41d24013e2f6d0e34b6ccb4a560925ff556e2f` on `sync/v2-upstream-20261201`.
- Root selected option 2: keep the E2E-only policy, retire the repository's in-process apps-next fixture suites, preserve the public `apps/testing` export and author assets, and prove distinct product behavior through local Executor E2E. This resolves the choice recorded in the independent review above.
- Removed 96 fixture `*.test.ts` files and the nested fixture-only test/support files; renamed the 15 author-facing sample sources to `.example.ts`, preserving the template's generated `index.test.ts`. Removed the package runner and checker exemptions. Added public-boundary E2E for the multiple-account `connect` collision and composed member-account OpenAPI client. The full file inventory and remaining proof limits are in `references/apps-next-test-retirement-ledger.md`.
- `bun run e2e:prepare`, `bun run format`, `bun run check` (32/32), `bun run lockfile:check`, package `fresh-check`, skill-sample, framework-reference, OpenAPI-copy, and no-unit-test checks passed. `bun install` made no lockfile changes.
- `localAppsHostCustomConnectCollision` passed 1/66 cases with evidence in `.local/e2e/2026-12-01T18-08-44.821Z-local-b585b9`; `localAppsOpenapiComposedClient` passed 1/4 with evidence in `.local/e2e/2026-12-01T18-18-14.676Z-local-b3fac1`.
- Runtime behavior of every `apps/testing` helper is not covered after retiring its in-process assertions; author exports and samples are typechecked, docs and generated output are checked, and product-level account/OpenAPI behaviors remain covered at the public boundary. No hosted CI, push, PR, release, or deployment occurred.
- The only remaining dirty shared path at handoff is `e2e/support/openapi-tools-app.ts`, owned by the update-source worker and left unstaged. Root owns final combined pre-push checks and independent review.
