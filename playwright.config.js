// Перевірки інтерфейсу ТачкоМетра в справжньому браузері (Playwright).
// Як запускати — tests/ui/README.md.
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
    // знімки екрана: невеликі відмінності згладжування шрифтів не рахуються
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
  },
  webServer: {
    command: `python3 -m http.server ${PORT} --bind 127.0.0.1`,
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: !CI,
    stdout: "ignore",
    stderr: "ignore",
  },
  projects: [
    // поведінка: справжні дані з cars.min.json і defaults.json
    { name: "desktop", testIgnore: /visual\.spec/, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "phone", testIgnore: /visual\.spec/, use: { ...devices["Pixel 7"] } },
    { name: "iphone", testIgnore: /visual\.spec/, use: { ...devices["iPhone 13"] } },
    // вигляд: знімки екрана на замороженому наборі даних (tests/ui/fixtures); лише в Docker-образі Playwright, щоб шрифти збігалися
    { name: "visual-desktop", testMatch: /visual\.spec/, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "visual-phone", testMatch: /visual\.spec/, use: { ...devices["Pixel 7"] } },
  ],
});
