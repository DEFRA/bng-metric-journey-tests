# Project Reports — Site Report Download User Flow

> **Removed by BMD-1141.** The Reports page (`/projects/{id}/reports`) and its navigation item are gone: the route is a 404, and the metric spreadsheet is downloaded from the project summary's Actions table instead. The site report PDF route (`/projects/{id}/report.pdf`) is still served, with no link to it; `project-reports.spec.js` now witnesses that the page and link are gone and that the PDF route still answers. The rest of this file describes the page as it was.

## Overview

The user opens the **Reports** page for a project from the left-hand unit-type navigation, reads what the site report contains, and downloads it as a PDF. The report is generated on demand by the backend from the project's stored PostGIS geometry.

Added by **BMD-984** (frontend PR#248, 2026-09-18; backend PR#297). Two routes, deliberately split: `/projects/{id}/reports` is an ordinary HTML page that describes the report, and `/projects/{id}/report.pdf` is the download itself. The page exists so there is room to say what the report contains before the user commits to a download, and so future reports have somewhere to live.

The **only** entry point is the `Reports` item in the unit-type navigation — added unconditionally and always last by `buildUnitTypeNavigation`, so it appears on every page built from that helper. Since BMD-849 (PR#514) **Project details** sits just before it. **Flags** (BMD-1137, PR#575) sits between Summary and Area habitats since BMD-1179 (PR#590), and only when the project has at least one flag. The project summary gained no download button of its own. See [`project-summary.flow.md`](project-summary.flow.md) and [`area-summary.flow.md`](area-summary.flow.md) Step 1 for the nav tables.

## Steps

### Step 1 — View the Reports page `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/reports`
- **Template:** `src/server/project-reports/index.njk`
- **Auth required:** Yes — active session + an **approved (status 3)** `bng completer` role (`requireBngCompleterRole` pre-method; redirects to `/auth/forbidden` otherwise)
- **Backend endpoint:** `GET /projects/{id}` via `fetchProjectOrThrow` (`src/server/common/helpers/fetch-project.js`)
- **Description:** Renders the wide two-column unit-type layout — a one-sixth navigation column (`appProjectNavigation`, label "Reports") and a five-sixths main column. The main column shows the project name as a `govuk-caption-l`, `<h1>Reports</h1>`, then an `<h2>Site report</h2>` with two paragraphs of body copy describing the contents ("the baseline and post-intervention habitats drawn on a map, the key figures, and every habitat parcel listed with its type, condition and area") and its freshness ("generated from your project as it is now, so download it again after making changes"). Below that sits a GOV.UK button, text **"Download site report (PDF)"**, `href` `/projects/{id}/report.pdf`, carrying a `data-testid="site-report-link"` attribute. It has no `download` attribute: the response's `content-disposition: attachment` saves the PDF, and an error page, such as the 429 "too many requests" page, still shows as a page (BMD-1203).

  Note the download control is a **`govukButton` rendered as an anchor**, not a `<button>` and not a plain link — a locator built with `getByRole('link')` finds it, one built with `getByRole('button')` does not. The stable hook is `data-testid="site-report-link"`.

  **The navigation landmark is named `"Reports"` on this page, not `"Project summary"`.** `appProjectNavigation` renders `<nav aria-label="{{ params.label }}">`, and `project-reports/index.njk` was the first template to pass anything other than `"Project summary"`; the Flags page (`"Flags"`, BMD-1137) and the project details page (its heading, BMD-849) now do too, while `project-summary/index.njk`, `common/templates/unit-type-page.njk` and `unit-summary-placeholder.njk` keep `"Project summary"`. So `UnitTypeSummaryPage`'s navigation locator — `getByRole('navigation', { name: 'Project summary' })` — **finds nothing here**, and this page cannot reuse that page object's nav helpers unchanged. Worth raising with the frontend team: it is the same project navigation on every page, so the landmark name changing is likely unintended, and it duplicates the `<h1>`.

  The project name falls back to `DEFAULT_PROJECT_NAME` (`'Project'`) when the fetched document carries no name.

- **Validation:** `id` path param must be a valid **uuidv4** (`Joi.string().guid({ version: 'uuidv4' })`) — note this is stricter than the plain `.uuid()` used by some sibling routes; a well-formed non-v4 UUID is a 400 here
- **On success:** Renders `project-reports/index` with `siteReportHref` and `navigationItems`
- **On error:**
  - **No baseline** (`hasBaselineData(project)` false) → **302 redirect to `/projects/{id}/project-summary`** (BMD-1043, frontend PR#352; it was the removed task list). The summary in turn redirects a project with no baseline to `/projects/{id}/upload-file?returnUrl=%2Fprojects%2F{id}%2Fproject-summary` (BMD-1076, frontend PR#396), so the user ends up on the upload-type page after two redirects. There is no "nothing to report yet" state here.
  - Project missing or not visible to the user → `Boom.notFound` (404)
  - Backend unreachable or non-2xx → `Boom.badGateway` (502)

---

### Step 2 — Download the site report PDF `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/report.pdf`
- **Template:** None — the response is PDF bytes, not a view
- **Auth required:** Yes — same session + approved `bng completer` rule as Step 1
- **Backend endpoint:** `GET /projects/{projectId}/report.pdf` (backend `src/routes/report.js`), called through `fetchSiteReport` (`src/server/common/services/report.js`)
- **Description:** The frontend does not render the report. It holds the session, the backend holds the geometry, so this route exists to turn one into the other: the session's bearer token goes out, the PDF bytes come back, and the browser is told to save rather than display them.

  **The frontend rewrites the filename.** The backend sends a `content-disposition` naming the file after the site (`{sanitised-site-name}-report.pdf`, non-`[a-zA-Z0-9-_ ]` characters replaced with `-`, capped at 80 chars, falling back to `bng-site` when nothing alphanumeric survives). The frontend **discards that header** and substitutes its own:

  ```
  content-disposition: attachment; filename="bng-site-report-{projectId}.pdf"
  ```

  This is deliberate — forwarding a header built from a user-supplied project name through a second service is the thing being avoided; the project id is inert and always safe to interpolate. **A test asserting the backend's site-derived filename against this route will fail.** Assert `bng-site-report-{projectId}.pdf` here, and the site-derived name only against the backend directly.

  **Backend query params are not forwarded.** The backend accepts `basemap` (`vector` | `raster`, default `vector`) and `layout` (default per `DEFAULT_LAYOUT`). The frontend route builds its URL without either, so every download through the journey is the backend's default. These are not reachable from the UI.

  `fetchSiteReport` passes `json: false` to `backendRequest` — load-bearing, because `wreck-client.js` defaults `json: true`, which would have Wreck try to parse the PDF as JSON and throw on the first byte.

- **Validation:** `id` path param must be a valid **uuidv4**, as Step 1
- **On success:** `200` with `content-type: application/pdf` and the `content-disposition` above; body is the PDF buffer
- **On error:**
  - Backend `404` → `Boom.notFound` ("Project not found"). The backend returns 404 **both** for a project the user cannot see **and** for a project with no baseline to report on — the two are indistinguishable from the frontend. The Reports page only offers this link once a baseline exists, so reaching either case means a hand-typed URL.
  - Backend unreachable, non-2xx, or a 2xx with an empty body → `Boom.badGateway` ("Failed to generate the site report")
  - **Expired, unrefreshable session** → `fetchSiteReport` deliberately **rethrows** rather than returning a status, so the global error handler can redirect to `/auth/session-expired` instead of the user seeing a generic 502. See [`../authentication/session-expired.flow.md`](../authentication/session-expired.flow.md).

---

## Testing notes

Covered in [`project-reports.spec.js`](../../specs/project-management/project-reports.spec.js), on the shared baseline project (no upload of its own): page content and the landmark name, the Reports nav item from the summary, a real PDF download under the frontend's id-based filename, the no-baseline redirect, role enforcement on both routes and unauthenticated access. Cross-user access to the PDF rides along in `project-summary.spec.js` ("Project summary — cross-user visibility"); a dead session on the PDF route is in `test/specs/resilience/session-expiry.spec.js`.

The download needs Playwright's `waitForEvent('download')` rather than a navigation assertion — the response is an attachment, so the page does not navigate.
