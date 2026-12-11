import { test, expect } from '@fixtures'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import { describeRoleEnforcement } from '@utils/access-checks.js'
import { getRunBaselineProject } from '@utils/run-projects.js'
import { REPORTS } from '@utils/unit-type-labels.js'
import {
  expectedReportFilename,
  reportPdfPath
} from '@utils/report-navigation.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'

const HTTP_OK = 200
const HTTP_NOT_FOUND = 404
const PDF_MAGIC = '%PDF-'
const PDF_CONTENT_TYPE = 'application/pdf'
// Still linked from the navigation, so the navigation is the one asserted on.
const PROJECT_DETAILS_NAV_ITEM = 'Project details'
const PDF_MAGIC_LENGTH = PDF_MAGIC.length

// The report route validates `{id}` as a **uuidv4**, and Hapi runs route
// validation before the `pre` role gate — so the access-check helpers' all-zeros
// default (a valid UUID, but not v4-shaped) would 400 before the gate fires and
// the test would pass for the wrong reason. This id is v4-shaped and belongs to
// nobody.
const V4_PROJECT_ID = '00000000-0000-4000-8000-000000000000'

// BMD-1141 took the Reports page (BMD-984) and its navigation link out: the
// metric spreadsheet is downloaded from the project summary's Actions table.
// The site report PDF route is still served, with no link to it, so its
// response and role gate are still witnessed here, by its address.
//
// READ-ONLY: `getRunBaselineProject` is the baseline-only project of the
// template this run tests, shared with the other specs through
// @utils/run-projects.js, so in CI (one worker) this file costs no extra
// upload. Serial so the shared build happens once.
test.describe('project-management', { tag: '@project-management' }, () => {
  test.describe.configure({ mode: 'serial' })

  test.describe('Project reports — removed (BMD-1141)', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    let project
    test.beforeAll(async ({ browser }) => {
      project = await getRunBaselineProject(browser)
    })

    test(
      'the project summary navigation has no Reports link',
      { tag: '@regression' },
      async ({ projectSummaryPage }) => {
        await projectSummaryPage.open(project.id)

        // The page and its navigation first, so an error page, or a missing
        // or renamed navigation, cannot pass by matching nothing.
        await expect(projectSummaryPage.heading).toBeVisible()
        await expect(projectSummaryPage.navigation).toBeVisible()
        await expect(
          projectSummaryPage.navLink(PROJECT_DETAILS_NAV_ITEM)
        ).toBeVisible()
        await expect(projectSummaryPage.navLink(REPORTS)).toHaveCount(0)
      }
    )

    test(
      'the Reports page address is not found',
      { tag: '@regression' },
      async ({ page }) => {
        const response = await page.goto(`/projects/${project.id}/reports`)

        expect(response?.status()).toBe(HTTP_NOT_FOUND)
      }
    )
  })

  test.describe('Project reports — site report PDF route', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    let project
    test.beforeAll(async ({ browser }) => {
      project = await getRunBaselineProject(browser)
    })

    // Witness for the frontend's filename override reaching a real response.
    // `project-report/controller.js` deliberately DISCARDS the backend's
    // site-derived content-disposition and substitutes an id-based name, rather
    // than forwarding a header built from a user-supplied project name through a
    // second service. The backend integration test asserts the OPPOSITE name,
    // because it never goes through the frontend.
    test(
      'serves a real PDF named after the project id, not the site',
      { tag: '@regression' },
      async ({ page }) => {
        const response = await page.request.get(reportPdfPath(project.id))

        expect(response.status()).toBe(HTTP_OK)
        expect(response.headers()['content-type']).toBe(PDF_CONTENT_TYPE)
        expect(response.headers()['content-disposition']).toBe(
          `attachment; filename="${expectedReportFilename(project.id)}"`
        )
        // Real bytes, not an error page served with a PDF content type.
        const bytes = await response.body()
        expect(bytes.subarray(0, PDF_MAGIC_LENGTH).toString()).toBe(PDF_MAGIC)
      }
    )
  })

  // ─── Cross-user visibility and session lifecycle ────────────────────────────
  // The PDF route's cross-user check is in project-summary.spec.js, and a dead
  // session on it in test/specs/resilience/session-expiry.spec.js.

  describeRoleEnforcement('Project report PDF', 'report.pdf', {
    projectId: V4_PROJECT_ID
  })
})
