import { test, expect } from '@fixtures'
import { STORAGE_STATE, baseUrl, skipInE2e } from '@utils/env.js'

// BMD-568: the GOV.UK cookie banner. It shows on every page but the Cookies
// page (BMD-1145) until the user accepts or rejects analytics cookies, and
// saves the choice in the cookie_preferences cookie. The rendered markup, the
// CSP and the consent passed to Google Tag Manager are unit-tested in the
// frontend; these tests witness what only a browser shows: the cookies it
// keeps and removes, focus, Hide, and the banner without JavaScript.

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
const PAGE = '/about'
const SECOND_PAGE = '/'
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60
const A_DAY_SECONDS = 24 * 60 * 60
const ACCEPTED_VALUE = 'analytics=yes&version=1'
const REJECTED_VALUE = 'analytics=no&version=1'
const ANALYTICS_COOKIES = ['_ga', '_ga_TEST123', '_gid']

const pathOf = (page) => new URL(page.url()).pathname

test.describe('project-management', { tag: '@project-management' }, () => {
  // ─── No choice ───────────────────────────────────────────────────────────

  test.describe('Cookie banner — no cookie choice', () => {
    test(
      'AC1: asks for a cookie choice before all other page content',
      { tag: '@smoke' },
      async ({ cookieBannerPage, page }) => {
        await cookieBannerPage.open(PAGE)

        await cookieBannerPage.assertQuestionShown()
        await expect(cookieBannerPage.essentialText).toBeVisible()
        await expect(cookieBannerPage.analyticsText).toBeVisible()
        await expect(cookieBannerPage.viewCookiesLink).toHaveAttribute(
          'href',
          '/cookies'
        )
        // Before the skip link: the first thing a keyboard user reaches.
        await page.keyboard.press('Tab')
        await expect(cookieBannerPage.acceptButton).toBeFocused()
      }
    )

    test(
      'AC2: removes any Google Analytics cookies and saves no choice',
      { tag: '@regression' },
      async ({ cookieBannerPage }) => {
        await cookieBannerPage.addAnalyticsCookies(baseUrl)
        await cookieBannerPage.open(PAGE)

        await cookieBannerPage.assertQuestionShown()
        await expect
          .poll(() => cookieBannerPage.analyticsCookieNames())
          .toEqual([])
        expect(await cookieBannerPage.preferenceCookie()).toBeUndefined()
      }
    )
  })

  // ─── Accept ──────────────────────────────────────────────────────────────

  test.describe('Cookie banner — accept analytics cookies', () => {
    test(
      'AC4: Accept saves the choice and confirms it on the same page',
      { tag: ['@smoke', '@happy-path'] },
      async ({ cookieBannerPage, page }) => {
        await cookieBannerPage.open(PAGE)
        await cookieBannerPage.accept()

        expect(pathOf(page)).toBe(PAGE)
        await expect(cookieBannerPage.confirmation).toContainText(
          cookieBannerPage.confirmationText('accepted')
        )
        await expect(cookieBannerPage.confirmation).toBeFocused()
        await expect(cookieBannerPage.changeSettingsLink).toHaveAttribute(
          'href',
          '/cookies'
        )
        await expect(cookieBannerPage.hideButton).toBeVisible()
        await expect(cookieBannerPage.acceptButton).toBeHidden()
        expect((await cookieBannerPage.preferenceCookie())?.value).toBe(
          ACCEPTED_VALUE
        )
      }
    )

    test(
      'AC3, AC8: once accepted, no banner on a reload or another page, and GA cookies are kept',
      { tag: '@regression' },
      async ({ cookieBannerPage }) => {
        await cookieBannerPage.open(PAGE)
        await cookieBannerPage.accept()
        await cookieBannerPage.addAnalyticsCookies(baseUrl)

        for (const path of [PAGE, SECOND_PAGE]) {
          await cookieBannerPage.open(path)
          await expect(cookieBannerPage.banner).toBeHidden()
        }
        // GA itself may add its own once accepted, on a deployed service.
        expect(await cookieBannerPage.analyticsCookieNames()).toEqual(
          expect.arrayContaining(ANALYTICS_COOKIES)
        )
      }
    )

    test(
      'AC10: the choice is a server-only cookie for this service, kept for a year',
      { tag: '@regression' },
      async ({ cookieBannerPage }) => {
        await cookieBannerPage.open(PAGE)
        await cookieBannerPage.accept()

        const cookie = await cookieBannerPage.preferenceCookie()
        const { hostname, protocol } = new URL(baseUrl)
        expect(cookie).toMatchObject({
          domain: hostname,
          path: '/',
          httpOnly: true,
          sameSite: 'Lax',
          secure: protocol === 'https:'
        })
        const lifetime = cookie.expires - Date.now() / 1000
        expect(lifetime).toBeGreaterThan(ONE_YEAR_SECONDS - A_DAY_SECONDS)
        expect(lifetime).toBeLessThanOrEqual(ONE_YEAR_SECONDS)
      }
    )
  })

  // ─── Reject ──────────────────────────────────────────────────────────────

  test.describe('Cookie banner — reject analytics cookies', () => {
    test(
      'AC5: Reject saves the choice, confirms it and removes GA cookies',
      { tag: '@regression' },
      async ({ cookieBannerPage, page }) => {
        await cookieBannerPage.open(PAGE)
        await cookieBannerPage.addAnalyticsCookies(baseUrl)
        await cookieBannerPage.reject()

        expect(pathOf(page)).toBe(PAGE)
        await expect(cookieBannerPage.confirmation).toContainText(
          cookieBannerPage.confirmationText('rejected')
        )
        await expect(cookieBannerPage.confirmation).toBeFocused()
        await expect
          .poll(() => cookieBannerPage.analyticsCookieNames())
          .toEqual([])
        expect((await cookieBannerPage.preferenceCookie())?.value).toBe(
          REJECTED_VALUE
        )

        await cookieBannerPage.open(SECOND_PAGE)
        await expect(cookieBannerPage.banner).toBeHidden()
      }
    )
  })

  // ─── View cookies and Hide ───────────────────────────────────────────────

  test.describe(
    'Cookie banner — links and Hide',
    { tag: '@regression' },
    () => {
      test('AC6: View cookies goes to the Cookies page, which shows no banner, and saves no choice', async ({
        cookieBannerPage,
        page
      }) => {
        await cookieBannerPage.open(PAGE)
        await cookieBannerPage.viewCookiesLink.click()

        // The Cookies page itself is BMD-1145; this checks only the banner.
        expect(pathOf(page)).toBe('/cookies')
        await expect(cookieBannerPage.banner).toBeHidden()
        expect(await cookieBannerPage.preferenceCookie()).toBeUndefined()
      })

      test('AC7: Hide removes the confirmation, stays on the page and keeps the choice', async ({
        cookieBannerPage,
        page
      }) => {
        await cookieBannerPage.open(PAGE)
        await cookieBannerPage.accept()
        await cookieBannerPage.hide()

        await expect(cookieBannerPage.banner).toBeHidden()
        expect(pathOf(page)).toBe(PAGE)
        expect((await cookieBannerPage.preferenceCookie())?.value).toBe(
          ACCEPTED_VALUE
        )
      })
    }
  )

  // ─── Cookie policy version ───────────────────────────────────────────────

  test.describe(
    'Cookie banner — cookie policy version changed',
    { tag: '@regression' },
    () => {
      test('AC9: a choice for an older version is cleared, GA cookies removed, and the banner asks again', async ({
        cookieBannerPage
      }) => {
        await cookieBannerPage.setPreferenceCookie(
          baseUrl,
          'analytics=yes&version=0'
        )
        await cookieBannerPage.addAnalyticsCookies(baseUrl)
        await cookieBannerPage.open(PAGE)

        await cookieBannerPage.assertQuestionShown()
        expect(await cookieBannerPage.preferenceCookie()).toBeUndefined()
        await expect
          .poll(() => cookieBannerPage.analyticsCookieNames())
          .toEqual([])

        await cookieBannerPage.accept()
        expect((await cookieBannerPage.preferenceCookie())?.value).toBe(
          ACCEPTED_VALUE
        )
      })
    }
  )

  // ─── Without JavaScript ──────────────────────────────────────────────────

  test.describe(
    'Cookie banner — JavaScript not available',
    { tag: '@regression' },
    () => {
      test.use({ javaScriptEnabled: false })

      test('AC11: Accept, then Hide, work by reloading the page', async ({
        cookieBannerPage,
        page
      }) => {
        await cookieBannerPage.open(PAGE)
        await cookieBannerPage.assertQuestionShown()

        await cookieBannerPage.accept()
        expect(pathOf(page)).toBe(PAGE)
        await expect(cookieBannerPage.confirmation).toContainText(
          cookieBannerPage.confirmationText('accepted')
        )
        expect((await cookieBannerPage.preferenceCookie())?.value).toBe(
          ACCEPTED_VALUE
        )

        await cookieBannerPage.hide()
        expect(pathOf(page)).toBe(PAGE)
        await expect(cookieBannerPage.banner).toBeHidden()
      })
    }
  )

  // ─── Signed in ───────────────────────────────────────────────────────────

  test.describe('Cookie banner — signed in', { tag: '@regression' }, () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    test('asks on a signed-in page, and returns there with the confirmation', async ({
      cookieBannerPage,
      projectDashboardPage,
      page
    }) => {
      await projectDashboardPage.open()
      const dashboard = pathOf(page)
      await cookieBannerPage.assertQuestionShown()

      await cookieBannerPage.reject()

      expect(pathOf(page)).toBe(dashboard)
      await expect(cookieBannerPage.confirmation).toContainText(
        cookieBannerPage.confirmationText('rejected')
      )
    })
  })
})
