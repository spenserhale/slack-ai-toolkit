import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "node",
          environment: "node",
          include: ["packages/*/tests/**/*.test.ts"],
        },
      },
      {
        plugins: [cloudflareTest({ miniflare: { compatibilityDate: "2026-11-01" } })],
        test: {
          name: "workerd",
          include: ["packages/*/tests/**/*.test.ts"],
        },
      },
    ],
  },
  pack: {
    entry: "packages/sdk/src/index.ts",
    outDir: "dist/sdk/dist",
    tsconfig: "packages/sdk/tsconfig.json",
    platform: "neutral",
    target: "es2023",
    dts: { sourcemap: false },
    sourcemap: true,
  },
  lint: {},
  fmt: {},
});
