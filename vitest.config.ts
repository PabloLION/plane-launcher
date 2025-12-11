import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    coverage: {
      reporter: ["text", "lcov"],
      thresholds: {
        lines: 70,
        statements: 70,
        functions: 60,
        branches: 50,
      },
    },
  },
});
