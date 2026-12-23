import { defineConfig } from "@playwright/test";
import { ADMIN_PASSCODE, FAKE_CLAUDE_PORT } from "./tests/e2e/setup";

const PORT = 3100;

/**
 * Runs the production build, so `npm run build` comes first. The app gets a
 * database of its own and a stand-in for Claude: no accounts, keys or costs.
 *
 * Set PW_CHANNEL=msedge or PW_CHANNEL=chrome to use an installed browser.
 */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/setup.ts",
  // Every test brings its own guests, so they can share one site.
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  timeout: 45_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env.PW_CHANNEL,
    trace: "retain-on-failure",
    // Lets the map draw on machines without a graphics card.
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
  webServer: {
    command: `npm run db:reset && npm start -- --port ${PORT}`,
    url: `http://localhost:${PORT}/icon.svg`,
    timeout: 90_000,
    env: {
      // Empty on purpose: these tests must never reach a real database.
      DATABASE_URL: "",
      PGLITE_DIR: ".data/e2e",
      SESSION_SECRET: "only-for-tests-only-for-tests-only-for-tests",
      ADMIN_PASSCODE,
      AI_FEATURES: "on",
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${FAKE_CLAUDE_PORT}`,
      ANTHROPIC_API_KEY: "not-a-real-key",
    },
  },
});
