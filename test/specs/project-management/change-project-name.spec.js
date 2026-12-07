import { test, expect } from '@fixtures'
import { projectIdFromHref } from '@utils/project-helpers.js'
import { noBaselineSummaryRedirectHref } from '@utils/upload-file-navigation.js'
import { STORAGE_STATE, NO_ROLE_STORAGE_STATE, skipInE2e } from '@utils/env.js'

const HTTP_BAD_REQUEST = 400
const HTTP_NOT_FOUND = 404
const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'

async function setupProject(createProjectFlow, projectDashboardPage) {
  const name = `Change name test ${Date.now()}`
  await createProjectFlow.createProject(name)
  const href = await projectDashboardPage.projectLink(name).getAttribute('href')
  const id = projectIdFromHref(href)
  return { id, name }
}

test.describe('project-management', { tag: '@project-management' }, () => {
  // ─── Form display ────────────────────────────────────────────────────────────

  test.describe('Change project name — form display', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    test(
      'form renders pre-populated with existing project name',
      { tag: ['@smoke', '@happy-path'] },
      async ({
        createProjectFlow,
        projectDashboardPage,
        changeProjectNamePage,
        page
      }) => {
        const { id, name } = await setupProject(
          createProjectFlow,
          projectDashboardPage
        )

        await changeProjectNamePage.open(id)

        await expect(page).toHaveTitle('Project Name - Biodiversity Net Gain')
        await expect(changeProjectNamePage.nameInput).toBeVisible()
        await expect(changeProjectNamePage.nameInput).toHaveValue(name)
        await expect(changeProjectNamePage.nameHint).toBeVisible()
        await expect(changeProjectNamePage.backLink).toBeVisible()
        await expect(changeProjectNamePage.saveAndContinueButton).toBeVisible()
      }
    )
  })

  // ─── Validation ──────────────────────────────────────────────────────────────

  test.describe('Change project name — validation', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    test(
      'submitting empty name shows "Enter a project name" error',
      { tag: '@smoke' },
      async ({
        createProjectFlow,
        projectDashboardPage,
        changeProjectNamePage,
        page
      }) => {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage
        )
        await changeProjectNamePage.open(id)
        await changeProjectNamePage.enterName('')
        await changeProjectNamePage.submit()

        await expect(page).toHaveTitle(
          'Error: Project Name - Biodiversity Net Gain'
        )
        await expect(page).toHaveURL(new RegExp(`/change-project-name/${id}`))
        await changeProjectNamePage.assertNameError('Enter a project name')
      }
    )

    // The other name rules (whitespace-only, over 1000 characters, control
    // characters) are witnessed in define-project-name.spec.js. Both forms
    // validate with the same `projectNameSchema`
    // (frontend common/helpers/project-name.js), and this route's failAction
    // renders whichever message Joi returns, so the test above is what proves
    // this form is wired to the schema; re-running each rule here would test
    // the schema again, not this page.
  })

  // ─── Happy path ──────────────────────────────────────────────────────────────

  test.describe(
    'Change project name — happy path',
    { tag: ['@smoke', '@happy-path'] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test(
        'valid name updates project and redirects to the project summary',
        { tag: '@cross-browser' },
        async ({
          createProjectFlow,
          projectDashboardPage,
          changeProjectNamePage,
          page
        }) => {
          const { id } = await setupProject(
            createProjectFlow,
            projectDashboardPage
          )
          const newName = `Renamed project ${Date.now()}`

          await changeProjectNamePage.open(id)
          await changeProjectNamePage.enterName(newName)
          await changeProjectNamePage.submit()

          // BMD-1076: the summary passes a project with no baseline straight on
          // to the upload-type page, whose caption carries the new name.
          await expect(page).toHaveURL(noBaselineSummaryRedirectHref(id))
          await expect(page.getByText(newName)).toBeVisible()

          await projectDashboardPage.open()
          const projectRow = page
            .getByTestId('projects-table')
            .getByRole('row')
            .filter({ hasText: newName })
          await expect(projectRow.getByRole('cell').nth(1)).toContainText(
            /\d{1,2} \w+ \d{4} at \d{1,2}:\d{2}(am|pm)/
          )
        }
      )
    }
  )

  // ─── Back link ───────────────────────────────────────────────────────────────

  test.describe(
    'Change project name — back link',
    { tag: ['@regression', '@happy-path'] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('clicking "Back" navigates to the project summary', async ({
        createProjectFlow,
        projectDashboardPage,
        changeProjectNamePage,
        page
      }) => {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage
        )
        await changeProjectNamePage.open(id)
        await changeProjectNamePage.backLink.click()

        await expect(page).toHaveURL(noBaselineSummaryRedirectHref(id))
      })
    }
  )

  // ─── Role enforcement ────────────────────────────────────────────────────────

  test.describe(
    'Change project name — role enforcement',
    { tag: '@smoke' },
    () => {
      test.use({ storageState: NO_ROLE_STORAGE_STATE })
      test.skip(skipInE2e(NO_ROLE_STORAGE_STATE), E2E_SKIP_REASON)

      test('authenticated user without bng completer role is redirected to /auth/forbidden', async ({
        page
      }) => {
        await page.goto(
          '/change-project-name/00000000-0000-0000-0000-000000000000'
        )

        await expect(page).toHaveURL(/\/auth\/forbidden/)
      })
    }
  )

  // ─── Unauthenticated access ──────────────────────────────────────────────────

  test.describe('Change project name — unauthenticated access', () => {
    test(
      'GET /change-project-name/{id} redirects to access denied',
      { tag: '@smoke' },
      async ({ page }) => {
        await page.goto(
          '/change-project-name/00000000-0000-0000-0000-000000000000'
        )

        await expect(page).not.toHaveURL(/\/change-project-name/)
        await expect(page).toHaveURL(/\/auth\/forbidden$/)
      }
    )
  })

  // ─── Route parameter validation ──────────────────────────────────────────────

  test.describe(
    'Change project name — route parameter validation',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('non-UUID id path param returns 400', async ({ page }) => {
        const response = await page.goto('/change-project-name/not-a-uuid')

        expect(response.status()).toBe(HTTP_BAD_REQUEST)
      })
    }
  )

  // ─── Project not found ───────────────────────────────────────────────────────

  test.describe(
    'Change project name — project not found',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('valid but unknown project UUID shows an error page, not the form', async ({
        changeProjectNamePage,
        page
      }) => {
        // Unlike the task list route, this handler has no graceful 404 render.
        // Wreck throws a Boom carrying the backend's 404, which propagates
        // uncaught from the handler, so the user gets a 404 error page.
        const response = await page.goto(
          '/change-project-name/00000000-0000-0000-0000-000000000000'
        )

        expect(response.status()).toBe(HTTP_NOT_FOUND)
        await expect(changeProjectNamePage.nameInput).not.toBeVisible()
      })
    }
  )
})
