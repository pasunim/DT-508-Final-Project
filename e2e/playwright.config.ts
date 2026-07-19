import { defineConfig, devices } from "@playwright/test";

const CONTROL_CENTER_URL = process.env.CONTROL_CENTER_URL ?? "http://localhost:3002";
const DRIVER_CLIENT_URL = process.env.DRIVER_CLIENT_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["html", { open: "never" }], ["list"]] : "list",
  use: {
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "control-center",
      testDir: "./tests/control-center",
      use: { ...devices["Desktop Chrome"], baseURL: CONTROL_CENTER_URL },
    },
    {
      name: "driver-client",
      testDir: "./tests/driver-client",
      use: { ...devices["Desktop Chrome"], baseURL: DRIVER_CLIENT_URL },
    },
  ],
});
