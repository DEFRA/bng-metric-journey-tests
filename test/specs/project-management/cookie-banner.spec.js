import { test, expect } from '@fixtures'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import { COOKIES_PATH, SAVED_MESSAGE } from '@pages/cookies.page.js'

// BMD-568 cookie banner. See test/flows/project-management/cookie-banner.flow.md.
//
// Every test starts from a fresh browser context, so no cookie choice is
// saved, and opens /project-name, which a signed-in completer can always
// reach (with no projects, /manage-projects redirects there).
//
// Google Tag Manager is off in the compose stack, so whether Google Analytics
// runs, and the consent passed to GTM, are left to the frontend's unit tests
// (src/server/cookie-banner/cookie-banner.test.js,
// src/client/javascripts/cookie-banner.test.js).

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
const PROJECT_NAME_PATH = '/project-name'
const CURRENT_VERSION = '1'
const DAY_SECONDS = 24 * 60 * 60

// One worker, in order: every test shares the stub user's server-side session,
// and the no-JavaScript confirmation is a one-off flash in it, which any other
// test's page load with a saved choice would take.
test.describe.configure({ mode: 'default' })

async function expectSavedChoice(cookieBannerPage, analytics) {
  expect(await cookieBannerPage.savedChoice()).toEqual({
    analytics,
    version: CURRENT_VERSION
  })
}

