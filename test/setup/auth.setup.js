import fs from 'fs/promises'
import path from 'path'
import { chromium, firefox, webkit } from '@playwright/test'
import {
  baseUrl,
  runMode,
  STORAGE_STATE,
  NO_ROLE_STORAGE_STATE,
  NO_PROJECTS_STORAGE_STATE,
  PENDING_ROLE_STORAGE_STATE,
  defraIdUsername,
  defraIdPassword,
  defraIdTotpSecret,
  proxyConfig
} from '../utils/env.js'
import { DefraIdLoginFlow } from '../flows/authentication/defra-id-login.flow.js'
import { browserName, channel } from '../utils/browser.js'

// Unauthenticated state: used in e2e mode where the stub is not available.
const EMPTY_STATE = JSON.stringify({ cookies: [], origins: [] })

export async function registerAndLogin(
  page,
  email,
  { withBngCompleterRole, roleStatus = '3' }
) {
  // Navigate to login — frontend redirects to the stub's authorize endpoint.
  await page.goto(`${baseUrl}/auth/login`)

  const landingUrl = page.url()
  const authorizeUrl = landingUrl.includes('/register')
    ? decodeURIComponent(new URL(landingUrl).searchParams.get('redirect_uri'))
    : landingUrl

  await page.goto(
    `http://localhost:3200/cdp-defra-id-stub/register?redirect_uri=${encodeURIComponent(authorizeUrl)}`
  )

  // ── Step 1: /register ──────────────────────────────────────────────────────
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('First name').fill('BNG')
  await page.getByLabel('Last name').fill('Tester')
  await page.getByLabel('Enrolments').fill('1')
  await page.getByLabel('Enrolment Requests').fill('1')
  await page.getByRole('button', { name: 'Continue' }).click()

  // ── Step 2: /relationship — add relationship ───────────────────────────────
  await page.waitForURL(/\/relationship(?:\?|$)/)
  await page.getByLabel('Relationship ID').fill('12345')
  await page.getByLabel('Organisation ID').fill('54321')
  await page.getByLabel('Organisation Name').fill('Test Org SG')
  // Relationship role is pre-selected as Employee — no action needed
  await page.getByRole('button', { name: 'Add relationship' }).click()

  if (withBngCompleterRole) {
    // ── Step 3: /relationship — add role name & status ─────────────────────
    await page.waitForURL(/\/relationship(?:\?|$)/)
    await page.getByRole('link', { name: 'Add role name & status' }).click()

    // ── Step 4: /role-name ─────────────────────────────────────────────────
    // Role name must contain 'bng completer' at index 1 when split by ':' —
    // verify-role.js does a case-insensitive check.
    await page.waitForURL(/\/role-name/)
    await page.getByLabel('Role Name').fill('BNG completer')
    // The stub passes Role Status verbatim into the token claim
    // (relationshipId:roleName:status). The frontend (BMD-511) requires the
    // numeric Defra ID enrolment code (3 = COMPLETE_APPROVED) that the real IdP
    // sends, but the stub dropdown only offers word labels. The stub does not
    // validate the value, so inject and submit the numeric code directly.
    await page.evaluate((status) => {
      const select = document.querySelector('#roleStatus')
      const option = document.createElement('option')
      option.value = status
      option.text = `Status ${status}`
      select.add(option)
      select.value = status
    }, roleStatus)
    await page.getByRole('button', { name: 'Add role' }).click()
  }

  // ── Step 5: /relationship — Finish ────────────────────────────────────────
  await page.waitForURL(/\/relationship(?:\?|$)/)
  await page.getByRole('link', { name: 'Finish' }).click()

  // ── Step 6: /summary — Login ───────────────────────────────────────────────
  await page.waitForURL(/\/summary/)
  await page.getByRole('link', { name: 'Login' }).click()
}

