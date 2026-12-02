import { defineConfig } from "@playwright/test";
import { E2E_ENV, E2E_PORT } from "./tests/e2e/env";

// A throwaway local Postgres. db:reset refuses any database that is not on this machine.
const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5432/salon_e2e";

export default defineConfig({
  testDir: "./tests/e2e",
  // One worker: tests share one server and one database.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${E2E_PORT}`,
    trace: "retain-on-failure",
    channel: "chrome", // the Chrome already installed on the machine and on GitHub runners
  },
  webServer: {
    command: `npm run db:reset && npm run build && npm run start -- --port ${E2E_PORT}`,
    url: `http://localhost:${E2E_PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { ...E2E_ENV, DATABASE_URL, NODE_ENV: "production" },
  },
});
