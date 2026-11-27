import { defineConfig, devices } from "@playwright/test";

// E2E tests never touch the real database: they start their own server on :3100 against
// blanchisserie_test, migrated and freshly seeded at the start of every run.
const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/blanchisserie_test";
const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "tablet", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } } },
  ],
  webServer: {
    command: `npx prisma migrate deploy && npx prisma db seed && npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    // Own backup folder: test dumps must never appear in (or be restored from) the real backups list.
    env: { DATABASE_URL: TEST_DB, NEXT_DIST_DIR: ".next-test", BACKUP_DIR: ".backups-test" },
  },
});
