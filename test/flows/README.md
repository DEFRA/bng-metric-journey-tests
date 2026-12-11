# Flows

Flows encapsulate **multi-step user journeys** that span more than one page. They sit between specs and page objects in the layering hierarchy.

## What belongs here

- A sequence of page interactions that constitutes a complete or partial user journey (e.g. "start a project", "upload a baseline file", "sign in and reach the dashboard").
- Any logic that orchestrates page objects in sequence.
- Helper assertions that validate the state of a journey at a checkpoint.

## What does NOT belong here

- Single-page interactions (those belong in the page object).
- Test assertions that are specific to a single test case (those belong in the spec).
- Direct Playwright `page.*` calls — use page object methods instead.

## File naming

Most flows have two files; some add an optional third:

| File                                         | Purpose                                                                                               |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `test/flows/<domain>/<journey-name>.flow.md` | Living doc — step-by-step description with status markers; updated by `/analyse-user-flow`            |
| `test/flows/<domain>/<journey-name>.flow.js` | JavaScript flow class — orchestrates page objects for that journey                                    |
| `test/flows/<domain>/<journey-name>.ac.md`   | AC-coverage matrix (optional companion) — maps acceptance criteria to specs; not consumed by commands |

## Keeping flow docs up to date

After pulling the latest changes to `../bng-metric-frontend` or `../bng-metric-backend`, run:

```
/analyse-user-flow <flow-name>
```

This reads the current source and updates (or creates) the `.flow.md` file with accurate `[IMPLEMENTED]`, `[PLANNED]`, and `[BLOCKED]` markers. The `.flow.md` is the contract used by `/discover-journey-tests` and `/verify-integration-coverage` — keep it current.

For the periodic coverage sweep — which flows to run `/discover-journey-tests` on together, and when each group was last done — see [`discovery-rotation.md`](discovery-rotation.md).

## Status markers (journey flow docs)

When documenting a journey's steps, use these markers in the flow doc:

| Marker              | Meaning                                             |
| ------------------- | --------------------------------------------------- |
| `[IMPLEMENTED]`     | Route/feature live in frontend; test can be written |
| `[BLOCKED: reason]` | Feature in frontend but E2E blocked — reason stated |
| `[PLANNED]`         | Not yet implemented in frontend                     |

**Maintenance rule:** Update the marker in the flow doc _before_ touching test code.

---

## Example flow doc skeleton

```markdown
# Create Project User Flow

## Overview

The user creates a new project by entering a project name. On success they are returned to the project dashboard where the new project appears.

## Steps

### Step 1 — View project name form `[IMPLEMENTED]`

- **Route:** `GET /define-project-name`
- **Template:** `src/server/define-project-name/index.njk`
- **Auth required:** Yes
- **Backend endpoint:** None
- **Description:** User navigates to the form to enter a new project name.
- **Validation:** None (display-only)
- **On success:** Renders the form
- **On error:** N/A

### Step 2 — Submit project name `[IMPLEMENTED]`

- **Route:** `POST /define-project-name`
- **Template:** `src/server/define-project-name/index.njk`
- **Auth required:** Yes
- **Backend endpoint:** `POST /projects/new`
- **Description:** User submits the project name form.
- **Validation:** Project name required; max 1,000 characters; no control characters or Unicode surrogates
- **On success:** Redirects to `/project-dashboard`
- **On error:** Re-renders form with GOV.UK error summary and inline field error
```

---

## Example flow class skeleton

```javascript
// test/flows/project-management/create-project.flow.js
import { DefineProjectNamePage } from '@pages/define-project-name.page.js'

export class CreateProjectFlow {
  constructor(page) {
    this.page = page
    this.defineProjectNamePage = new DefineProjectNamePage(page)
  }

  async createProject(name) {
    await this.defineProjectNamePage.open()
    await this.defineProjectNamePage.enterProjectName(name)
    await this.defineProjectNamePage.submit()
  }
}
```

---

## Journey Status

