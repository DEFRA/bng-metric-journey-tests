import { test, expect } from '@fixtures'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import { getRunAllUnitTypesPostInterventionProject } from '@utils/run-projects.js'
import { SERVICE_TEMPLATE_ONLY } from '@utils/template-run.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'

// BMD-1206 AC1–AC3: "{units} ({size}{suffix})", units to 2 d.p. and the size
// as the Size column formats it, with no space before the suffix.
const OUTCOME_CELL = /^(\d+\.\d{2}) \((\d+(?:\.\d+)?)(ha|km)\)$/
const OUTCOME_COLUMNS = ['retained', 'enhanced', 'lost']
// The three are each rounded to 2 d.p. before they are added, so their sum may
// differ from the rounded Units by up to 1.5 hundredths.
const ROUNDED_SUM_TOLERANCE = 0.015
const ZERO_KM = '0.00 (0km)'

/**
 * Every row of a baseline grid shows figures, not "No data", in the format
 * the ticket gives, and its retained, enhanced and lost units add up to its
 * Units, as on the Metric's baseline sheet.
 */
async function expectEveryRowAddsUp(baselinePage, suffix) {
  const refs = await baselinePage.columnValues('ref')
  const units = await baselinePage.columnValues('units')
  const shares = await Promise.all(
    OUTCOME_COLUMNS.map((column) => baselinePage.columnValues(column))
  )
  expect(refs.length).toBeGreaterThan(0)

  refs.forEach((ref, row) => {
    const cells = shares.map((column) => column[row].trim())
    const matches = cells.map((cell) => OUTCOME_CELL.exec(cell))
    expect(matches.every(Boolean), `${ref}: ${cells.join(' | ')}`).toBe(true)
    expect(
      matches.every((match) => match[3] === suffix),
      `${ref}: ${cells.join(' | ')}`
    ).toBe(true)
    const sum = matches.reduce((total, match) => total + Number(match[1]), 0)
    expect(
      Math.abs(sum - Number(units[row])),
      `${ref}: ${cells.join(' + ')} against ${units[row]} units`
    ).toBeLessThanOrEqual(ROUNDED_SUM_TOLERANCE)
  })
}

// The upload-to-page journey for BMD-1206: the backend works the figures out
// when the default site's combined file is imported (AC6), and each baseline
// page shows them. BNG Service template only: a legacy upload names no
// parents, so it has none, and shows "No data".
test.describe(
  'Baseline grids — Retained, Enhanced and Lost after a post-intervention upload (BMD-1206)',
  { tag: ['@project-management', '@regression', SERVICE_TEMPLATE_ONLY] },
  () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    test('area habitats: every row shows units and hectares that add up to its Units', async ({
      browser,
      areaBaselinePage
    }) => {
      const project = await getRunAllUnitTypesPostInterventionProject(browser)
      await areaBaselinePage.open(project.id)

      await expectEveryRowAddsUp(areaBaselinePage, 'ha')
    })

    test('hedgerows: every row shows units and kilometres that add up to its Units', async ({
      browser,
      hedgerowsBaselinePage
    }) => {
      const project = await getRunAllUnitTypesPostInterventionProject(browser)
      await hedgerowsBaselinePage.open(project.id)

      await expectEveryRowAddsUp(hedgerowsBaselinePage, 'km')
    })

    test('watercourses: every row adds up, and R002, which no post-intervention habitat names, is lost in full', async ({
      browser,
      watercoursesBaselinePage
    }) => {
      const project = await getRunAllUnitTypesPostInterventionProject(browser)
      await watercoursesBaselinePage.open(project.id)

      await expectEveryRowAddsUp(watercoursesBaselinePage, 'km')
      const ditch = await watercoursesBaselinePage.rowValues('R002')
      expect(ditch.retained).toBe(ZERO_KM)
      expect(ditch.enhanced).toBe(ZERO_KM)
      expect(ditch.lost).toBe(`${ditch.units} (${ditch.size})`)
    })
  }
)
