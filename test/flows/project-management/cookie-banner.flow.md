# Cookie Banner User Flow

## Overview

Every page of the service except the Cookies page shows the GOV.UK cookie banner until the user accepts or rejects analytics cookies. The choice is saved in the `cookie_preferences` cookie and passed to Google Tag Manager as consent. Without an accepted choice, any Google Analytics cookies are removed. The banner is the same whether or not the user is signed in.

Added by **BMD-568** (frontend PR#611). The Cookies page (`/cookies`) and the footer's Cookies link are **BMD-1145** (frontend PR#625).

## Steps

### Step 1 — The banner asks for a choice `[IMPLEMENTED]`

- **Shown on:** every page rendered from `layouts/page.njk`, error pages included, **except** `/cookies`, while there is no saved choice for the current cookie policy version
- **Template:** `src/server/common/templates/partials/cookie-banner.njk` (the GOV.UK `govukCookieBanner` macro, in the `bodyStart` block, before the skip link), built by `buildCookieBanner` (`src/server/common/helpers/cookie-banner.js`)
- **Auth required:** No
- **Description:** A region named **"Cookies on Calculate biodiversity net gain"** with that `<h2>`, the text "We use some essential cookies to make this service work." and "We’d also like to use analytics cookies so we can understand how you use the service and make improvements.", the buttons **Accept analytics cookies** and **Reject analytics cookies**, and a **View cookies** link to `/cookies`. The buttons sit in a form (`appForm`, with the CSRF token) that posts the choice and the page's own URL (`returnUrl`).
- **Analytics:** GTM's consent default is `analytics_storage: 'denied'`. An inline script, allowed by a CSP hash, removes every cookie named or prefixed `_ga` or `_gid`, on the host and each parent domain. GTM loads only where `ENVIRONMENT` is a non-prod CDP environment or `local`. It is **off in the journey-test compose stack** (`NODE_ENV=production`, no `ENVIRONMENT`), so the consent itself is checked only by the frontend's unit tests.

### Step 2 — Accept or Reject `[IMPLEMENTED]`

- **Route:** `POST /cookies/banner` (`src/server/cookie-banner/`)
- **Payload:** `analytics` = `yes` | `no`, `returnUrl`, `crumb`. Without the crumb it gets a 403. A `returnUrl` outside the service returns to `/`. Any other `analytics` value saves nothing and returns to the page.
- **With JavaScript:** `cookie-banner.js` posts the choice with `fetch` and `Accept: application/json`, gets `200 {"saved":true,"analytics":"yes|no"}`, and stays on the page, so nothing typed into it is lost. It hides the question, shows the confirmation for the choice (rendered hidden alongside it), and moves focus to it. Accept sends GTM `consent update` with `analytics_storage: 'granted'`. Reject removes any GA cookies, on the host and each parent domain. If the save fails, the form posts as it would without JavaScript.
- **Without JavaScript:** Saves `cookie_preferences=analytics=yes|no&version=1` and redirects (302) to `returnUrl`. That page shows the confirmation once (a session flash): "You’ve accepted analytics cookies. You can change your cookie settings at any time." (or "rejected"). "change your cookie settings" links to `/cookies`, followed by a **Hide cookie message** button. The confirmation is `role="alert"` with `tabindex="-1"`.
- **The cookie (either way):** HttpOnly; no Domain attribute, so host-only; `Path=/`; `SameSite=Lax`; one-year lifetime; Secure wherever the session cookie is (`SESSION_COOKIE_SECURE`: off in the compose stack, on in CDP).

### Step 3 — Hide the confirmation `[IMPLEMENTED]`

- **Hide cookie message** is a link styled as a button, pointing at the page's own URL. With JavaScript it hides the banner in place. Without JavaScript it reloads the page, which no longer shows the banner because the flash has been used.

### Step 4 — Later pages `[IMPLEMENTED]`

- With a saved choice for the current version, no banner shows. Accepted: consent `granted`, and GA cookies are kept. Rejected: consent `denied`, and GA cookies are removed on every page.
- **Cookie policy version:** `COOKIE_POLICY_VERSION` (`src/server/common/helpers/cookie-preferences.js`, currently `1`). A choice saved for any other version, or a value the service cannot read, counts as no choice. The next GET clears the cookie and the banner asks again.
- **Expiry:** once the one-year cookie expires the browser drops it, which leaves the Step 1 state.

### Step 5 — View cookies `[IMPLEMENTED]`

- **View cookies** goes to `/cookies` and saves nothing. The banner never shows there. Changing the choice on that page (BMD-1145) saves the same `cookie_preferences` cookie.

### Step 6 — Change the choice on the Cookies page `[IMPLEMENTED]`

- **Reached from:** the footer's **Cookies** link (between Privacy and Accessibility statement, same tab), **View cookies**, or **change your cookie settings**. Public route, `GET /cookies` (`src/server/cookies/`, BMD-1145, frontend PR#625).
- **Page:** content as Cookies-BNG.docx: Essential cookies table (session, crumb, cookie_preferences), Google Analytics table (`_ga`, `_ga_*`; no `_gid`), and a form asking **Do you want to accept analytics cookies?** (Yes / No) with **Save cookie settings**. The saved choice for the current policy version is pre-selected; otherwise neither is.
- **Return URL:** a same-host `Referer` naming another page of the service is carried in a hidden `returnUrl` field.
- **Save (`POST /cookies`):** saves `cookie_preferences=analytics=yes|no&version=1` (the same cookie as the banner) and redirects (302) to `/cookies`. That page shows a one-off (session flash) success banner, "Success" / "You’ve set your cookie preferences.", with **Go back to the page you were looking at** linking to `returnUrl` when there is one. The page has no JavaScript of its own, so this is the same with JavaScript on or off.
- **No choice:** 400, the page again with "There is a problem" and "Select yes if you want to accept analytics cookies" (summary link to `#analytics`, and inline), a title prefixed "Error: ", and nothing saved.

## Journey coverage

`test/specs/project-management/cookie-banner.spec.js` (page objects `test/pages/cookie-banner.page.js` and `test/pages/cookies.page.js`, fixtures `cookieBannerPage` and `cookiesPage`). Every test runs signed in, on `/project-name`.

| AC        | Test                                                                                                                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC1, AC2  | banner above the skip link with its wording and View cookies link; GA cookies present before the load are removed; no choice saved                                                                  |
| AC4, AC10 | Accept: no reload, confirmation focused, change-settings link, Hide; cookie host-only, HttpOnly, `SameSite=Lax`, one year, version 1                                                                |
| AC3, AC8  | (in the Accept test) no banner on reload or on another page                                                                                                                                         |
| AC5       | Reject: no reload, confirmation focused, existing GA cookies removed, `analytics=no`; still none after a reload                                                                                     |
| AC6       | View cookies opens `/cookies` with no banner and no choice saved                                                                                                                                    |
| AC7       | Hide removes the banner without a reload; the choice is unchanged                                                                                                                                   |
| AC9       | a `version=0` choice is cleared and GA cookies removed; the banner asks again; a new Accept saves `version=1`                                                                                       |
| AC11      | with JavaScript off, Accept posts the form and the page returns with the confirmation; Hide reloads without the banner                                                                              |
| BMD-1145  | Cookies footer link → `/cookies` (same tab) with the banner's Accept pre-selected; saving No removes GA cookies, shows the success banner, and Go back returns to the referring page with no banner |

Not covered here:

- **GA running, and consent passed to GTM (AC2, AC3):** GTM is off in the compose stack. These are covered by the frontend's unit tests (`src/server/cookie-banner/cookie-banner.test.js`, `src/client/javascripts/cookie-banner.test.js`, `content-security-policy.test.js`).
- **Secure in production (AC10):** the stack runs over http. Covered by `src/server/common/helpers/cookie-preferences.test.js`.
- **Expiry (AC8):** the browser drops the one-year cookie; the lifetime is checked by the Accept test and `cookie-preferences.test.js`.
- **Cookies page (BMD-1145) content, pre-selection variants, the validation error and the no-link cases:** `src/server/cookies/controller.test.js` (real controller and template, no backend involved) and `accessibility.test.js`. The journey test covers the browser-sent `Referer` → `returnUrl` → Go back chain, which those tests only simulate.