| Journey                                                  | Flow doc                                                         | Flow class                                                       | Status           |
| -------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------- |
| project-management / create-project                      | `project-management/create-project.flow.md`                      | `project-management/create-project.flow.js`                      | `[IMPLEMENTED]`  |
| project-management / project-dashboard                   | `project-management/project-dashboard.flow.md`                   | —                                                                | `[IMPLEMENTED]`  |
| project-management / change-project-name                 | `project-management/change-project-name.flow.md`                 | —                                                                | `[IMPLEMENTED]`  |
| project-management / project-details                     | `project-management/project-details.flow.md`                     | —                                                                | `[IMPLEMENTED]`  |
| project-management / project-summary                     | `project-management/project-summary.flow.md`                     | —                                                                | `[IMPLEMENTED]`§ |
| project-management / area-summary                        | `project-management/area-summary.flow.md`                        | —                                                                | `[IMPLEMENTED]`¶ |
| project-management / area-baseline                       | `project-management/area-baseline.flow.md`                       | —                                                                | `[IMPLEMENTED]`¶ |
| project-management / hedgerows-summary                   | `project-management/hedgerows-summary.flow.md`                   | —                                                                | `[IMPLEMENTED]`¶ |
| project-management / watercourses-summary                | `project-management/watercourses-summary.flow.md`                | —                                                                | `[IMPLEMENTED]`¶ |
| project-management / area-post-intervention              | `project-management/area-post-intervention.flow.md`              | —                                                                | `[IMPLEMENTED]`  |
| project-management / area-trading-summary                | `project-management/area-trading-summary.flow.md`                | —                                                                | `[IMPLEMENTED]`  |
| project-management / hedgerows-baseline                  | `project-management/hedgerows-baseline.flow.md`                  | —                                                                | `[IMPLEMENTED]`  |
| project-management / hedgerows-post-intervention         | `project-management/hedgerows-post-intervention.flow.md`         | —                                                                | `[IMPLEMENTED]`  |
| project-management / hedgerows-trading-summary           | `project-management/hedgerows-trading-summary.flow.md`           | —                                                                | `[IMPLEMENTED]`  |
| project-management / watercourses-baseline               | `project-management/watercourses-baseline.flow.md`               | —                                                                | `[IMPLEMENTED]`  |
| project-management / watercourses-post-intervention      | `project-management/watercourses-post-intervention.flow.md`      | —                                                                | `[IMPLEMENTED]`  |
| project-management / watercourses-trading-summary        | `project-management/watercourses-trading-summary.flow.md`        | —                                                                | `[IMPLEMENTED]`  |
| project-management / project-reports                     | `project-management/project-reports.flow.md`                     | —                                                                | `[IMPLEMENTED]`ᵃ |
| project-management / flags                               | `project-management/flags.flow.md`                               | —                                                                | `[IMPLEMENTED]`  |
| project-management / cookie-banner                       | `project-management/cookie-banner.flow.md`                       | —                                                                | `[IMPLEMENTED]`  |
| authentication / defra-id-login                          | `authentication/defra-id-login.flow.md`                          | `authentication/defra-id-login.flow.js`                          | `[IMPLEMENTED]`  |
| authentication / sign-out                                | `authentication/sign-out.flow.md`                                | —                                                                | `[IMPLEMENTED]`  |
| authentication / access-denied                           | `authentication/access-denied.flow.md`                           | —                                                                | `[IMPLEMENTED]`  |
| authentication / session-expired                         | `authentication/session-expired.flow.md`                         | —                                                                | `[IMPLEMENTED]`* |
| upload-file / choose-upload-type                         | `upload-file/choose-upload-type.flow.md`                         | —                                                                | `[IMPLEMENTED]`‡ |
| upload-baseline / upload-baseline-file                   | `upload-baseline/upload-baseline-file.flow.md`                   | `upload-baseline/upload-baseline-file.flow.js`                   | `[IMPLEMENTED]`  |
| upload-post-intervention / upload-post-intervention-file | `upload-post-intervention/upload-post-intervention-file.flow.md` | `upload-post-intervention/upload-post-intervention-file.flow.js` | `[IMPLEMENTED]`  |
| habitat-details / habitat-details                        | `habitat-details/habitat-details.flow.md`                        | —                                                                | `[IMPLEMENTED]`  |
| habitat-details / post-intervention-habitat-details      | `habitat-details/post-intervention-habitat-details.flow.md`      | —                                                                | `[IMPLEMENTED]`  |
| happy-path / capture-happy-path                          | `happy-path/capture-happy-path.flow.md`                          | — (screenshots spec)                                             | `[IMPLEMENTED]`† |
| resilience / downstream-failures                         | `resilience/downstream-failures.flow.md`                         | —                                                                | `[IMPLEMENTED]`  |

