# Rebase v2 and adapt the fork

**Date:** 2026-11-16
**Task:** 01-v2-upstream-rebase

## Objective

Rebase the fork's current v2 onto the reviewed upstream v2, retain fork behavior,
and adapt every configuration surface that should belong to ashutoshpw/executor.
Deliver a reviewed, locally validated v2 without publishing or deployment.

## Context

- Original fork: `df6781b33f5709d97f299e12ebe799bcd995ea61`.
- Upstream target: `dd65fc9717101c7b4456e735c7fa8d6396654d58`.
- Common base: `c20b147a5dda46832f6ac8bcb4a3a6e58d6ef2c2`.
- Safety ref: `refs/backup/v2-before-upstream-rebase-20261116`.
- Root owns acceptance; Luna workers own bounded execution and independent review.

## Approach

Replay the 102 fork commits on the pinned upstream target in this isolated
tracking branch. Reconcile overlapping behavior explicitly. Keep intentional
upstream dependencies and attribution. Record unresolved deployment identity
without inventing credentials or domains. The original checkout stays unchanged
until the candidate passes review and available local checks.

## Steps

- [x] Review history, preservation requirements and rebase strategy.
- [x] Finish the comprehensive fork configuration audit; accepted findings are
      in references/configuration-audit.md.
- [x] Rebase and reconcile fork behavior against upstream contracts; decisions
      and commit accounting are in `status.md`, `rebase.log`, and
      `references/preservation.md`.
- [x] Apply accepted fork configuration adaptations after the audit.
- [x] Run static checks and representative named E2E scenarios for the configuration phase; record any blocked or failed boundaries in status.md.
- [x] Validate runtime-origin behavior through the named launcher, installer, and native standalone-upgrade E2E scenarios; record results and limits in references/runtime-origin-validation.md.
- [x] Obtain independent Luna review and resolve accepted findings.
- [ ] Safely update local v2 and record the final handoff.

## Acceptance criteria

- [x] Upstream target is an ancestor; preservation decisions are recorded.
- [x] Downloads and other fork-owned configuration target the fork or require explicit
      fork-owned configuration before publication/deployment.
- [x] Required local static checks and selected E2E scenarios pass; remaining
      managed-Cloud browser coverage and other limits are listed in status.md.
- [x] Candidate is reviewed; original work and backup are preserved.
- [x] This phase performs no remote push, release, deployment or production
      mutation.

## References

- [references/preservation.md](references/preservation.md): feature and migration decisions.
- [references/configuration-audit.md](references/configuration-audit.md): accepted read-only audit.
- [references/configuration-ledger.md](references/configuration-ledger.md): implemented decisions,
  retained upstream references and validation evidence.
- [references/independent-rebase-review.md](references/independent-rebase-review.md): accepted migration and privacy blockers.
- [references/configuration-review-fixes.md](references/configuration-review-fixes.md): configuration repairs and focused validation.
- [references/product-remediation.md](references/product-remediation.md): migration and privacy fixes with self-host evidence.
- [references/final-review-followups.md](references/final-review-followups.md): smaller privacy and lifecycle review repairs.
- [references/implementation-history.md](references/implementation-history.md): superseded phase notes retained for evidence.
- [references/runtime-origin-validation.md](references/runtime-origin-validation.md): named runtime-origin scenarios, artifact identities, and remaining proof limits.
- [references/runtime-origin-review.md](references/runtime-origin-review.md): final independent acceptance and compatibility limits.
- [status.md](status.md): phase, checkout and validation evidence.
