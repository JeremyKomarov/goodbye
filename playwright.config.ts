// The end-to-end run, apart from `npm run verify`: it needs a browser and a running app, which the
// gate does not. `npm run e2e` starts the dev server unless one is already on port 3000. With
// `E2E_SERVER=start` it runs `next start` on a build made beforehand instead — what Hostinger
// runs, and what CI's e2e job tests, against a database of its own (.github/workflows/verify.yml).
import { defineConfig, devices } from "@playwright/test";
import { ON_BUILD } from "./e2e/server";

// The room's run writes a throwaway room to the MYSQL_* database and deletes it, as
// `npm run test:db` does; without the file it skips.
try {
  process.loadEnvFile(".env.local");
} catch {}

const BASE_URL = "http://localhost:3000";

export default defineConfig({
  testDir: "e2e",
  // Leftovers of a run that was killed before its clean-up.
  globalSetup: "./e2e/sweep.ts",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: BASE_URL },
  projects: [
    {
      name: "phone",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 360, height: 640 },
        hasTouch: true,
      },
    },
    {
      name: "laptop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: {
    command: ON_BUILD ? "npm run start" : "npm run dev",
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