test.describe('project-management', { tag: '@project-management' }, () => {
  test.describe('Cookie banner', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    // Sole witness that the inline script removing Google Analytics cookies
    // runs in a browser under the real CSP. The frontend's tests only check
    // the script is in the page (cookie-banner.test.js "AC2") and that its
    // hash is in the policy; a script the CSP blocked would still pass them.
    test(
      'asks for a cookie choice above all other content, and removes Google Analytics cookies',
      { tag: '@regression' },
      async ({ cookieBannerPage, defineProjectNamePage }) => {
        await defineProjectNamePage.open()
        await cookieBannerPage.addAnalyticsCookies()
        expect(await cookieBannerPage.analyticsCookieNames()).not.toEqual([])

        await defineProjectNamePage.open()

        await expect(cookieBannerPage.banner).toBeVisible()
        expect(await cookieBannerPage.isBeforeSkipLink()).toBe(true)
        await expect(cookieBannerPage.heading).toBeVisible()
        await expect(cookieBannerPage.banner).toContainText(
          'We use some essential cookies to make this service work.'
        )
        await expect(cookieBannerPage.banner).toContainText(
          'We’d also like to use analytics cookies so we can understand how you use the service and make improvements.'
        )
        await expect(cookieBannerPage.acceptButton).toBeVisible()
        await expect(cookieBannerPage.rejectButton).toBeVisible()
        await expect(cookieBannerPage.viewCookiesLink).toHaveAttribute(
          'href',
          '/cookies'
        )
        expect(await cookieBannerPage.analyticsCookieNames()).toEqual([])
        expect(await cookieBannerPage.savedChoice()).toBeNull()
      }
    )

    test(
      'Accept saves the choice on the same page, and no banner shows after it',
      { tag: ['@smoke', '@happy-path'] },
      async ({ cookieBannerPage, defineProjectNamePage, homePage, page }) => {
        await defineProjectNamePage.open()
        await cookieBannerPage.markPage()
        const savedAt = Date.now() / 1000

        await cookieBannerPage.accept()

        const confirmation = cookieBannerPage.confirmation('accepted')
        await expect(confirmation).toHaveText(
          'You’ve accepted analytics cookies. You can change your cookie settings at any time. Hide cookie message'
        )
        await expect(confirmation).toBeFocused()
        await expect(
          cookieBannerPage.changeSettingsLink('accepted')
        ).toHaveAttribute('href', '/cookies')
        await expect(cookieBannerPage.hideButton('accepted')).toBeVisible()
        await expect(cookieBannerPage.acceptButton).toBeHidden()
        expect(await cookieBannerPage.isSamePage()).toBe(true)
        await expect(page).toHaveURL(new RegExp(`${PROJECT_NAME_PATH}$`))

        // AC10: the cookie preference cookie.
        await expectSavedChoice(cookieBannerPage, 'yes')
        const cookie = await cookieBannerPage.preferencesCookie()
        expect(cookie.domain).toBe(new URL(page.url()).hostname)
        expect(cookie.path).toBe('/')
        expect(cookie.httpOnly).toBe(true)
        expect(cookie.sameSite).toBe('Lax')
        const lifetimeDays = (cookie.expires - savedAt) / DAY_SECONDS
        expect(lifetimeDays).toBeGreaterThan(364.9)
        expect(lifetimeDays).toBeLessThan(365.1)

        // AC3, AC8: no banner, and no confirmation, on a reload or another page.
        await page.reload()
        await expect(cookieBannerPage.banner).toHaveCount(0)
        await homePage.open()
        await expect(cookieBannerPage.banner).toHaveCount(0)
      }
    )

    test(
      'Reject saves the choice on the same page and removes Google Analytics cookies',
      { tag: '@regression' },
      async ({ cookieBannerPage, defineProjectNamePage, page }) => {
        await defineProjectNamePage.open()
        await cookieBannerPage.addAnalyticsCookies()
        expect(await cookieBannerPage.analyticsCookieNames()).not.toEqual([])
        await cookieBannerPage.markPage()

        await cookieBannerPage.reject()

        const confirmation = cookieBannerPage.confirmation('rejected')
        await expect(confirmation).toHaveText(
          'You’ve rejected analytics cookies. You can change your cookie settings at any time. Hide cookie message'
        )
        await expect(confirmation).toBeFocused()
        await expect(
          cookieBannerPage.changeSettingsLink('rejected')
        ).toHaveAttribute('href', '/cookies')
        expect(await cookieBannerPage.isSamePage()).toBe(true)
        expect(await cookieBannerPage.analyticsCookieNames()).toEqual([])
        await expectSavedChoice(cookieBannerPage, 'no')

        await page.reload()
        await expect(cookieBannerPage.banner).toHaveCount(0)
        expect(await cookieBannerPage.analyticsCookieNames()).toEqual([])
      }
    )

    test(
      'View cookies opens the Cookies page, with no banner and no choice saved',
      { tag: '@regression' },
      async ({
        cookieBannerPage,
        cookiesPage,
        defineProjectNamePage,
        page
      }) => {
        await defineProjectNamePage.open()

        await cookieBannerPage.viewCookiesLink.click()

        await expect(page).toHaveURL(/\/cookies$/)
        await expect(cookiesPage.heading).toBeVisible()
        await expect(cookieBannerPage.banner).toHaveCount(0)
        expect(await cookieBannerPage.savedChoice()).toBeNull()
      }
    )

    // BMD-1145. Sole witness for the browser-sent Referer reaching the Cookies
    // page's "Go back to the page you were looking at" link: the frontend's
    // tests (src/server/cookies/controller.test.js "links back to the page in
    // the service the cookies page was opened from") write the Referer header
    // by hand, so a Referrer-Policy that stopped the browser sending it, or a
    // form that lost the hidden returnUrl, would pass them and drop the link.
    test(
      'the Cookies footer link opens the Cookies page with the saved choice, and saving goes back to the page the user was on',
      { tag: '@regression' },
      async ({
        cookieBannerPage,
        cookiesPage,
        defineProjectNamePage,
        layoutPage,
        page
      }) => {
        await defineProjectNamePage.open()
        await cookieBannerPage.accept()
        await expect(cookieBannerPage.confirmation('accepted')).toBeVisible()
        await cookieBannerPage.addAnalyticsCookies()

        await layoutPage.cookiesLink.click()

        await expect(page).toHaveURL(new RegExp(`${COOKIES_PATH}$`))
        expect(page.context().pages()).toHaveLength(1)
        await expect(cookiesPage.heading).toBeVisible()
        await expect(cookieBannerPage.banner).toHaveCount(0)
        await expect(cookiesPage.yesRadio).toBeChecked()

        await cookiesPage.save('no')

        await expect(cookiesPage.successBanner).toContainText(SAVED_MESSAGE)
        await expect(cookiesPage.noRadio).toBeChecked()
        await expectSavedChoice(cookieBannerPage, 'no')
        expect(await cookieBannerPage.analyticsCookieNames()).toEqual([])

        await cookiesPage.goBackLink.click()

        await expect(page).toHaveURL(new RegExp(`${PROJECT_NAME_PATH}$`))
        await expect(cookieBannerPage.banner).toHaveCount(0)
      }
    )

    test(
      'Hide cookie message removes the banner without reloading, keeping the choice',
      { tag: '@regression' },
      async ({ cookieBannerPage, defineProjectNamePage }) => {
        await defineProjectNamePage.open()
        await cookieBannerPage.markPage()
        await cookieBannerPage.accept()
        await expect(cookieBannerPage.confirmation('accepted')).toBeVisible()

        await cookieBannerPage.hide('accepted')

        await expect(cookieBannerPage.banner).toBeHidden()
        expect(await cookieBannerPage.isSamePage()).toBe(true)
        await expectSavedChoice(cookieBannerPage, 'yes')
      }
    )

    test(
      'a choice saved for an older cookie policy version is cleared, and the banner asks again',
      { tag: '@regression' },
      async ({ cookieBannerPage, defineProjectNamePage, page }) => {
        await defineProjectNamePage.open()
        await cookieBannerPage.accept()
        await expect(cookieBannerPage.confirmation('accepted')).toBeVisible()
        await cookieBannerPage.setSavedChoiceValue('analytics=yes&version=0')
        await cookieBannerPage.addAnalyticsCookies()

        await page.reload()

        await expect(cookieBannerPage.banner).toBeVisible()
        await expect(cookieBannerPage.acceptButton).toBeVisible()
        expect(await cookieBannerPage.savedChoice()).toBeNull()
        expect(await cookieBannerPage.analyticsCookieNames()).toEqual([])

        await cookieBannerPage.accept()
        await expect(cookieBannerPage.confirmation('accepted')).toBeVisible()
        await expectSavedChoice(cookieBannerPage, 'yes')
      }
    )
  })

  test.describe('Cookie banner — without JavaScript', () => {
    test.use({ storageState: STORAGE_STATE, javaScriptEnabled: false })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    test(
      'Accept posts the choice and the page returns with the confirmation; Hide reloads without the banner',
      { tag: '@regression' },
      async ({ cookieBannerPage, defineProjectNamePage, page }) => {
        await defineProjectNamePage.open()
        await expect(cookieBannerPage.banner).toBeVisible()

        const posted = page.waitForRequest(
          (request) =>
            request.isNavigationRequest() &&
            request.method() === 'POST' &&
            new URL(request.url()).pathname === '/cookies/banner'
        )
        await cookieBannerPage.accept()
        await posted

        await expect(page).toHaveURL(new RegExp(`${PROJECT_NAME_PATH}$`))
        await expect(cookieBannerPage.confirmation('accepted')).toBeVisible()
        await expect(cookieBannerPage.acceptButton).toHaveCount(0)
        await expectSavedChoice(cookieBannerPage, 'yes')

        const reloaded = page.waitForRequest(
          (request) =>
            request.isNavigationRequest() &&
            request.method() === 'GET' &&
            new URL(request.url()).pathname === PROJECT_NAME_PATH
        )
        await cookieBannerPage.hide('accepted')
        await reloaded

        await expect(cookieBannerPage.banner).toHaveCount(0)
        await expectSavedChoice(cookieBannerPage, 'yes')
      }
    )
  })
})
