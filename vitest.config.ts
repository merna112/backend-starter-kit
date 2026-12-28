import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    // These tests exercise the in-memory store, cache and queue, not a BullMQ worker.
    // Override the CI/developer Redis URL before application modules read the environment.
    env: { REDIS_URL: "" },
    coverage: { provider: "v8", reporter: ["text", "html"], include: ["src/**/*.ts"] },
  },
});