\* Session-expired's page render is covered in the main suite (`session-expired.spec.js`); its redirect trigger (expired tokens that can't be renewed) only in the resilience suite (`resilience/session-expiry.spec.js`), which can expire a throwaway session.
† Not a regression journey — a local-only UCD screenshot export run via `npm run screenshots` (`playwright.screenshots.config.js`), excluded from `test:local`/`test:github`/`test:e2e`.
§ Added by BMD-870 (frontend PR#219, 2026-08-14), extended by BMD-852 (PR#227, 2026-08-18). `GET /projects/{id}/project-summary` is the landing page for **every project** since BMD-1043 (frontend PR#352, 2026-10-06) — reached from every dashboard row link and from every successful upload, baseline or post-intervention. BMD-1043 also removed the project task list and both habitat lists (their flow docs and specs went with them), and made a project with no baseline render the summary with an upload prompt instead of being redirected; BMD-1076 (frontend PR#396, 2026-10-16) reverted that, and a project with no baseline is now redirected to the upload-type page (`/projects/{id}/upload-file`). BMD-852 added the post-intervention variant (backend-supplied net unit/percentage change, green `Met` tag at the 10% target) and widened the guard so a project with both documents renders here rather than redirecting to the task list. The ticket records it as replacing the task list ("to be deprecated in due course") and the habitat list's summary section. The area/hedgerow/watercourse drill-downs, trading rules and the project-details clickthrough are `[PLANNED]` (separate tickets). Covered by `test/specs/project-management/project-summary.spec.js` (domain tag `@project-management`); the backend-failure 502 path is covered in `test/specs/resilience/postgres-outage.spec.js` ("project summary"), and the dashboard link for a both-documents project is asserted in `test/specs/upload-post-intervention/upload-post-intervention.spec.js`, which already pays for both uploads.

¶ The unit-type drill-down pages, added 2026-08-25 → 08-28 and documented by `/analyse-user-flow` on 2026-09-01. **BMD-854** (frontend PR#237) built the shared scaffolding — the `unit-type-page.njk` layout, the left-hand unit-type navigation, the `appTargetsSummary` macro and the placeholder controller — and turned the project summary's nav items and section headings into real links. **BMD-857** (PR#244) added `area-baseline`, the only baseline detail page and the only linked baseline tile. **BMD-855/BMD-919** (PR#249) built the real hedgerows page but **left `watercourses-summary` on the placeholder controller**, so the two linear unit types are not symmetrical — `/hedgerows-summary` renders results and targets, `/watercourses-summary` renders an "under construction" line. All four share one guard (`hasBaselineData` → 302 to `/projects/{id}/project-summary` since BMD-1043; it was the task list) and one auth rule (session + approved `bng completer`). All four gained journey coverage on 2026-09-01 — `area-summary` (7 tests), `area-baseline` (4), `hedgerows-summary` (5) and `watercourses-summary` (4). The watercourses page was still a placeholder that day; **BMD-856/BMD-921 (frontend PR#250) shipped the real page hours later**, and the placeholder tests failed on the next CI run exactly as they were written to — the spec and flow doc were rewritten the same day. Their projects come from `@utils/summary-projects.js`, whose module-scope cache is shared across spec files in a worker, so all four specs together cost no upload beyond the ones `project-summary.spec.js` already paid for. The pages share `UnitTypeSummaryPage` (`test/pages/unit-type-summary.page.js`), so each spec asserts only what differs from the area summary. Note the shared `appUnitTypeSummary` macro renders its `<h2>` **only** when `headingHref` is supplied — the project summary supplies one, these pages do not, so a section locator keyed to the heading does not transfer between them.

ᵃ Added by **BMD-984** (frontend PR#248, backend PR#297, 2026-09-18), documented by `/analyse-user-flow` on 2026-09-23. Two routes: `GET /projects/{id}/reports` (an HTML page describing the site report) and `GET /projects/{id}/report.pdf` (the download, streamed from the backend). The **only** entry point is the `Reports` item that BMD-984 appended to `buildUnitTypeNavigation` — unconditional, not habitat-gated, and always last, so it now appears on every unit-type page and widens their nav item lists. **There is no journey coverage for either route yet** — both are `[IMPLEMENTED]` and reachable, and nothing in `test/specs/` visits them. Two traps for whoever writes that coverage: the frontend **discards** the backend's site-derived `content-disposition` filename and substitutes `bng-site-report-{projectId}.pdf`, and the download control is a `govukButton` rendered as an anchor (`getByRole('link')`, or the `data-testid="site-report-link"` hook — not `getByRole('button')`).

‡ Added by BMD-850 (frontend PR#207, 2026-08-11). The `GET`/`POST /projects/{id}/upload-file` selection page is the shared entry point to **both** upload journeys — the project summary and every unit-type page link here (since BMD-1043; the task list and habitat lists that did so were removed) rather than to a type-specific upload form. Covered by `test/specs/upload-file/upload-file.spec.js` (domain tag `@upload-file`); the backend-failure 502 path is an unconditional skip placeholder pending a fault-injection hook.
