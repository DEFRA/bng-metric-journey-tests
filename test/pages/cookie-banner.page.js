import { BasePage } from './base.page.js'

// The GOV.UK cookie banner (BMD-568), shown at the top of every page except
// /cookies until the user accepts or rejects analytics cookies.
// See test/flows/project-management/cookie-banner.flow.md.

export const BANNER_LABEL = 'Cookies on Calculate biodiversity net gain'
export const PREFERENCES_COOKIE = 'cookie_preferences'

// Google Analytics cookies: any named or prefixed _ga or _gid (BMD-568 BR5).
const ANALYTICS_COOKIE = /^(_ga|_gid)/
const ANALYTICS_COOKIE_NAMES = ['_ga', '_ga_JOURNEYTEST', '_gid']
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60
// A window property a reload would wipe, to tell an in-place change from one.
const PAGE_MARKER = '__cookieBannerJourneyMarker'

export class CookieBannerPage extends BasePage {
  constructor(page) {
    super(page)
    this.banner = page.getByRole('region', { name: BANNER_LABEL })
    this.heading = this.banner.getByRole('heading', {
      level: 2,
      name: BANNER_LABEL
    })
    this.acceptButton = page.getByRole('button', {
      name: 'Accept analytics cookies'
    })
    this.rejectButton = page.getByRole('button', {
      name: 'Reject analytics cookies'
    })
    this.viewCookiesLink = this.banner.getByRole('link', {
      name: 'View cookies'
    })
    this.skipLink = page.getByRole('link', { name: 'Skip to main content' })
  }

  /** The confirmation shown once a choice is saved: 'accepted' or 'rejected'. */
  confirmation(choice) {
    return this.page
      .getByRole('alert')
      .filter({ hasText: `${choice} analytics cookies` })
  }

  changeSettingsLink(choice) {
    return this.confirmation(choice).getByRole('link', {
      name: 'change your cookie settings'
    })
  }

  hideButton(choice) {
    return this.confirmation(choice).getByRole('button', {
      name: 'Hide cookie message'
    })
  }

  async accept() {
    await this.acceptButton.click()
  }

  async reject() {
    await this.rejectButton.click()
  }

  async hide(choice) {
    await this.hideButton(choice).click()
  }

  /** Whether the banner comes before the skip link in the document. */
  async isBeforeSkipLink() {
    const skipLink = await this.skipLink.elementHandle()
    return this.banner.evaluate(
      (banner, skip) =>
        Boolean(
          banner.compareDocumentPosition(skip) &
          banner.DOCUMENT_POSITION_FOLLOWING
        ),
      skipLink
    )
  }

  async markPage() {
    await this.page.evaluate((key) => {
      window[key] = true
    }, PAGE_MARKER)
  }

  /** True while the document marked by markPage() has not been reloaded. */
  async isSamePage() {
    return this.page.evaluate((key) => window[key] === true, PAGE_MARKER)
  }

  async cookies() {
    return this.page.context().cookies(this.page.url())
  }

  async preferencesCookie() {
    return (await this.cookies()).find((c) => c.name === PREFERENCES_COOKIE)
  }

  /** The saved choice, e.g. { analytics: 'yes', version: '1' }, or null. */
  async savedChoice() {
    const cookie = await this.preferencesCookie()
    return cookie
      ? Object.fromEntries(
          new URLSearchParams(decodeURIComponent(cookie.value))
        )
      : null
  }

  async analyticsCookieNames() {
    return (await this.cookies())
      .map((c) => c.name)
      .filter((name) => ANALYTICS_COOKIE.test(name))
  }

  /** Google Analytics cookies on the current host, as an earlier visit leaves them. */
  async addAnalyticsCookies() {
    const { hostname } = new URL(this.page.url())
    await this.page.context().addCookies(
      ANALYTICS_COOKIE_NAMES.map((name) => ({
        name,
        value: 'GA1.1.123456789.1700000000',
        domain: hostname,
        path: '/',
        expires: Math.floor(Date.now() / 1000) + ONE_YEAR_SECONDS
      }))
    )
  }

  /** Overwrite the saved choice's value, keeping its other attributes. */
  async setSavedChoiceValue(value) {
    const cookie = await this.preferencesCookie()
    await this.page.context().addCookies([{ ...cookie, value }])
  }
}
