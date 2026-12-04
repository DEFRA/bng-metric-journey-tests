import { test, expect } from '@fixtures'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'

test.describe('upload-baseline', { tag: '@upload-baseline' }, () => {
  // ─── Page display (no session data) ──────────────────────────────────────────

  test.describe('Error file — page display', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    test(
      'navigating directly without session data shows the generic message and a Back link to the start',
      { tag: '@smoke' },
      async ({ errorFilePage }) => {
        await errorFilePage.open()

        await expect(errorFilePage.fileProblemHeading).toBeVisible()
        await expect(errorFilePage.noErrorsBody).toBeVisible()
        await expect(errorFilePage.backLink).toHaveAttribute('href', '/')
        // No problems, so nothing to fix and no upload page to go back to.
        await expect(errorFilePage.intro).toHaveCount(0)
        await expect(errorFilePage.sectionHeadings).toHaveCount(0)
      }
    )
  })

  // ─── Unauthenticated access ──────────────────────────────────────────────────

  test.describe('Error file — unauthenticated access', () => {
    test(
      'GET /error-file redirects to access denied',
      { tag: '@smoke' },
      async ({ page }) => {
        await page.goto('/error-file')

        await expect(page).not.toHaveURL(/\/error-file/)
        await expect(page).toHaveURL(/\/auth\/forbidden$/)
      }
    )
  })
})
