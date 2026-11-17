# Status

- **State:** in-progress; local v2 has not been updated.
- **Owner:** root, with bounded Luna implementation and independent review.
- **Checkout:** /home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116
- **Branch:** rebase/v2-upstream-20261116, tracking origin/v2.
- **HEAD:** 5ff35b623a22179bb9608b770d0a5f565bdf2a6e.
- **Original v2:** df6781b33f5709d97f299e12ebe799bcd995ea61, still clean.
- **Backup:** refs/backup/v2-before-upstream-rebase-20261116.

## Completed

- Rebased onto reviewed upstream dd65fc971; replayed 100 nonempty fork commits,
  omitted the old merge and two documented empty changes. No conflicts remain.
- Product remediation committed as 1a8d3ea3f. Original migration identities 1-14
  are preserved; compatibility and incoming work append as 15-18. Original-ledger,
  retained-data, retry/restart and late-write self-host E2Es passed.
- Independent re-review closed the original migration and privacy blockers at
  the source/self-host level. Cloud PostgreSQL upgrades and a concurrent original
  server process remain unverified; the exact opt-out race has no deterministic
  external E2E proof.
- Configuration adaptation and root review repairs remain uncommitted. Downloads
  use ashutoshpw/executor; npm, Homebrew, image publication and remote Cloud require
  explicit owned configuration. User confirmed npm/tap/domain are not owned yet.
- Marketing build passed after root repaired the missing prop and unsupported
  Cloud/sign-in/funding claims. The CLI upgrade E2E passed with observed HTTP 200
  fork-release and scoped npm requests. Prior failures remain historical evidence.
- Focused configuration cases passed: workspace override, scoped package channel
  and integrity checks, npm-channel, default and overridden packed launchers.
  Negative controls for the workspace/scoped URL bugs failed as intended and
  passed after restoring the fixes.
- Files/task-response, migration, argument/response/access and metadata cases
  passed before the latest small privacy follow-ups. Additional file authorization,
  multi-organization and JWT connection/renewal checks passed.

## Active work and next gates

- Root applied review follow-ups: serialize media saves with admission/opt-out,
  fail closed on malformed custom-mask JSON, release idle organization locks.
  The extended arguments, responses/media and access cases passed, including the
  malformed-policy negative control. Independent source review accepted these repairs.
- Preservation adapters are committed at 5ff35b623. The framework, publishing,
  configured publishing-domain and organization MCP instruction cases all passed.
  No product source or coverage contract was weakened for these adaptations.
- Final format/static/lockfile verification passed after the privacy changes;
  all nine projects typechecked. React Doctor found no new diagnostics for the
  configuration-only delta. Imported upstream UI diagnostics remain recorded.
- Managed Cloud still fails its development SELECT 1 connection probe before
  migrations or either selected browser scenario executes. The marketing build
  succeeds. Cloud runtime and native PostgreSQL migration execution are unverified;
  the failure is not represented as a passing test or an established migration bug.
- Runtime-origin validation passed the named npm launcher, installer, and native
  standalone-upgrade scenarios. The supplied `package/executor` path was absent;
  the corrected run used the byte-identical `.local/releases/2.0.0-beta.54-linux-x64/standalone/executor` from the runtime archive. The initial missing-path attempt
  failed before assertions and is recorded separately. See
  [references/runtime-origin-validation.md](references/runtime-origin-validation.md)
  for commands, counts, run evidence, artifact hashes, and gaps. The launcher E2E
  does not mutate the target field, and the invalid-origin rollback result is not
  saved separately; interactive confirmation ordering is not exercised.
- The `e2e:local` runner's automatic retention removed the previously referenced
  `.local/e2e/2026-11-16T22-57-42.692Z-self-host-4fdc0a` report (1 MB freed).
  `references/product-remediation.md` still records its command and 2-pass result;
  the raw run directory is unavailable and was not recreated or rerun. This is a
  preservation gap from the runner cleanup, not new test evidence.
- Final independent runtime-origin review accepted the candidate with no remaining
  P1–P3 findings in its assigned scope. Legacy caches and rollback versions without
  provenance are refused; see references/runtime-origin-review.md.
- Commit the remaining coherent configuration/docs changes, preserving the final
  reports and the explicit Cloud validation gap.
- Verify original checkout/backup and safely advance local v2 to the accepted
  candidate. Remote origin/v2 will stay unchanged; no publication is authorized.

## Records

- references/preservation.md: replay and preservation decisions.
- references/configuration-ledger.md: adapted and intentional/unconfigured settings.
- references/configuration-review-fixes.md: root repairs and current verification.
- references/product-remediation.md: committed migration/privacy fixes and evidence.
- references/implementation-history.md: superseded phase notes and older failures.

No push, PR, release, deployment, production database or credential access occurred.
