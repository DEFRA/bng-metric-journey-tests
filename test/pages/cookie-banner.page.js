import { expect } from '@playwright/test'
import { BasePage } from './base.page.js'

const BANNER_NAME = 'Cookies on Calculate biodiversity net gain'
export const COOKIE_PREFERENCES = 'cookie_preferences'
// Google Analytics cookies: any named or prefixed _ga or _gid (BMD-568).
const ANALYTICS_COOKIE = /^(_ga|_gid)/
const ANALYTICS_COOKIE_NAMES = ['_ga', '_ga_TEST123', '_gid']
const IP_ADDRESS = /^[\d.]+$/

/**
 * Where GA may set its cookies for the host: on the host itself, and on each
 * parent domain short of the top-level one, as GA's automatic cookie domain
 * does. The service removes them from all of these. localhost, as locally
 * and in CI, has no parent domain; a deployed environment's host has several.
 *
 * @param {string} hostname
 * @returns {Array<{ domain: string }>}
 */
function analyticsCookieDomains(hostname) {
  const hostOnly = { domain: hostname }
  if (!hostname.includes('.') || IP_ADDRESS.test(hostname)) {
    return [hostOnly]
  }
  const labels = hostname.split('.')
  const parents = labels
    .slice(1, -1)
    .map((_, i) => ({ domain: `.${labels.slice(i + 1).join('.')}` }))
  return [hostOnly, ...parents]
}

/**
 * The GOV.UK cookie banner every page but the Cookies page shows until the
 * user makes a cookie choice (BMD-568), and the cookies it saves and removes.
 */
export class CookieBannerPage extends BasePage {
  constructor(page) {
    super(page)
    this.banner = page.getByRole('region', { name: BANNER_NAME })
    this.heading = this.banner.getByRole('heading', { name: BANNER_NAME })
    this.essentialText = this.banner.getByText(
      'We use some essential cookies to make this service work.'
    )
    this.analyticsText = this.banner.getByText(
      'We’d also like to use analytics cookies so we can understand how you use the service and make improvements.'
    )
    this.acceptButton = this.banner.getByRole('button', {
      name: 'Accept analytics cookies'
    })
    this.rejectButton = this.banner.getByRole('button', {
      name: 'Reject analytics cookies'
    })
    this.viewCookiesLink = this.banner.getByRole('link', {
      name: 'View cookies'
    })
    this.confirmation = this.banner.getByRole('alert')
    this.changeSettingsLink = this.banner.getByRole('link', {
      name: 'change your cookie settings'
    })
    this.hideButton = this.banner.getByRole('button', {
      name: 'Hide cookie message'
    })
  }

  confirmationText(choice) {
    return `You’ve ${choice} analytics cookies. You can change your cookie settings at any time.`
  }

  // With JavaScript the choice is saved without leaving the page; without
  // it, the page reloads. Either way, the confirmation shows when it is saved.
  async accept() {
    await this.acceptButton.click()
    await expect(this.confirmation).toBeVisible()
  }

  async reject() {
    await this.rejectButton.click()
    await expect(this.confirmation).toBeVisible()
  }

  async hide() {
    await this.hideButton.click()
    await this.page.waitForLoadState('domcontentloaded')
  }

  /**
   * Mark the page in the browser, so a test can tell later whether it was
   * reloaded or left: a new page has no mark.
   */
  async markPage() {
    await this.page.evaluate(() => {
      window.__cookieBannerMark = true
    })
  }

  async isSamePage() {
    return this.page.evaluate(() => window.__cookieBannerMark === true)
  }

  /** The saved cookie choice, as the browser holds it, or undefined. */
  async preferenceCookie() {
    const cookies = await this.page.context().cookies()
    return cookies.find((cookie) => cookie.name === COOKIE_PREFERENCES)
  }

  /** Save a cookie choice in the browser directly, as a tester editing it. */
  async setPreferenceCookie(baseUrl, value) {
    const { hostname } = new URL(baseUrl)
    await this.page
      .context()
      .addCookies([
        { name: COOKIE_PREFERENCES, value, domain: hostname, path: '/' }
      ])
  }

  /**
   * Set Google Analytics cookies as GA would, on the service's host and each
   * of its parent domains, so a test can see whether the service removes
   * them. Checks the browser holds every one, replacing any GA itself set
   * with the same name and domain, and returns them as { name, domain, path }.
   */
  async addAnalyticsCookies(baseUrl) {
    const { hostname } = new URL(baseUrl)
    const seeded = analyticsCookieDomains(hostname).flatMap(({ domain }) =>
      ANALYTICS_COOKIE_NAMES.map((name) => ({ name, domain, path: '/' }))
    )
    await this.page.context().addCookies(
      seeded.map((cookie) => ({
        ...cookie,
        value: 'GA1.1.123456789.1700000000'
      }))
    )
    expect(await this.missingCookies(seeded)).toEqual([])
    return seeded
  }

  /**
   * Those of the cookies, each { name, domain, path }, the browser no longer
   * holds. Any others it holds, such as GA's own, are ignored.
   */
  async missingCookies(expected) {
    const held = await this.page.context().cookies()
    return expected.filter(
      ({ name, domain, path }) =>
        !held.some(
          (cookie) =>
            cookie.name === name &&
            cookie.domain === domain &&
            cookie.path === path
        )
    )
  }

  /** The names of the Google Analytics cookies the browser still holds. */
  async analyticsCookieNames() {
    const cookies = await this.page.context().cookies()
    return cookies
      .map((cookie) => cookie.name)
      .filter((name) => ANALYTICS_COOKIE.test(name))
      .sort()
  }

  async assertQuestionShown() {
    await expect(this.heading).toBeVisible()
    await expect(this.acceptButton).toBeVisible()
    await expect(this.rejectButton).toBeVisible()
  }
}
