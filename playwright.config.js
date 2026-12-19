// TachkoMetr UI checks in a real browser (Playwright).
// How to run: tests/ui/README.md.
"use strict";
const { defineConfig, devices } = require("@playwright/test");

const PORT = 8765;
const CI = !!process.env.CI;

module.exports = defineConfig({
  testDir: "tests/ui",
  outputDir: "tests/ui/results",
  snapshotPathTemplate: "tests/ui/snapshots/{projectName}/{arg}{ext}",
  timeout: 45_000,
  expect: {
    timeout: 8_000,
    // screenshots: small font antialiasing differences are not counted
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: "disabled", caret: "hide", scale: "css" },
  },
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? [["list"], ["html", { outputFolder: "tests/ui/report", open: "never" }], ["github"]]
              : [["list"], ["html", { outputFolder: "tests/ui/report", open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    locale: "uk-UA",
    timezoneId: "Europe/Kyiv",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // the offline copy (sw.js) would answer requests that page.route() stubs; pwa.spec.js turns it back on for its own checks
    serviceWorkers: "block",
  },
  webServer: {
    command: `python3 -m http.server ${PORT} --bind 127.0.0.1`,
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: !CI,
    stdout: "ignore",
    stderr: "ignore",
  },
  projects: [
    // behaviour: real data from cars.min.json and defaults.json
    { name: "desktop", testIgnore: /visual\.spec/, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "phone", testIgnore: /visual\.spec/, use: { ...devices["Pixel 7"] } },
    { name: "iphone", testIgnore: /visual\.spec/, use: { ...devices["iPhone 13"] } },
    // look: screenshots on a frozen data set (tests/ui/fixtures); only in the Playwright Docker image, so fonts match
    { name: "visual-desktop", testMatch: /visual\.spec/, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "visual-phone", testMatch: /visual\.spec/, use: { ...devices["Pixel 7"] } },
  ],
});
