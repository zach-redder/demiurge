import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const alias = {
  "@": fileURLToPath(new URL("./src", import.meta.url)),
  "server-only": fileURLToPath(new URL("./tests/server-only.ts", import.meta.url)),
};

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [react()],
        resolve: { alias },
        test: { name: "unit", include: ["tests/unit/**/*.test.{ts,tsx}"], environment: "happy-dom", setupFiles: ["tests/setup.ts"] },
      },
      {
        resolve: { alias },
        test: { name: "db", include: ["tests/db/**/*.test.ts"], environment: "node", maxWorkers: 4, testTimeout: 20_000, hookTimeout: 20_000 } // Some rebuild a whole database,
      },
    ],
  },
});
