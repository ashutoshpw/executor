# Apps-next in-process test retirement ledger

**Date:** 2026-12-01
**Owner:** Codex implementation sub-agent
**Checkout:** `/home/ashutosh/.worktrees/executor/rebase-v2-upstream-20261116`
**Branch:** `sync/v2-upstream-20261201`
**Starting head:** `667458f8ba89ba846cd136db30a4ace81fcbb0ce`

## Decision and scope

Root selected option 2: retain the explicit E2E-only repository policy, remove the apps-next package's in-process fixture test suite and runner, keep the public `apps/testing` export and author-facing examples, and move distinct observable product behavior to public product E2E.

- Removed 96 `*.test.ts` files from `packages/apps-next/test-apps/` and 64 files below fixture `test/` directories (the latter include test-only stand-ins, fixtures, and helper modules). No product source under those fixture apps was removed.
- Renamed the 15 example/template/skill sample test sources to `*.example.ts`. The skill docs still quote the same code. The framework-reference generator emits the template example as `index.test.ts`, and `fresh-check` materializes that path in its temporary author project for TypeScript checking.
- Removed `apps-next:test`, the package-local `test` script and `vitest.config.ts`, and the apps-next package suite entry from `e2e/node-suites.ts`. Removed the checker whitelist for examples, samples, and fixture apps; it now checks present worktree files so an unstaged deletion is treated as deleted.
- Kept `packages/apps-next/src/testing.ts`, the package's `apps/testing` export, author documentation, the scaffold's author test command/dependencies, skill sample typechecking, and generated framework-reference behavior. `fresh-check` no longer executes Vitest. The OpenAPI-copy freshness check moved into `scripts/check.ts`, and its stale generated copies were refreshed by `copy-openapi.mjs`.
- Updated the Gmail ladder generator and regenerated `LADDER.md` so its output no longer claims a removed `ladder.test.ts` check or lists removed test sources.

## Retained product-boundary proof

| Contract                                                                                                                                                                            | Public E2E proof                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Several linked accounts in one user slot, account-specific selection, hooks, and a neighboring single slot                                                                          | Existing `localAppsAccountsMany` in `e2e/tests/local-apps-accounts-many.spec.ts`                                                                                         |
| A member's generated account-connect tool and its transition after linking                                                                                                          | Existing `localAppsHostMemberConnectAnswer` in `e2e/tests/local-apps-host-3.spec.ts`                                                                                     |
| A generated connect tool for multiple missing accounts does not collide with an app-owned `connect`; it narrows as one account is linked and restores the app tool after both links | New `localAppsHostCustomConnectCollision` in `e2e/tests/local-apps-host-3.spec.ts`, deploying `test-apps/connect-tool` through local Executor and MCP                    |
| OpenAPI operations through a deployed app, account credentials, approvals, and calls                                                                                                | Existing `localAppsHostOpenapiTools` in `e2e/tests/local-apps-openapi.spec.ts`                                                                                           |
| A member-scoped OpenAPI client composed with `HttpClient.mapRequest` stays unavailable before linking, then sends both the account token and author's added header                  | New `localAppsOpenapiComposedClient` in `e2e/tests/local-apps-openapi.spec.ts`, through deployed app MCP and local account APIs                                          |
| Public author source and documentation shape                                                                                                                                        | Existing author-project TypeScript check (`apps-next:author-setup`), `skill-samples.ts --check`, framework-reference generation/check, and OpenAPI-copy generation/check |

The new product scenarios have no test-only production seam. They use local Executor HTTP/account APIs, a real app deployment, and its MCP endpoint.

## Retired checks and limits

The 96 files covered app-layer behavior with `apps/testing` and in-process stand-ins. They mixed useful product contracts with implementation-local checks of account resolution, test-clock scheduling, mock HTTP request construction, database rows, bundle contents, and error details. Product-facing account, connect, OpenAPI and app behaviors continue at the boundaries listed above. The remaining in-process checks are retired under the selected repository policy rather than copied assertion-for-assertion into E2E.

