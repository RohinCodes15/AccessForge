import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// AGENTS.md: at least 80% coverage per package.
const COVERAGE_THRESHOLD = 80;

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      // Root layout loads next/font, which only runs under Next; Playwright covers it.
      // The 3D city and streets need WebGL, which jsdom lacks; Playwright renders them.
      exclude: [
        "src/test/**",
        "src/**/*.test.{ts,tsx}",
        "src/app/layout.tsx",
        "src/components/scene/city-*.ts",
        "src/components/scene/street-*.ts",
        "src/components/scene/curb-*.ts",
        "src/components/scene/map-city-{layer,props,signs}.ts",
        "src/components/scene/side-*.ts",
        "src/components/scene/step-*.ts",
        "src/components/scene/stage.ts",
      ],
      reporter: ["text", "html"],
      thresholds: {
        lines: COVERAGE_THRESHOLD,
        functions: COVERAGE_THRESHOLD,
        branches: COVERAGE_THRESHOLD,
        statements: COVERAGE_THRESHOLD,
      },
    },
  },
});
