import { test, expect } from '@fixtures'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import {
  getRunAllUnitTypesPostInterventionProject,
  getRunAllUnitTypesProject,
  getServiceTemplateIncompleteEnhancementsProject
} from '@utils/run-projects.js'
import { SERVICE_TEMPLATE_ONLY } from '@utils/template-run.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'

const INTERVENTION = 'Intervention'
const UNITS_HECTARES = 'Units (hectares)'
const UNITS_KILOMETRES = 'Units (kilometres)'
const ROW_ORDER = ['Retained', 'Enhanced', 'Lost']
const NO_DATA = 'No data'
// "{units} ({size}{suffix})", as the baseline grids' Retained, Enhanced and
// Lost cells show it (BMD-1206): a real figure, not "No data", with its size
// read back for AC5.
const OUTCOME_FIGURE = /^\d+\.\d{2} \(([^)]+)\)$/u
// invalid-data-incomplete.gpkg Enhances each of its area habitats H001 to
// H006 whole, under the same ref. H004 to H006 have no proposed condition or
// strategic significance, so they are saved Incomplete: only their parents'
// enhanced and lost units cannot be worked out.
const INCOMPLETE_ENHANCEMENT_PARENTS = new Set(['H004', 'H005', 'H006'])

/**
 * The habitat's retained, enhanced and lost cells on its baseline grid, by
 * the outcome table's row labels.
 */
async function gridOutcomes(grid, ref) {
  const row = await grid.rowValues(ref)
  return { Retained: row.retained, Enhanced: row.enhanced, Lost: row.lost }
}

/** The first habitat on a baseline grid, and its details page opened. */
async function openFirstHabitat(grid, detailsPage, projectId) {
  await grid.open(projectId)
  const [ref] = await grid.columnValues('ref')
  const outcomes = await gridOutcomes(grid, ref)
  await grid.refLink(ref).click()
  await expect(detailsPage.outcomeTable).toBeVisible()
  return { ref, outcomes }
}

// BMD-1205: each baseline habitat's details page shows what the
// post-intervention habitats keep, enhance and lose of it, as the import
// saved it (BMD-1083, BMD-1206): the same figures as the habitat's row on its
// baseline grid. A legacy upload names no parents, so it has none.
test.describe(
  'Baseline habitat details — Retained, Enhanced and Lost after a post-intervention upload (BMD-1205)',
  { tag: ['@habitat-details', '@regression', SERVICE_TEMPLATE_ONLY] },
  () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    const grids = [
      ['area habitat', 'areaBaselinePage', UNITS_HECTARES],
      ['hedgerow', 'hedgerowsBaselinePage', UNITS_KILOMETRES],
      ['watercourse', 'watercoursesBaselinePage', UNITS_KILOMETRES]
    ]

    for (const [name, gridFixture, heading] of grids) {
      test(`AC1–AC3: a ${name}'s table shows its grid row's figures, under ${heading}`, async ({
        browser,
        baselineHabitatDetailsPage,
        areaBaselinePage,
        hedgerowsBaselinePage,
        watercoursesBaselinePage
      }) => {
        const project = await getRunAllUnitTypesPostInterventionProject(browser)
        const gridPages = {
          areaBaselinePage,
          hedgerowsBaselinePage,
          watercoursesBaselinePage
        }

        const { ref, outcomes } = await openFirstHabitat(
          gridPages[gridFixture],
          baselineHabitatDetailsPage,
          project.id
        )
        const { order, values } = await baselineHabitatDetailsPage.outcomeRows()

        expect(await baselineHabitatDetailsPage.outcomeHeadings()).toEqual([
          INTERVENTION,
          heading
        ])
        expect(order).toEqual(ROW_ORDER)
        // Figures, not "No data": a habitat whose saved figures were missed
        // would show "No data" on both pages, and still match.
        for (const label of ROW_ORDER) {
          expect(values[label], `${ref} ${label}`).toMatch(OUTCOME_FIGURE)
        }
        expect(values, ref).toEqual(outcomes)
      })
    }

    // Each parent of an Incomplete enhancement shows "No data" before the
    // size the grid shows for its enhanced and lost units, unless that size
    // is zero; every other habitat on the grid, trees included, shows exactly
    // its grid row.
    test('AC5: enhanced and lost units show "No data", with their size, where an enhanced habitat is incomplete', async ({
      browser,
      areaBaselinePage,
      baselineHabitatDetailsPage,
      page
    }) => {
      const project =
        await getServiceTemplateIncompleteEnhancementsProject(browser)
      await areaBaselinePage.open(project.id)
      const refs = await areaBaselinePage.columnValues('ref')
      const rows = []
      for (const ref of refs) {
        rows.push({
          ref,
          href: await areaBaselinePage.refLink(ref).getAttribute('href'),
          outcomes: await gridOutcomes(areaBaselinePage, ref)
        })
      }

      expect(refs).toEqual(
        expect.arrayContaining([...INCOMPLETE_ENHANCEMENT_PARENTS])
      )

      for (const { ref, href, outcomes } of rows) {
        await page.goto(href)
        const { values } = await baselineHabitatDetailsPage.outcomeRows()

        if (!INCOMPLETE_ENHANCEMENT_PARENTS.has(ref)) {
          expect(values, ref).toEqual(outcomes)
          continue
        }
        expect(values.Retained, `${ref} Retained`).toBe(outcomes.Retained)
        for (const label of ['Enhanced', 'Lost']) {
          expect(outcomes[label], `${ref} ${label} on the grid`).toMatch(
            OUTCOME_FIGURE
          )
          const [, size] = OUTCOME_FIGURE.exec(outcomes[label])
          // A share of no size has no units to hide, so its zero is shown: a
          // habitat enhanced whole loses nothing.
          const expected =
            Number.parseFloat(size) === 0
              ? outcomes[label]
              : `${NO_DATA} (${size})`
          expect(values[label], `${ref} ${label}`).toBe(expected)
        }
        // Each is enhanced whole, so its Enhanced units are always hidden.
        expect(values.Enhanced, `${ref} Enhanced`).toMatch(/^No data \(/u)
      }
    })
  }
)

