# Cookie Banner User Flow

## Overview

Every page of the service but the Cookies page shows the GOV.UK cookie banner until the user accepts or rejects analytics cookies. The choice is saved in the `cookie_preferences` cookie and passed to Google Tag Manager as consent. Without an accepted choice, any Google Analytics cookies are removed. Signed in or not, the banner is the same.

Added by **BMD-568** (frontend PR#611, 2026-12-10). The Cookies page itself, `/cookies`, and the footer's Cookies link are **BMD-1145**, which BMD-568 blocks. Until it lands, `/cookies` is the 404 page, which shows no banner.

## Steps

### Step 1 — The banner asks for a choice `[IMPLEMENTED]`

- **Shown on:** every page rendered from `layouts/page.njk`, including error pages, **except** `/cookies`, while there is no saved choice for the current cookie policy version
- **Template:** `src/server/common/templates/partials/cookie-banner.njk` (the GOV.UK `govukCookieBanner` macro, in the `bodyStart` block, before the skip link), built by `buildCookieBanner` (`src/server/common/helpers/cookie-banner.js`)
- **Auth required:** No
- **Description:** A region named **"Cookies on Calculate biodiversity net gain"** with that `<h2>`, the text "We use some essential cookies to make this service work." and "We’d also like to use analytics cookies so we can understand how you use the service and make improvements.", the buttons **Accept analytics cookies** and **Reject analytics cookies**, and a **View cookies** link to `/cookies`. The buttons sit in a form (`appForm`, with the CSRF token) that posts the choice and the page's own URL (`returnUrl`).
- **Analytics:** GTM's consent default is `analytics_storage: 'denied'`, and an inline script removes every cookie named or prefixed `_ga` or `_gid`, on the host and each parent domain. GTM loads only where `ENVIRONMENT` is a non-prod CDP environment or `local`; it is **off in the journey-test compose stack** (`NODE_ENV=production`, no `ENVIRONMENT`), so the consent itself is checked only by the frontend's unit tests.

### Step 2 — Accept or Reject `[IMPLEMENTED]`

- **Route:** `POST /cookies/banner` (`src/server/cookie-banner/`)
- **Payload:** `analytics` = `yes` | `no`, `returnUrl`, `crumb`. Without the crumb it gets a 403. A `returnUrl` outside the service returns to `/`. Any other `analytics` value saves nothing and returns to the page.
- **With JavaScript:** `cookie-banner.js` posts the choice with `fetch` and `Accept: application/json`, gets `200 {"saved":true,"analytics":"yes|no"}`, and stays on the page, so nothing typed into it is lost. It hides the question and shows the confirmation for the choice, which the page renders hidden alongside it, and moves focus to it. Accept sends GTM `consent update` with `analytics_storage: 'granted'`; Reject removes any GA cookies, on the host and each parent domain. If the save fails, the form posts as it would without JavaScript.
- **Without JavaScript:** Saves `cookie_preferences=analytics=yes|no&version=1` and returns (302) to `returnUrl`. That page, an error page included, shows, once (a session flash), the confirmation "You’ve accepted analytics cookies. You can change your cookie settings at any time." (or "rejected"). "change your cookie settings" links to `/cookies`, and a **Hide cookie message** button follows. The confirmation is `role="alert"` with `tabindex="-1"`, and `cookie-banner.js` moves focus to it.
- **The cookie (either way):** HttpOnly; no Domain attribute, so host-only; `Path=/`; `SameSite=Lax`; `Max-Age` one year; Secure wherever the session cookie is (`SESSION_COOKIE_SECURE`; off in the compose stack, on in CDP).

### Step 3 — Hide the confirmation `[IMPLEMENTED]`

- **Hide cookie message** is a link styled as a button, to the page's own URL. Without JavaScript it reloads the page, which the one-off flash leaves without the banner. With JavaScript it hides the banner in place.

### Step 4 — Later pages `[IMPLEMENTED]`

- With a saved choice for the current version, no banner shows. Accepted: consent `granted`, and GA cookies are kept. Rejected: consent `denied`, and GA cookies are removed on every page.
- **Cookie policy version:** `COOKIE_POLICY_VERSION` (`src/server/common/helpers/cookie-preferences.js`, currently `1`). A choice saved for any other version, or a value the service cannot read, counts as no choice. The next GET clears the cookie, and the banner asks again.

### Step 5 — View cookies `[BLOCKED: the Cookies page is BMD-1145]`

- **View cookies** goes to `/cookies` and saves nothing; the banner never shows there. The page's content, and changing the choice from it, wait for BMD-1145.

## Journey coverage

`test/specs/project-management/cookie-banner.spec.js` (page object `test/pages/cookie-banner.page.js`, fixture `cookieBannerPage`):

| AC   | Test                                                                                                 |
| ---- | ---------------------------------------------------------------------------------------------------- |
| AC1  | banner content, and the first Tab reaches Accept, before the skip link                               |
| AC2  | with no choice, GA cookies set beforehand are removed                                                |
| AC3  | once accepted, no banner on reload or another page, and GA cookies are kept                          |
| AC4  | Accept: not reloaded, confirmation focused, change-settings link, Hide, cookie value                 |
| AC5  | Reject: not reloaded, focused, GA cookies removed then and on the next page, cookie value kept       |
| AC6  | View cookies goes to `/cookies`, no banner, no cookie (the page's content is BMD-1145's)             |
| AC7  | Hide sets `hidden` on the banner without reloading the page, and keeps the choice                    |
| AC8  | covered with AC3                                                                                     |
| AC9  | a `version=0` choice is cleared, GA cookies removed, banner shown; a new Accept saves `version=1`    |
| AC10 | the cookie's domain (host-only), path, HttpOnly, SameSite, Secure (per protocol) and one-year expiry |
| AC11 | with JavaScript off, Accept and Hide work by reloading the page                                      |
| —    | signed in (completer), the banner asks on the projects page and stays there with the confirmation    |

`addAnalyticsCookies` sets GA cookies on the host and on each of its parent domains, and checks the browser holds them, before a test checks they are removed. On `localhost` (locally and in CI) there is no parent domain, so only a deployed environment's run (`RUN_MODE=e2e`) checks parent-domain removal in a browser; the frontend's unit tests run the removal under a multi-level hostname.

The consent passed to GTM and the CSP hashes are covered by the frontend's unit tests (`src/server/cookie-banner/cookie-banner.test.js`, `content-security-policy.test.js`), since GTM is off in the compose stack.
