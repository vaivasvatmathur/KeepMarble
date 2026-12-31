import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["src/**/*.eval.ts"], testTimeout: 900_000, hookTimeout: 900_000, reporters: ["default"] } });
