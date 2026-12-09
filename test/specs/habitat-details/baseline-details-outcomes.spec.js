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
// Lost cells show it (BMD-1206): its size, read back for AC5.
const OUTCOME_SIZE = /\(([^)]+)\)$/u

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
        expect(values, ref).toEqual(outcomes)
      })
    }

    // Three of the file's Enhanced area habitats are saved Incomplete, with
    // no units, so their parents' enhanced and lost units cannot be worked
    // out: those show "No data" before the size the grid shows.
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

      let withNoData = 0
      for (const { ref, href, outcomes } of rows) {
        await page.goto(href)
        const { values } = await baselineHabitatDetailsPage.outcomeRows()

        expect(values.Retained, ref).toBe(outcomes.Retained)
        if (values.Enhanced === outcomes.Enhanced) {
          expect(values.Lost, ref).toBe(outcomes.Lost)
          continue
        }
        withNoData += 1
        for (const label of ['Enhanced', 'Lost']) {
          const [, size] = OUTCOME_SIZE.exec(outcomes[label])
          expect(values[label], `${ref} ${label}`).toBe(`${NO_DATA} (${size})`)
        }
      }
      expect(withNoData).toBeGreaterThan(0)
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

    // The table is drawn from what is saved, not recalculated as the
    // editable fields change: a changed condition leaves it as it was.
    test('AC8: changing an editable field leaves every row "No data"', async ({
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

      await baselineHabitatDetailsPage.selectDifferentCondition()
      const { values } = await baselineHabitatDetailsPage.outcomeRows()

      expect(Object.values(values)).toEqual([NO_DATA, NO_DATA, NO_DATA])
    })
  }
)
