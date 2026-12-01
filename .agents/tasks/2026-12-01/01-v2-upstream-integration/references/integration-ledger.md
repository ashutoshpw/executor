# Integration and evidence ledger

## Pinned histories

- Base: `origin/v2` at `2050cfbfa2fef21c5ba5fdd55d0a7588cb1a78c2`, whose parents are original fork `df6781b33f5709d97f299e12ebe799bcd995ea61` and upstream `825cce0b85e0894b5ac183b6af12b5b90c02bb5b`.
- Incoming upstream: `ffc88b54af898598a4ff65dcaf6866923495f140`.
- Reviewed local candidate: `a124f45c1f61623beaafeb2d19279d7cd38e517d`.
- Required order: ordinary merge upstream, then ordinary merge reviewed local candidate.
- Branch creation verified against the pinned `origin/v2`; no remote refs or other worktrees were changed.

## Prior behavior baseline

The accepted preservation inventory is the prior [preservation ledger](../../../2026-11-16/01-v2-upstream-rebase/references/preservation.md). Recheck at integration boundaries:

- Fork: blobs/files and MCP access, task insights, controls/masking, multi-organization and JWT behavior, activity metadata, fork framework/catalog, fork publishing/runtime provenance, typed failures, organization MCP boundaries.
- Upstream: personal hosted accounts and app links, richer Activity log, collector, remote CLI, MCP media/files, shared app-event discovery, migrations, GitHub archive launcher, and removal of v1 import machinery.
- Configuration: preserve the prior [configuration ledger](../../../2026-11-16/01-v2-upstream-rebase/references/configuration-ledger.md). npm/Homebrew/domain remain unowned and unconfigured. Never infer fork ownership from upstream metadata.

## Migration reconciliation

Known collision to resolve before applying migrations: remote history assigns IDs 15–17 to cleanup/log/personal-account steps; local history assigns 15–18 to bridge/cleanup/log/personal-account steps. The migrator skips by numeric ID only. Any fix must keep historical recorded identity and user data, avoid replaying an applied destructive conversion, support fresh setup and all recorded partial/full ledgers, and maintain old-server compatibility after each committed migration. Record the chosen forward-only steps, idempotency, and E2E scenario evidence here.

## Generated host protocols

Never read, grep, print, or manually edit `packages/apps/protocols/*.json`, including during merge. Preserve immutable remote records using Git object/index operations without inspecting data. Run `bun run apps:protocols` for the live boundary and `bun run apps:protocols --write` only when the generator reports a genuine contract change. Record generator output (not file contents).

## Conflict decisions

- The first ordinary merge (`2050cfb` + `ffc88b5`) reported 118 path conflicts. For this intermediate upstream-only merge, content conflicts were resolved from the upstream merge side so the later ordinary merge of reviewed `a124f45` can reapply its reviewed fork integrations. The one modify/delete conflict, `apps/docs/content/author-an-app.mdx`, followed upstream's deletion; the replacement `.md` authoring docs remain. This is not a final whole-side selection for the combined candidate.
- The origin fork's live protocol 15 collided with upstream's still-live 14. Froze origin's protocol-15 source as `packages/apps/src/contracts/protocols/15.ts`, advanced the merged live source to 16, retained adapter support for 15, and recorded protocol 16 using `bun run apps:protocols --write`. The generator reported protocols 1–15 unchanged and protocol 16 compatible. No generated JSON was inspected or manually edited. The ordinary `bun run apps:protocols` check then passed.
- Migration reconciliation is still pending. Required histories: remote IDs 15–17 are cleanup/log/personal-account steps; reviewed local IDs 15–18 are bridge/cleanup/log/personal-account steps. Numeric-only applied-step checks make these identities distinct even where names match.

## E2E authoring gate

For each new migration scenario, record the user-visible contract, credible regression, why existing owner-boundary coverage is insufficient, and whether it needs any production seam. No test may leave `e2e/` or inspect implementation imports directly.

## Validation evidence

- First-merge protocol generation: `bun run apps:protocols --write` passed and recorded the live protocol 16; the subsequent `bun run apps:protocols` passed. The pre-write checker failed as expected because the live protocol 16 snapshot was absent.
- `git diff --cached --check` reported inherited whitespace in upstream `packages/apps-next/test-apps/gmail/LADDER.md` and patch files. These are upstream additions and patch payloads; do not normalize patch contents. Final formatter/static results are pending.
- `bun run format` passed. `bun install` regenerated the lock for the upstream merge; `bun run lockfile:check` then passed. Before that install, lockfile check correctly failed because the merged manifests had not been installed.
- `bun run check` has not passed on this intermediate two-history state: first 22/32 checks passed, then 23/32 after `bun install`. Remaining failures include API/type integration across the upstream-only merge, missing local fork export/configuration files that the next merge supplies, generated app-skill drift, and the dependency-patch audit. The typecheck includes OAuth union and blob-capability errors. No E2E scenarios have run. These are recorded as intermediate failures, not final evidence; rerun the required checks after the reviewed local merge and its fixes.
