import { test, expect } from '@fixtures'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'

test.describe('project-management', { tag: '@project-management' }, () => {
  // ─── Happy path ─────────────────────────────────────────────────────────────

  test.describe(
    'Create project — happy path',
    { tag: ['@smoke', '@happy-path'] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test(
        'valid name creates project and redirects to dashboard with project listed',
        { tag: '@cross-browser' },
        async ({ createProjectFlow, projectDashboardPage, page }) => {
          const projectName = `Test project ${Date.now()}`

          await createProjectFlow.createProject(projectName)

          await expect(page).toHaveURL(/\/manage-projects/)
          await expect(
            projectDashboardPage.projectLink(projectName)
          ).toBeVisible()
          await expect(
            projectDashboardPage.projectLink(projectName)
          ).toHaveAttribute('href', /^\/projects\/[0-9a-f-]+\/project-summary$/)

          const projectRow = page
            .getByTestId('projects-table')
            .getByRole('row')
            .filter({ hasText: projectName })

          await expect(projectRow.getByRole('cell').nth(1)).toContainText(
            /\d{1,2} \w+ \d{4} at \d{1,2}:\d{2}(am|pm)/
          )
          await expect(projectRow.getByRole('cell').nth(2)).toContainText(
            /\d{1,2} \w+ \d{4}/
          )
        }
      )
    }
  )
})
