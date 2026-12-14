import { test, expect } from '@fixtures'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import { getRunAllUnitTypesPostInterventionProject } from '@utils/run-projects.js'
import { SERVICE_TEMPLATE_ONLY } from '@utils/template-run.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'

// BMD-1206 AC1–AC3: "{units} ({size}{suffix})", units to 2 d.p. and the size
// as the Size column formats it, with no space before the suffix. A size of
// zero is shown to 2 d.p., as the designs have it: "0.00 (0.00km)".
const OUTCOME_CELL = /^(\d+\.\d{2}) \((\d+(?:\.\d+)?)(ha|km)\)$/
const OUTCOME_COLUMNS = ['retained', 'enhanced', 'lost']
// The three are each rounded to 2 d.p. before they are added, so their sum may
// differ from the rounded Units by up to 1.5 hundredths.
const ROUNDED_SUM_TOLERANCE = 0.015
const ZERO_KM = '0.00 (0.00km)'
// The default site's R006: a 128.6m watercourse enhanced by a re-meandered
// channel drawn 143.9m long. The grid shows it enhanced by the length drawn,
// at the baseline rate (its Units per km), as the Metric download does, so
// its shares add up to more than its Units.
const REMEANDERED = 'R006'
const REMEANDERED_ENHANCED = /^(\d+\.\d{2}) \((0\.1439\d*)km\)$/
// Units and the Enhanced units are each shown to 2 d.p., so the Enhanced
// units worked out from the grid may be out by half a hundredth for each,
// the first scaled by the drawn length over the baseline's (about 1.12).
const RATE_TOLERANCE = 0.015
const UNITS_OF_CELL = /^\d+\.\d{2}/

/**
 * Every row of a baseline grid shows figures, not "No data", in the format
 * the ticket gives, and its retained, enhanced and lost units add up to its
 * Units, as on the Metric's baseline sheet. The totals row leaves the three
 * columns blank.
 */
async function expectEveryRowAddsUp(
  baselinePage,
  suffix,
  { except = [] } = {}
) {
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
    if (except.includes(ref)) {
      return
    }
    const sum = matches.reduce((total, match) => total + Number(match[1]), 0)
    expect(
      Math.abs(sum - Number(units[row])),
      `${ref}: ${cells.join(' + ')} against ${units[row]} units`
    ).toBeLessThanOrEqual(ROUNDED_SUM_TOLERANCE)
  })

  // AC1–AC3: no totals for the three columns.
  for (const column of OUTCOME_COLUMNS) {
    await expect(baselinePage.totalsCell(column)).toHaveText('')
  }
}

/** The units a Retained, Enhanced or Lost cell shows, which it sorts by. */
async function outcomeUnits(baselinePage, column) {
  const cells = await baselinePage.columnValues(column)
  return cells.map((cell) => {
    const match = UNITS_OF_CELL.exec(cell.trim())
    expect(match, `${column} cell: "${cell}"`).not.toBeNull()
    return Number(match[0])
  })
}

/** The grid's Refs in a fixed order, to compare the rows a sort leaves. */
async function sortedRefs(baselinePage) {
  const refs = await baselinePage.columnValues('ref')
  return refs.map((ref) => ref.trim()).sort()
}

/**
 * BMD-1206 AC5: clicking an outcome heading sorts the rows by its units,
 * ascending then descending, and the totals row stays at the foot. Each page
 * passes its own `outcomeFor` to the shared grid builder, so the sort values
 * are proved per page, one column each.
 */
async function expectSortsByUnits(baselinePage, column) {
  const header = baselinePage.columnHeader(column)
  const sortButton = baselinePage.sortButton(column)
  // Every sort must re-order the same rows, not drop or repeat any: a sorted
  // subset, or an empty body, would otherwise pass the order checks.
  const refs = await sortedRefs(baselinePage)
  expect(refs.length).toBeGreaterThan(1)

  await sortButton.click()
  await expect(header).toHaveAttribute('aria-sort', 'ascending')
  const ascending = await outcomeUnits(baselinePage, column)
  expect(ascending).toEqual([...ascending].sort((a, b) => a - b))
  expect(await sortedRefs(baselinePage)).toEqual(refs)
  // Not vacuous: the column holds more than one value to order.
  expect(new Set(ascending).size).toBeGreaterThan(1)
  await expect(baselinePage.totalsCell('ref')).toHaveText('Total')

  await sortButton.click()
  await expect(header).toHaveAttribute('aria-sort', 'descending')
  const descending = await outcomeUnits(baselinePage, column)
  expect(descending).toEqual([...descending].sort((a, b) => b - a))
  expect(await sortedRefs(baselinePage)).toEqual(refs)
  await expect(baselinePage.totalsCell('ref')).toHaveText('Total')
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

    test('watercourses: every row adds up but R006, enhanced by the length drawn, and R002, which no post-intervention habitat names, is lost in full', async ({
      browser,
      watercoursesBaselinePage
    }) => {
      const project = await getRunAllUnitTypesPostInterventionProject(browser)
      await watercoursesBaselinePage.open(project.id)

      await expectEveryRowAddsUp(watercoursesBaselinePage, 'km', {
        except: [REMEANDERED]
      })
      const canal = await watercoursesBaselinePage.rowValues(REMEANDERED)
      expect(canal.retained).toBe(ZERO_KM)
      expect(canal.enhanced).toMatch(REMEANDERED_ENHANCED)
      expect(canal.lost).toBe(ZERO_KM)
      const [, enhancedUnits, drawnKm] = REMEANDERED_ENHANCED.exec(
        canal.enhanced
      )
      const baselineKm = Number.parseFloat(canal.size)
      expect(Number(drawnKm), 'drawn longer than the baseline').toBeGreaterThan(
        baselineKm
      )
      expect(
        Math.abs(
          Number(enhancedUnits) -
            (Number(canal.units) * Number(drawnKm)) / baselineKm
        ),
        `${canal.enhanced} against ${canal.units} units over ${canal.size}`
      ).toBeLessThanOrEqual(RATE_TOLERANCE)
      const ditch = await watercoursesBaselinePage.rowValues('R002')
      expect(ditch.retained).toBe(ZERO_KM)
      expect(ditch.enhanced).toBe(ZERO_KM)
      expect(ditch.lost).toBe(`${ditch.units} (${ditch.size})`)
    })

    test('area habitats: clicking Retained sorts the rows by the units retained', async ({
      browser,
      areaBaselinePage
    }) => {
      const project = await getRunAllUnitTypesPostInterventionProject(browser)
      await areaBaselinePage.open(project.id)

      await expectSortsByUnits(areaBaselinePage, 'retained')
    })

    test('hedgerows: clicking Enhanced sorts the rows by the units enhanced', async ({
      browser,
      hedgerowsBaselinePage
    }) => {
      const project = await getRunAllUnitTypesPostInterventionProject(browser)
      await hedgerowsBaselinePage.open(project.id)

      await expectSortsByUnits(hedgerowsBaselinePage, 'enhanced')
    })

    test('watercourses: clicking Lost sorts the rows by the units lost', async ({
      browser,
      watercoursesBaselinePage
    }) => {
      const project = await getRunAllUnitTypesPostInterventionProject(browser)
      await watercoursesBaselinePage.open(project.id)

      await expectSortsByUnits(watercoursesBaselinePage, 'lost')
    })
  }
)
