import { defineConfig } from "@playwright/test";

const port = 3101;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  webServer: { command: `npx next start -p ${port}`, url: `http://localhost:${port}/design`, reuseExistingServer: false },
});
