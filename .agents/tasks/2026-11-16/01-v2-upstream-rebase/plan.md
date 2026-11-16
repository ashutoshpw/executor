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
- [ ] Finish the comprehensive fork configuration audit (next root-owned phase).
- [x] Rebase and reconcile fork behavior against upstream contracts; decisions
      and commit accounting are in `status.md`, `rebase.log`, and
      `references/preservation.md`.
- [ ] Apply accepted fork configuration adaptations after the audit.
- [x] Run static checks and representative named E2E scenarios for this phase.
- [ ] Obtain independent Luna review and resolve accepted findings.
- [ ] Safely update local v2 and record the final handoff.

## Acceptance criteria

- [x] Upstream target is an ancestor; preservation decisions are recorded.
- [ ] Downloads and other fork-owned configuration target the fork.
- [x] Required local static checks and selected E2E scenarios pass; remaining
      coverage is listed in `status.md`.
- [ ] Candidate is reviewed; original work and backup are preserved.
- [x] This phase performs no remote push, release, deployment or production
      mutation.

## References

- [references/preservation.md](references/preservation.md): feature and migration decisions.
- [references/configuration.md](references/configuration.md): fork configuration audit and actions.
- [status.md](status.md): phase, checkout and validation evidence.