No product boundary can reproduce all `Testing.make` implementation details: its SQLite adapter, in-memory file store, synthetic caller, fake account tokens, test clock, captured logs/events, and direct `Layer` construction exist specifically for app-author tests without Executor. Runtime behavior of every `apps/testing` method is therefore no longer asserted by this repository. The public exports and author samples remain; author sample and template source are typechecked, and their docs/generated output are checked. This does not claim runtime proof of every helper method.

## Validation evidence (2026-12-01)

- `bun run e2e:prepare` passed after updating the `connect-tool` fixture and staged the apps package and local product assets.
- `bun run e2e:local --test-name 'with two unlinked user accounts and an app tool named connect'` passed `localAppsHostCustomConnectCollision`: 1 passed, 65 skipped. The app deployed through local Executor; the generated tool selected `calendar` after `tracker` was linked, and the app-owned `connect` returned after both links. Evidence: `.local/e2e/2026-12-01T18-08-44.821Z-local-b585b9`.
- `bun run e2e:local --test-name 'an OpenAPI client composed from'` passed `localAppsOpenapiComposedClient`: 1 passed, 3 skipped. The test deploys its own app source with `OpenApi.tools({ prefix: "stripe" })` and a user account client composed with `HttpClient.mapRequest`; listing changes after linking, and the call sends both the account token and added header. Evidence: `.local/e2e/2026-12-01T18-18-14.676Z-local-b3fac1`.
- The first custom-connect run found that the fixture lacked an app-owned `connect`; the fixture was extended and the named scenario passed. The first self-contained composed-client run omitted the public OpenAPI `prefix` option; adding `prefix: "stripe"` made the intended names appear and the final run passed. An initial typographic-apostrophe filter matched no scenarios; only the corrected, counted run is coverage evidence.
- `bun run check` passed 32/32 checks, including formatting, lint, all 13 typecheck projects, fixture apps, author-project typechecking, the E2E import boundary, and the no-tests-outside-E2E guard. `bun run format` passed on 4,257 files.
- `bun install` completed with no lockfile changes and `bun run lockfile:check` passed. `fresh-check` passed against a packed `apps@2.0.0-next.4` tarball, typechecking the scaffold's generated `index.test.ts` and all public export imports, including `apps/testing`.
- `skill-samples.ts --check`, framework-reference check, OpenAPI-copy check, and `scripts/check-no-unit-tests.ts` passed. The Gmail ladder generator rewrote `LADDER.md` to match the retired test files.

## Removed fixture test-file inventory

