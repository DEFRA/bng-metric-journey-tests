import 'dotenv/config'
import { defineConfig } from '@playwright/test'
import { browserName, channel } from './test/utils/browser.js'
import { proxyConfig } from './test/utils/env.js'
import { templateRunProject } from './test/utils/template-run.js'

const runMode = process.env.RUN_MODE ?? 'local'
const environment = process.env.ENVIRONMENT ?? 'dev'

const baseUrls = {
  local: 'http://localhost:3000',
  github: 'http://localhost:3000',
  e2e: `https://bng-metric-frontend.${environment}.cdp-int.defra.cloud`
}

// In e2e mode the CDP Portal injects BASE_URL pointing to the portal gateway,
// not the service — ignore it and always use the constructed service URL.
const baseURL =
  runMode === 'e2e'
    ? baseUrls.e2e
    : (process.env.BASE_URL ?? baseUrls[runMode] ?? baseUrls.local)

// None of these trees belongs in the normal suite (CI, regression). The
// evidence/ tree (throwaway /validate-ac-manual spec) runs only via
// playwright.evidence.config.js, which it needs for video recording and
// workers: 1; the screenshots/ tree (happy-path capture for UCD) only via
// playwright.screenshots.config.js; the specs/resilience/ tree (downstream
// failures) only via playwright.resilience.config.js, because a fault would
// break every other test running at the same time.
const testIgnore = [
  '**/evidence/**',
  '**/screenshots/**',
  '**/specs/resilience/**'
]

export default defineConfig({
  globalSetup: './test/setup/auth.setup.js',
  testDir: './test',
  testIgnore,
  // One project, for the template the stack takes: legacy, or the BNG Service
  // template with SERVICE_TEMPLATE_ENABLED=true (test/utils/template-run.js).
  projects: [templateRunProject(testIgnore)],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // e2e runs against a live environment (CDP entrypoint runs test:e2e without
  // CI=true) — give it one retry to absorb transient real-env slowness.
  retries: process.env.CI || runMode === 'e2e' ? 1 : 0,
  // e2e signs every worker into ONE real Defra ID session, and the pending
  // upload id is a single key in that session — parallel workers' uploads
  // clobber it (wrong file imported) and contend for the CDP Uploader past the
  // frontend's 120s ceiling. One worker also lets the shared-project cache
  // (utils/summary-projects.js) dedupe builds across spec files.
  workers: process.env.CI || runMode === 'e2e' ? 1 : undefined,

  // CDP Portal hard-kills runs at 2 hours
  globalTimeout: 2 * 60 * 60 * 1000,
  // Uploads against the real CDP Uploader can poll up to ~120s (UPLOAD_TIMEOUT),
  // so e2e needs a larger per-test budget; local/github (fast stub) keep 60s.
  timeout: runMode === 'e2e' ? 3 * 60 * 1000 : 60 * 1000,
  expect: { timeout: 15 * 1000 },

  reporter: [
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['list']
  ],

  use: {
    baseURL,
    ...(proxyConfig && {
      proxy: proxyConfig,
      // Force HTTP/1.1 — the CDP egress proxy tunnels via CONNECT and Chromium's
      // HTTP/2-to-origin trips it with ERR_HTTP2_PROTOCOL_ERROR.
      launchOptions: { args: ['--disable-http2'] }
    }),
    headless: process.env.HEADED !== 'true',
    // BROWSER=msedge runs Chromium on the msedge channel (test/utils/browser.js).
    browserName,
    ...(channel && { channel }),

    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure'
  },

  // PROFILE env var maps to Playwright grep — use test titles or @tags to filter
  grep: process.env.PROFILE ? new RegExp(process.env.PROFILE) : undefined
})
