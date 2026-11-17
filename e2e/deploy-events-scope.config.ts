import { defineConfig } from "vitest/config";

/** Exercises the deploy-event recorder and backfill write-scope guards as processes. */
export default defineConfig({
  test: { include: ["e2e/tests/deploy-events-scope.spec.ts"], testTimeout: 30_000 },
});