// e2e: sign in once as the completer user via the real GOV.UK One Login flow
// and save the session. The no-role and no-projects profiles can't be created
// from a single account, so they are written empty and skip in e2e (skipInE2e).
async function setupRealDefraIdState() {
  if (!defraIdUsername || !defraIdPassword) {
    throw new Error(
      'e2e mode requires DEFRA_ID_USERNAME and DEFRA_ID_PASSWORD to be set'
    )
  }

  const loginBrowser = await chromium.launch({
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      // Force HTTP/1.1 through the CDP egress proxy (avoids ERR_HTTP2_PROTOCOL_ERROR).
      ...(proxyConfig ? ['--disable-http2'] : [])
    ],
    ...(proxyConfig && { proxy: proxyConfig })
  })
  try {
    // baseURL lets the login page object navigate with a relative path.
    const context = await loginBrowser.newContext({ baseURL: baseUrl })
    const page = await context.newPage()
    await new DefraIdLoginFlow(page).login(
      defraIdUsername,
      defraIdPassword,
      defraIdTotpSecret
    )
    await context.storageState({ path: STORAGE_STATE })
    await context.close()
  } finally {
    await loginBrowser.close()
  }

  await Promise.all([
    fs.writeFile(NO_ROLE_STORAGE_STATE, EMPTY_STATE),
    fs.writeFile(NO_PROJECTS_STORAGE_STATE, EMPTY_STATE),
    fs.writeFile(PENDING_ROLE_STORAGE_STATE, EMPTY_STATE)
  ])
}

async function mintProfile(browser, { email, role, waitUrl, statePath }) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await registerAndLogin(page, email, role)
  await page.waitForURL(waitUrl)
  await context.storageState({ path: statePath })
  await context.close()
}

export default async function globalSetup() {
  await fs.mkdir(path.dirname(STORAGE_STATE), { recursive: true })

  // In e2e mode the suite authenticates against real Defra ID; local/github use
  // the cdp-defra-id-stub registration flow below.
  if (runMode === 'e2e') {
    await setupRealDefraIdState()
    return
  }

  // Microsoft Edge (BROWSER=msedge) is Chromium on the msedge channel, so it
  // takes Chromium's browser type and launch options (test/utils/browser.js).
  const browserType = { chromium, firefox, webkit }[browserName]

  // Launch options are browser-specific — the CI workflow adds custom hostnames
  // (cdp-defra-id-stub) to /etc/hosts for Firefox and WebKit since they have
  // no equivalent of Chromium's --host-resolver-rules.
  const browserOptions = {
    chromium: {
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--host-resolver-rules=MAP cdp-defra-id-stub 127.0.0.1,MAP localhost 127.0.0.1'
      ]
    },
    firefox: {
      // Disable IPv6 DNS preference — GitHub Actions runners can resolve
      // localhost as ::1 (IPv6) while Docker services only bind 127.0.0.1.
      firefoxUserPrefs: { 'network.dns.disableIPv6': true }
    },
    webkit: {}
  }[browserName]

  const browser = await browserType.launch({
    ...browserOptions,
    ...(channel && { channel })
  })

  try {
    // ── BNG completer user ─────────────────────────────────────────────────
    await mintProfile(browser, {
      email: `bng-test-${Date.now()}@example.com`,
      role: { withBngCompleterRole: true },
      waitUrl: /\/manage-projects|\/project-name/,
      statePath: STORAGE_STATE
    })

    // ── No-role user — authenticated session without bng completer role. The
    //    post-login redirect to a protected route is intercepted by
    //    requireBngCompleterRole, which redirects to /auth/forbidden.
    await mintProfile(browser, {
      email: `bng-norole-${Date.now()}@example.com`,
      role: { withBngCompleterRole: false },
      waitUrl: /\/auth\/forbidden|\/manage-projects/,
      statePath: NO_ROLE_STORAGE_STATE
    })

    // ── No-projects user — BNG completer with a clean account; no test ever
    //    calls createProjectFlow with this session, preserving the empty state.
    await mintProfile(browser, {
      email: `bng-noprojects-${Date.now()}@example.com`,
      role: { withBngCompleterRole: true },
      waitUrl: /\/manage-projects|\/project-name/,
      statePath: NO_PROJECTS_STORAGE_STATE
    })

    // ── Pending-role user — bng completer role at a non-approved status (1 =
    //    PENDING). The session is established, but requireBngCompleterRole
    //    redirects every protected route to /auth/forbidden.
    await mintProfile(browser, {
      email: `bng-pending-${Date.now()}@example.com`,
      role: { withBngCompleterRole: true, roleStatus: '1' },
      waitUrl: /\/auth\/forbidden|\/manage-projects/,
      statePath: PENDING_ROLE_STORAGE_STATE
    })
  } finally {
    await browser.close()
  }
}
