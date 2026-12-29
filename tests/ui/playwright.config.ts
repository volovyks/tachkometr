// TachkoMetr UI checks in a real browser (Playwright).
// How to run: tests/ui/README.md. Paths here are relative to this folder.
import { defineConfig, devices } from "@playwright/test";

const PORT = 8765;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: ".",
  outputDir: "results",
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI
    ? [["list"], ["html", { outputFolder: "report", open: "never" }], ["github"]]
    : [["list"], ["html", { outputFolder: "report", open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    locale: "uk-UA",
    timezoneId: "Europe/Kyiv",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // the offline copy (sw.js) would answer requests that page.route() stubs; pwa.spec.ts turns it back on for its own checks
    serviceWorkers: "block"
  },
  webServer: {
    command: `python3 -m http.server ${PORT} --bind 127.0.0.1 --directory ../../_site`,
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: !CI,
    stdout: "ignore",
    stderr: "ignore"
  },
  projects: [
    // behaviour: real data from cars.min.json and defaults.json
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "iphone", use: { ...devices["iPhone 13"] } }
  ]
});