- `packages/apps-next/test-apps/account-http-redirects/index.test.ts`
- `packages/apps-next/test-apps/app-source/index.test.ts`
- `packages/apps-next/test-apps/background/index.test.ts`
- `packages/apps-next/test-apps/catalog-store/catalog-store-races.test.ts`
- `packages/apps-next/test-apps/catalog-store/catalog-store.test.ts`
- `packages/apps-next/test-apps/coffee-chats/test/booking.test.ts`
- `packages/apps-next/test-apps/connect-tool/index.test.ts`
- `packages/apps-next/test-apps/events/build.test.ts`
- `packages/apps-next/test-apps/events/index.test.ts`
- `packages/apps-next/test-apps/failing-sibling/index.test.ts`
- `packages/apps-next/test-apps/files/index.test.ts`
- `packages/apps-next/test-apps/friday-digest/digest.test.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/hold.test.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/newsletters.test.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/notes.test.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/pubsub-auth.test.ts`
- `packages/apps-next/test-apps/gmail/ladder.test.ts`
- `packages/apps-next/test-apps/gmail/step-1/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail/step-1/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail/step-2/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail/step-2/test/hold.test.ts`
- `packages/apps-next/test-apps/gmail/step-2/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail/step-3/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail/step-3/test/hold.test.ts`
- `packages/apps-next/test-apps/gmail/step-3/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail/step-3/test/notes.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/hold.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/newsletters.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/notes.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/pubsub-auth.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/hold.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/newsletters.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/notes.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/pubsub-auth.test.ts`
- `packages/apps-next/test-apps/graphql-books/index.test.ts`
- `packages/apps-next/test-apps/graphql-moved/index.test.ts`
- `packages/apps-next/test-apps/hook-rules/index.test.ts`
- `packages/apps-next/test-apps/host-invocation/index.test.ts`
- `packages/apps-next/test-apps/link-check/index.test.ts`
- `packages/apps-next/test-apps/many-accounts/index.test.ts`
- `packages/apps-next/test-apps/many-mailboxes/test/many.test.ts`
- `packages/apps-next/test-apps/many-webhooks/test/webhooks.test.ts`
- `packages/apps-next/test-apps/mcp-apps-inbox/test/inbox.test.ts`
- `packages/apps-next/test-apps/migrations/index.test.ts`
- `packages/apps-next/test-apps/model-proxy/test/proxy.test.ts`
- `packages/apps-next/test-apps/oauth-options/index.test.ts`
- `packages/apps-next/test-apps/openapi-shop/author-typecheck.test.ts`
- `packages/apps-next/test-apps/openapi-shop/bundle.test.ts`
- `packages/apps-next/test-apps/openapi-shop/cancel.test.ts`
- `packages/apps-next/test-apps/openapi-shop/catalog-cache.test.ts`
- `packages/apps-next/test-apps/openapi-shop/compile-bounds.test.ts`
- `packages/apps-next/test-apps/openapi-shop/connect.test.ts`
- `packages/apps-next/test-apps/openapi-shop/describe.test.ts`
- `packages/apps-next/test-apps/openapi-shop/document-bounds.test.ts`
- `packages/apps-next/test-apps/openapi-shop/document-url.test.ts`
- `packages/apps-next/test-apps/openapi-shop/index.test.ts`
- `packages/apps-next/test-apps/openapi-shop/kept.test.ts`
- `packages/apps-next/test-apps/openapi-shop/large.test.ts`
- `packages/apps-next/test-apps/openapi-shop/listing-text.test.ts`
- `packages/apps-next/test-apps/openapi-shop/name-collision.test.ts`
- `packages/apps-next/test-apps/openapi-shop/parity.test.ts`
- `packages/apps-next/test-apps/openapi-shop/parts.test.ts`
- `packages/apps-next/test-apps/openapi-shop/patches.test.ts`
- `packages/apps-next/test-apps/openapi-shop/path-values.test.ts`
- `packages/apps-next/test-apps/openapi-shop/prefix-owned.test.ts`
- `packages/apps-next/test-apps/openapi-shop/reader-retry.test.ts`
- `packages/apps-next/test-apps/openapi-shop/revision.test.ts`
- `packages/apps-next/test-apps/pull-request-events/test/events.test.ts`
- `packages/apps-next/test-apps/pull-request-events/test/handshakes.test.ts`
- `packages/apps-next/test-apps/pull-request-events/test/webhooks.test.ts`
- `packages/apps-next/test-apps/pull-requests/test/bundle.test.ts`
- `packages/apps-next/test-apps/pull-requests/test/handshakes.test.ts`
- `packages/apps-next/test-apps/pull-requests/test/repeats-routed.test.ts`
- `packages/apps-next/test-apps/pull-requests/test/repeats.test.ts`
- `packages/apps-next/test-apps/pull-requests/test/webhooks.test.ts`
- `packages/apps-next/test-apps/redaction/index.test.ts`
- `packages/apps-next/test-apps/rejected-retry/index.test.ts`
- `packages/apps-next/test-apps/remote-deadline/index.test.ts`
- `packages/apps-next/test-apps/remote-guards/index.test.ts`
- `packages/apps-next/test-apps/remote-nesting/index.test.ts`
- `packages/apps-next/test-apps/remote-plain/index.test.ts`
- `packages/apps-next/test-apps/remote-scan/index.test.ts`
- `packages/apps-next/test-apps/skill-catalog/index.test.ts`
- `packages/apps-next/test-apps/throwing-sibling/index.test.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/backfill.test.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/cache.test.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/media.test.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/page-api.test.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/webhook.test.ts`
- `packages/apps-next/test-apps/x-webhook-route/test/webhooks.test.ts`

