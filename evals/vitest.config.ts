import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["src/**/*.eval.ts"], // One at a time: a time test stops the function server that the others use.
  fileParallelism: false, testTimeout: 900_000, hookTimeout: 900_000, reporters: ["default"] } });
