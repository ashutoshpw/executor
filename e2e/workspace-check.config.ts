import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["e2e/tests/workspace-check.spec.ts"], testTimeout: 30_000 },
});