## Removed nested test-support inventory

These were the complete files beneath fixture `test/` directories. E2E references and app-source imports were checked before removal; no E2E scenario imported these paths. The deployed fixture app directories and their product source files remain.

- `packages/apps-next/test-apps/coffee-chats/test/booking.test.ts`
- `packages/apps-next/test-apps/coffee-chats/test/google-stand-in.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/gmail-stand-in.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/google-signing.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/hold.test.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/newsletters.test.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/notes.test.ts`
- `packages/apps-next/test-apps/gmail-on-webhooks/test/pubsub-auth.test.ts`
- `packages/apps-next/test-apps/gmail/step-1/test/gmail-stand-in.ts`
- `packages/apps-next/test-apps/gmail/step-1/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail/step-1/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail/step-2/test/gmail-stand-in.ts`
- `packages/apps-next/test-apps/gmail/step-2/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail/step-2/test/hold.test.ts`
- `packages/apps-next/test-apps/gmail/step-2/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail/step-3/test/gmail-stand-in.ts`
- `packages/apps-next/test-apps/gmail/step-3/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail/step-3/test/hold.test.ts`
- `packages/apps-next/test-apps/gmail/step-3/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail/step-3/test/notes.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/gmail-stand-in.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/google-signing.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/hold.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/newsletters.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/notes.test.ts`
- `packages/apps-next/test-apps/gmail/step-4/test/pubsub-auth.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/gmail-stand-in.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/google-signing.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/grants.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/hold.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/mail.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/newsletters.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/notes.test.ts`
- `packages/apps-next/test-apps/gmail/step-5/test/pubsub-auth.test.ts`
- `packages/apps-next/test-apps/many-mailboxes/test/gmail-stand-in.ts`
- `packages/apps-next/test-apps/many-mailboxes/test/google-signing.ts`
- `packages/apps-next/test-apps/many-mailboxes/test/many.test.ts`
- `packages/apps-next/test-apps/many-webhooks/test/webhooks.test.ts`
- `packages/apps-next/test-apps/mcp-apps-inbox/test/inbox.test.ts`
- `packages/apps-next/test-apps/model-proxy/test/proxy.test.ts`
- `packages/apps-next/test-apps/model-proxy/test/serve-upstream.ts`
- `packages/apps-next/test-apps/pull-request-events/test/events.test.ts`
- `packages/apps-next/test-apps/pull-request-events/test/handshakes.test.ts`
- `packages/apps-next/test-apps/pull-request-events/test/webhooks.test.ts`
- `packages/apps-next/test-apps/pull-requests/test/bundle.test.ts`
- `packages/apps-next/test-apps/pull-requests/test/handshakes.test.ts`
- `packages/apps-next/test-apps/pull-requests/test/repeats-routed.test.ts`
- `packages/apps-next/test-apps/pull-requests/test/repeats.test.ts`
- `packages/apps-next/test-apps/pull-requests/test/webhooks.test.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/X-API.md`
- `packages/apps-next/test-apps/x-direct-messages/test/backfill.test.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/cache.test.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/fixture-users.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/fixture.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/media.test.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/page-api.test.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/serve-fake-x.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/webhook.test.ts`
- `packages/apps-next/test-apps/x-direct-messages/test/x-fake.ts`
- `packages/apps-next/test-apps/x-webhook-route/test/webhooks.test.ts`
