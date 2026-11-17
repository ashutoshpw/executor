import { defineConfig } from "vitest/config";

/** Runs the workspace checker against a disposable Git remote and linked worktree. */
export default defineConfig({
  test: { include: ["e2e/tests/workspace-check.spec.ts"], testTimeout: 30_000 },
});
