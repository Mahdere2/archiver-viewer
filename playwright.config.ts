import { defineConfig, devices } from "@playwright/test";
import { buildName, port, reportDirectory, siteDirectory, visualBaselineDirectory } from "./e2e/support/environment";

export default defineConfig({
  testDir: "./e2e",
  outputDir: `./test-results/${buildName}`,
  fullyParallel: true,
  workers: 2,
  retries: 0,
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"], ["html", { outputFolder: reportDirectory, open: "never" }]],
  expect: {
    timeout: 5_000,
    toHaveScreenshot: {
      threshold: 0,
      maxDiffPixels: 0,
      animations: "disabled",
      pathTemplate: `${visualBaselineDirectory}/{arg}{ext}`,
    },
  },
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    colorScheme: "light",
    contextOptions: { reducedMotion: "reduce" },
    serviceWorkers: "block",
    acceptDownloads: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: { args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--disable-partial-raster"] },
  },
  projects: [
    { name: "functional", testIgnore: /visual\.spec\.ts$/ },
    { name: "visual", testMatch: /visual\.spec\.ts$/ },
  ],
  webServer: {
    command: `node scripts/serve-static.mjs "${siteDirectory}" ${port}`,
    url: `http://127.0.0.1:${port}/index.html`,
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
