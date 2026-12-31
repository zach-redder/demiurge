import { defineConfig } from "@playwright/test";
import { graphics } from "./tests/graphics.mjs";

const port = 4401, claude = 4402, site = `http://localhost:${port}`;
export const STATE = ".local/e2e-state.json", LINK = ".local/e2e-link.txt", OWNER = "owner@example.com";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  use: { baseURL: site, trace: "retain-on-failure", channel: graphics.channel, launchOptions: { args: graphics.args } },
  projects: [
    { name: "setup", testMatch: "sign-in.setup.ts" },
    { name: "site", dependencies: ["setup"], use: { storageState: STATE } },
  ],
  webServer: [{
    // Stands in for Claude, so the tests cost nothing and nothing leaves this computer.
    command: `node tests/helpers/claude.mjs ${claude}`, port: claude, reuseExistingServer: false,
  }, {
    command: `node scripts/local-db.mjs start && node scripts/reset-e2e.mjs && node scripts/migrate.mjs && npm run -s db:seed && npx next start -H localhost -p ${port}`,
    url: `${site}/sign-in`,
    reuseExistingServer: false,
    timeout: 90_000,
    env: {
      DATABASE_URL: "postgres://demiurge@127.0.0.1:5440/demiurge_e2e", BETTER_AUTH_URL: site, OWNER_EMAIL: OWNER,
      BETTER_AUTH_SECRET: "only-for-browser-tests-on-this-computer", LINK_FILE: LINK, RESEND_API_KEY: "never-used-on-this-computer", FILES_DIR: ".local/e2e-files",
      ANTHROPIC_API_KEY: "for-tests-only", ANTHROPIC_BASE_URL: `http://127.0.0.1:${claude}`,
    },
  }],
});