test.describe(
  'Baseline habitat details — Retained, Enhanced and Lost with no post-intervention data (BMD-1205)',
  { tag: ['@habitat-details', '@regression'] },
  () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    test('AC4: each unit type shows the table with a single "No data" in every row', async ({
      browser,
      areaBaselinePage,
      hedgerowsBaselinePage,
      watercoursesBaselinePage,
      baselineHabitatDetailsPage
    }) => {
      const project = await getRunAllUnitTypesProject(browser)
      const grids = [
        [areaBaselinePage, UNITS_HECTARES],
        [hedgerowsBaselinePage, UNITS_KILOMETRES],
        [watercoursesBaselinePage, UNITS_KILOMETRES]
      ]

      for (const [grid, heading] of grids) {
        await openFirstHabitat(grid, baselineHabitatDetailsPage, project.id)
        const { order, values } = await baselineHabitatDetailsPage.outcomeRows()

        expect(await baselineHabitatDetailsPage.outcomeHeadings()).toEqual([
          INTERVENTION,
          heading
        ])
        expect(order).toEqual(ROW_ORDER)
        expect(Object.values(values)).toEqual([NO_DATA, NO_DATA, NO_DATA])
      }
    })

    // The table is drawn on the server from what is saved, so the changed
    // values have to reach it: submitted with a blank reference, which is
    // refused, the page is drawn again with them unsaved, and the shared
    // project is left as it was. Only a project with no post-intervention
    // data can be edited (BMD-1194), so every row stays "No data".
    test('AC8: changed values submitted and shown again leave every row "No data"', async ({
      browser,
      areaBaselinePage,
      baselineHabitatDetailsPage
    }) => {
      const project = await getRunAllUnitTypesProject(browser)
      await openFirstHabitat(
        areaBaselinePage,
        baselineHabitatDetailsPage,
        project.id
      )

      const condition =
        await baselineHabitatDetailsPage.selectDifferentCondition()
      await baselineHabitatDetailsPage.habitatReferenceInput.fill('')
      await baselineHabitatDetailsPage.saveButton.click()

      await expect(baselineHabitatDetailsPage.errorSummary).toBeVisible()
      await expect(baselineHabitatDetailsPage.conditionSelect).toHaveValue(
        condition
      )
      const { values } = await baselineHabitatDetailsPage.outcomeRows()
      expect(Object.values(values)).toEqual([NO_DATA, NO_DATA, NO_DATA])
    })
  }
)
