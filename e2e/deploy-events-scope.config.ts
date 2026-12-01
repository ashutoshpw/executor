import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["e2e/tests/deploy-events-scope.spec.ts"], testTimeout: 30_000 },
});
