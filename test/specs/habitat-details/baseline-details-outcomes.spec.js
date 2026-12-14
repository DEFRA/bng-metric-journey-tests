import { test, expect } from '@fixtures'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import {
  getRunAllUnitTypesPostInterventionProject,
  getRunAllUnitTypesProject,
  getServiceTemplateIncompleteEnhancementsProject,
  getServiceTemplatePartlyLostIncompleteEnhancementProject,
  getServiceTemplateRetainedEnhancedLostProject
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
// split-parcel-enhanced-significance-blank.gpkg's split habitat: H008a
// Retained, H008b Enhanced and saved Incomplete, H008c lost to development.
const SPLIT_PARCEL = 'H008'

/** The size in a grid's "{units} ({size})" cell, failing on any other text. */
function sizeOf(cell, label) {
  expect(cell, label).toMatch(OUTCOME_FIGURE)
  return OUTCOME_FIGURE.exec(cell)[1]
}

/**
 * The habitat's retained, enhanced and lost cells on its baseline grid, by
 * the outcome table's row labels.
 */
async function gridOutcomes(grid, ref) {
  const row = await grid.rowValues(ref)
  return { Retained: row.retained, Enhanced: row.enhanced, Lost: row.lost }
}

/** A habitat's row read off the open grid, then its details page opened. */
async function openFromGrid(grid, detailsPage, ref) {
  const outcomes = await gridOutcomes(grid, ref)
  await grid.refLink(ref).click()
  await expect(detailsPage.outcomeTable).toBeVisible()
  return { ref, outcomes }
}

/** A habitat on a baseline grid, and its details page opened. */
async function openHabitat(grid, detailsPage, projectId, ref) {
  await grid.open(projectId)
  return openFromGrid(grid, detailsPage, ref)
}

/** The first habitat on a baseline grid, and its details page opened. */
async function openFirstHabitat(grid, detailsPage, projectId) {
  await grid.open(projectId)
  const [ref] = await grid.columnValues('ref')
  return openFromGrid(grid, detailsPage, ref)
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

    // Each habitat loses a share, so its Lost row has units: the only real
    // witness of the lost units the import saves (BMD-1206 AC6) on this page.
    // The AC5 tests hide them behind "No data", and a habitat kept or
    // enhanced whole loses nothing. No fixture has a hedgerow or watercourse
    // both enhanced and lost, so those two lose a share of a retained one.
    const grids = [
      // H008: H008a Retained, H008b Enhanced, H008c lost to development.
      [
        'area habitat',
        'areaBaselinePage',
        UNITS_HECTARES,
        getServiceTemplateRetainedEnhancedLostProject,
        'H008'
      ],
      // HG018 and R007: partly Retained, partly lost, nothing Enhanced.
      [
        'hedgerow',
        'hedgerowsBaselinePage',
        UNITS_KILOMETRES,
        getRunAllUnitTypesPostInterventionProject,
        'HG018'
      ],
      [
        'watercourse',
        'watercoursesBaselinePage',
        UNITS_KILOMETRES,
        getRunAllUnitTypesPostInterventionProject,
        'R007'
      ]
    ]

    for (const [name, gridFixture, heading, getProject, habitatRef] of grids) {
      test(`AC1–AC3: a partly lost ${name}'s table shows its grid row's figures, under ${heading}`, async ({
        browser,
        baselineHabitatDetailsPage,
        areaBaselinePage,
        hedgerowsBaselinePage,
        watercoursesBaselinePage
      }) => {
        const project = await getProject(browser)
        const gridPages = {
          areaBaselinePage,
          hedgerowsBaselinePage,
          watercoursesBaselinePage
        }

        const { ref, outcomes } = await openHabitat(
          gridPages[gridFixture],
          baselineHabitatDetailsPage,
          project.id,
          habitatRef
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
        expect(
          Number.parseFloat(values.Lost),
          `${ref} Lost units`
        ).toBeGreaterThan(0)
        expect(values, ref).toEqual(outcomes)
      })
    }

    // Each parent of an Incomplete enhancement shows "No data" before the
    // size the grid shows for its enhanced units, and, as it is enhanced
    // whole, the grid's zero for its lost units; every other habitat on the
    // grid, trees included, shows exactly its grid row.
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
        expect(values.Enhanced, `${ref} Enhanced`).toBe(
          `${NO_DATA} (${sizeOf(outcomes.Enhanced, `${ref} Enhanced on the grid`)})`
        )
        // Enhanced whole, so it loses nothing: a share of no size has no
        // units to hide, and its zero is shown as the grid shows it.
        expect(
          Number.parseFloat(sizeOf(outcomes.Lost, `${ref} Lost on the grid`)),
          `${ref} Lost size`
        ).toBe(0)
        expect(values.Lost, `${ref} Lost`).toBe(outcomes.Lost)
      }
    })

    // H008 is split into a Retained part, a part Enhanced with no proposed
    // strategic significance, and a part lost to development, so its Lost
    // share has a size: its units, as the enhanced units, cannot be shown.
    test('AC5: lost units show "No data", with their size, where a partly lost habitat has an incomplete enhancement', async ({
      browser,
      areaBaselinePage,
      baselineHabitatDetailsPage,
      page
    }) => {
      const project =
        await getServiceTemplatePartlyLostIncompleteEnhancementProject(browser)
      await areaBaselinePage.open(project.id)
      const outcomes = await gridOutcomes(areaBaselinePage, SPLIT_PARCEL)
      const href = await areaBaselinePage
        .refLink(SPLIT_PARCEL)
        .getAttribute('href')

      await page.goto(href)
      const { values } = await baselineHabitatDetailsPage.outcomeRows()

      expect(values.Retained).toBe(outcomes.Retained)
      const lostSize = sizeOf(outcomes.Lost, 'Lost on the grid')
      expect(Number.parseFloat(lostSize), 'Lost size').toBeGreaterThan(0)
      expect(values.Lost).toBe(`${NO_DATA} (${lostSize})`)
      expect(values.Enhanced).toBe(
        `${NO_DATA} (${sizeOf(outcomes.Enhanced, 'Enhanced on the grid')})`
      )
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
