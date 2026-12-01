# Notes for whoever maintains the authoring skill

Not part of the skill: nothing here is served to authors.

- Every code block in `app-authoring/` is quoted from `app-authoring/samples/`
  by `testing/skill-samples.ts`; the sample sources typecheck as an author's
  project (`testing/author-setup.ts`). Files named `*.example.ts` are
  documentation resources and are not executed as repository tests.
- The `apps/testing` export and its authoring guide remain public. Product
  behavior is covered by app scenarios under `e2e/tests/`; in-process helper
  details without a product boundary are recorded in the dated coverage ledger.
- To point a fixture app's provider at a stand-in, a scenario rewrites the one
  module that names the provider's endpoints (`google.ts`, `x-endpoint.ts`)
  before it deploys the directory. Keep the endpoints in one module for that
  reason; the author's pages do not mention it.
- Running a local Executor from a checkout, for whoever checks deploy.md:
  - `bun run server` serves through the `portless` proxy
    (`https://local.<checkout>.executor.localhost:5394`). Where that proxy
    answers 500 to everything, app sign-in redirects fail; run the server on
    loopback without it instead:
    `bun run apps:build && bun run telemetry:build && EXECUTOR_PORT=4791 node --import ./scripts/local-dev.ts apps/local/server/src/main.ts`
    (its address is in the `Local server ready` log line).
  - The CLI takes the loopback address with `EXECUTOR_API_KEY` from
    `.local/dev/keys.json`; MCP is served at the proxy address.
  - Pairing, and any dashboard page, is blank until the local web app is
    built: `bun run web:build`.
