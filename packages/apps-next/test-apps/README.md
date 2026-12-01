# Apps 2 fixture apps

The fixture apps in `test-apps/<name>/` are author-style source directories used by named
scenarios under `e2e/tests/`. They exercise app behavior through Executor's local or hosted
product boundaries. There is no package-local test runner for these fixtures.

- `bun run check` includes the apps-next project typecheck (`apps` resolves to `../src`).
- Scenarios deploy fixture apps with `readAppDirectory`.

Nothing here is published (`../.npmignore`).
