# Runtime origin validation

- **Date:** 2026-11-17
- **Checkout:** `/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116`
- **Branch / HEAD:** `rebase/v2-upstream-20261116` / `5ff35b623a22179bb9608b770d0a5f565bdf2a6e`

## Results

The three requested named scenarios were run sequentially against the supplied local release artifacts. The launcher and installer used direct Vitest runs. The upgrade scenario used the local E2E runner and a compiled native entry so its standalone install and rollback branch ran.

1. `the npm launcher downloads and checks its runtime once, starts it through every entry point, passes on its exit code and signals, and refuses a download that does not match`
   - Command: `EXECUTOR_E2E_RUNTIME_ARCHIVE=/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116/.local/releases/2.0.0-beta.54-linux-x64/executor-2.0.0-beta.54-linux-x64.tgz EXECUTOR_E2E_LAUNCHER_ARCHIVE=/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116/.local/releases/2.0.0-beta.54/wrapper/executor-2.0.0-beta.54.tgz bunx vitest run --config e2e/npm-launcher.config.ts --testNamePattern 'the npm launcher downloads and checks its runtime once'`
   - Result: 1 passed, 1 skipped (2 discovered), 21.51 seconds. Start time: 00:10:43 UTC.
   - Assertions observed the downloaded provenance record's repository, digest, and target; separate repository and digest mutations were refused without launching the runtime or downloading it again. The test does not mutate the target field to verify that rejection path.
   - Direct Vitest printed its counts but did not write a retained `.local/e2e` report.

2. `the install scripts install the checked release archive for this machine, keep the previous version and refuse an archive that does not match SHA256SUMS`
   - Command: `EXECUTOR_E2E_RUNTIME_ARCHIVE=/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116/.local/releases/2.0.0-beta.54-linux-x64/executor-2.0.0-beta.54-linux-x64.tgz bunx vitest run --config e2e/installer.config.ts --testNamePattern 'the install scripts install the checked release archive'`
   - Result: 1 passed, 12.19 seconds. Start time: 00:11:15 UTC.
   - The installed version's provenance matched the configured repository, archive SHA-256, and platform target. A bad `SHA256SUMS` digest left the version uninstalled and the current link unchanged.
   - Direct Vitest printed its counts but did not write a retained `.local/e2e` report.

3. `executor upgrade installs the newest release with the detected or chosen package manager, refuses an old Node, prints commands for one-shot and unknown installs, verifies the new command, and stops a running background server for the install and starts it again on the new version, or the old one when the install fails`
   - First command: `EXECUTOR_E2E_LOCAL_ENTRY=/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116/.local/releases/2.0.0-beta.54-linux-x64/package/executor bun run e2e:local --test-name 'executor upgrade installs the newest release'`. That file was absent from the build tree, so the scenario failed before its assertions with `NotFound: ChildProcess.spawn (.../package/executor serve)`. Its retained setup-failure report is `.local/e2e/2026-11-17T00-12-43.833Z-local-6dd978/local/report/diagnostics/results.json`.
   - The actual extracted native executable was `.local/releases/2.0.0-beta.54-linux-x64/standalone/executor`. Its SHA-256 matched `package/executor` inside the supplied runtime archive, and direct `--version` reported `executor v2.0.0-beta.54`.
   - Corrected command: `EXECUTOR_E2E_LOCAL_ENTRY=/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116/.local/releases/2.0.0-beta.54-linux-x64/standalone/executor bun run e2e:local --test-name 'executor upgrade installs the newest release'`
   - Result: 1 passed, 89.06 seconds total (87.63 seconds in the scenario). The runner's E2E boundary check also passed. It exercised the standalone archive install, checksum rejection, foreign-repository provenance rejection before service pause, and successful rollback/restart on the prior version.
   - Retained run: `.local/e2e/2026-11-17T00-14-58.925Z-local-ce4f89`. The result is in `local/report/diagnostics/results.json`; successful rollback and checksum outputs are in `local/report/evidence/1a848478ac15cb93/standalone-rollback.json` and `standalone-checksum.json`.
   - The foreign-provenance refusal is asserted in the scenario, including unchanged `current` and no service-stop output, but its command result is not saved as a separate JSON evidence item. The attempted and successful rollback commands both pass `--yes`, so this run proves rejection before service pause but does not exercise interactive confirmation ordering.

## Artifact identity

| Artifact          | Path used                                                                      | SHA-256                                                            |
| ----------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Runtime archive   | `.local/releases/2.0.0-beta.54-linux-x64/executor-2.0.0-beta.54-linux-x64.tgz` | `8640fbb32514306bfcf521cf267dabdef1fe87586eabd09ad1d8579a20829b2f` |
| Wrapper archive   | `.local/releases/2.0.0-beta.54/wrapper/executor-2.0.0-beta.54.tgz`             | `d2c75783932f53729c8afdf100850d5f37056dc1174a4ac06f7310662a76ffa2` |
| Native executable | `.local/releases/2.0.0-beta.54-linux-x64/standalone/executor`                  | `55f3b6e72c28a54bbb7bc359b19856889bb876423ea98dae076020070f822539` |

The native executable hash equals the `package/executor` member in the runtime archive. No fixture or product source was changed to correct the initial missing-path invocation.

## Limits and remaining gates

- Add a target-mismatch negative control to the launcher scenario if root wants the E2E to prove rejection for each provenance field independently. The current scenario checks that the written target is correct, but only mutates repository and digest.
- Managed Cloud browser scenarios remain unverified. The recorded development database `SELECT 1` probe failed with `DevelopmentDatabaseUnavailable` before either scenario ran; this is not a pass or an established migration failure.
- The local E2E runner's retention step removed `.local/e2e/2026-11-16T22-57-42.692Z-self-host-4fdc0a` before the corrected upgrade run (1 MB freed). `references/product-remediation.md` identifies it as the report for the two named hosted-storage upgrade scenarios. The raw directory is absent; the recorded command and 2-pass summary remain in that task reference. No copy was found in `.local/e2e`, and this worker did not recreate or rerun that evidence.
- The task status records the preceding format, static, and lockfile checks as passing, with all nine projects checked. This validation changed no product or test source, so those checks were not rerun. No publish, merge, local `v2` update, or deployment was performed.
