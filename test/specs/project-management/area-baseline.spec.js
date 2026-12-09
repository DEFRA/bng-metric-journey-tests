import { test, expect } from '@fixtures'
import { score, unitsTolerance } from '@utils/grid-values.js'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import { uploadFileHref } from '@utils/upload-file-navigation.js'
import {
  buildBaselineOnlyProject,
  getLongPaddedRefsProject,
  LONG_PADDED_REFS
} from '@utils/summary-projects.js'
import {
  getRunAllUnitTypesProject,
  getRunAreaGainProject,
  getRunBaselineProject,
  getServiceTemplateIncompleteBaselineProject,
  getServiceTemplateLongRefsBaselineProject
} from '@utils/run-projects.js'
import {
  LEGACY_ONLY,
  SERVICE_TEMPLATE_ONLY,
  isServiceTemplateRun
} from '@utils/template-run.js'
import {
  expectRefCut,
  expectRefTailHidden,
  expectRefWhole,
  gridRefName
} from '@utils/habitat-ref-display.js'
import {
  AREA_HABITATS,
  BASELINE_NAV_CHILD,
  HEDGEROWS,
  POST_INTERVENTION_NAV_CHILD,
  STATUS_COMPLETE,
  STATUS_INCOMPLETE,
  SUMMARY,
  TILE_BASELINE,
  TRADING_RULES_NAV_CHILD,
  VIEW_ON_SITE_AREA_BASELINE,
  WATERCOURSES
} from '@utils/unit-type-labels.js'
import {
  expectStatusTag,
  STATUS_MET,
  STATUS_NOT_MET
} from '@utils/unit-type-tiles.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
// Create + baseline upload + post-intervention upload, run in beforeAll.
const SHARED_PAIR_BUILD_TIMEOUT = 180_000

const UNITS_2DP = /^\d+\.\d{2}$/
const HECTARES = /^\d+(\.\d+)?ha$/
const FIXED_STRATEGIC_SIGNIFICANCE = 'Low (1)'

// BMD-1195 mutation (fixture-mutations.py): one habitat per layer has a blank
// baseline value and is saved Incomplete — H002 and HG001 lose their
// condition, R001 its watercourse encroachment. The rest are Complete.
const INCOMPLETE_EVERY_LAYER_FILE =
  'Baseline - incomplete habitat on every layer.gpkg'
const REF_SORT_LOCALE = 'en'

// baseline-incomplete-every-layer-baseline.gpkg: one baseline habitat per
// layer has a blank value its units need and is saved Incomplete. H002 and
// HG001 have no Baseline Condition, R007 no riparian encroachment.
const SERVICE_TEMPLATE_INCOMPLETE_REFS = {
  area: 'H002',
  hedgerows: 'HG001',
  watercourses: 'R007'
}
// long-and-padded-refs-baseline.gpkg: three refs longer than 10 characters,
// and '   H034   ', which the import trims.
const SERVICE_TEMPLATE_LONG_REFS = [
  'WOODLAND-NORTH-EDGE',
  'Étang-du-Moulin-Ælfrīc',
  `H050-${'x'.repeat(94)}`
]
const SERVICE_TEMPLATE_PADDED_REF = 'H034'

// The rows the run's baseline-only project lists, by collection. The point of
// the test is that every collection reaches one table, so the counts are what
// matter.
//
// Legacy, `Baseline - no hedgerows.gpkg`: 50 habitat parcels and 25 urban
// trees. Since BMD-1056/BMD-1066 (backend PR #478) a baseline upload skips
// Created rows, and 7 of the 50 parcels are Created, so 43 reach the table.
//
// BNG Service template, `small-site-baseline.gpkg`: 3 parcels, 3 vertical area
// habitats and 4 trees. A vertical area habitat is an area habitat counted by
// its vertical area, so it is listed with the rest (BMD-1084).
const EXPECTED = isServiceTemplateRun()
  ? { habitats: 3, verticalHabitats: 3, trees: 4 }
  : { habitats: 43, verticalHabitats: 0, trees: 25 }
const EXPECTED_HABITATS = EXPECTED.habitats
const EXPECTED_TREES = EXPECTED.trees
const EXPECTED_ROWS =
  EXPECTED.habitats + EXPECTED.verticalHabitats + EXPECTED.trees

// BMD-857 AC5: the same five tiles the project summary and the area summary
// carry, in the same order. Baseline-only project, so the post-intervention
// tile keeps its unhyphenated heading.
const TILE_HEADINGS = [
  'Total on-site net percentage change',
  'Trading Rules',
  TILE_BASELINE,
  'On-site post intervention',
  'Total on-site net unit change'
]

// BMD-857 AC6: "{label} ({multiplier})". The score is REQUIRED, not optional:
// the controller drops it only for a non-finite multiplier, which no row of a
// valid baseline carries, and an optional group would let a regression that
// dropped every multiplier pass this test unchanged.
const LABEL_AND_SCORE = /^[^()]+ \(-?\d+(\.\d+)?\)$/

const COLUMN_HEADINGS = [
  'Ref',
  'Status',
  'Units',
  'Size',
  'Broad habitat',
  'Habitat type',
  'Distinctiveness',
  'Condition',
  'Strategic significance',
  // BMD-1206: what the post-intervention habitats retain, enhance and lose of
  // each baseline habitat, after the existing columns.
  'Retained',
  'Enhanced',
  'Lost'
]

// BMD-1206 AC4: the three columns read "No data" on a project with no
// post-intervention habitats, and stay blank in the totals row.
const OUTCOME_COLUMNS = ['retained', 'enhanced', 'lost']
const NO_OUTCOME_DATA = 'No data'

// Read-only, like every drill-down. The feature-table project comes from
// @utils/summary-projects.js, shared with project-summary.spec.js and
// area-summary.spec.js. The Status column describe makes the file's only
// upload of its own.
test.describe('project-management', { tag: '@project-management' }, () => {
  test.describe.configure({ mode: 'serial' })

  test.describe('Area baseline — feature table', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    let project
    test.beforeAll(async ({ browser }) => {
      project = await getRunBaselineProject(browser)
    })

    // `area-baseline/controller.test.js` covers this page in 16 tests, all with
    // `wreck` mocked and hand-built features. What it cannot show is that the
    // real backend's `baseline.habitats` AND `baseline.trees` both arrive and
    // are rendered as one table — the single most load-bearing claim the page
    // makes, since trees are area habitats for units purposes but a separate
    // collection in the payload.
    test(
      'lists real habitat parcels and individual trees in one table',
      { tag: ['@smoke', '@happy-path'] },
      async ({ areaBaselinePage }) => {
        await areaBaselinePage.open(project.id)

        await expect(areaBaselinePage.heading).toBeVisible()
        await expect(areaBaselinePage.detailsTable).toBeVisible()
        await expect(areaBaselinePage.columnHeaders()).toHaveText(
          COLUMN_HEADINGS
        )
        // BMD-1206 AC4: a baseline-only project has no figures to show, as
        // the real backend sends no baselineOutcomes. The frontend's
        // "No data" tests feed it a mocked payload.
        for (const column of OUTCOME_COLUMNS) {
          expect(await areaBaselinePage.columnValues(column)).toEqual(
            Array(EXPECTED_ROWS).fill(NO_OUTCOME_DATA)
          )
          await expect(areaBaselinePage.totalsCell(column)).toHaveText('')
        }

        // Parcels + trees in one table, not two.
        await expect(areaBaselinePage.featureRows()).toHaveCount(EXPECTED_ROWS)
        const refs = await areaBaselinePage.columnValues('ref')
        expect(refs.filter((r) => r.startsWith('H'))).toHaveLength(
          EXPECTED_HABITATS
        )
        expect(refs.filter((r) => r.startsWith('T'))).toHaveLength(
          EXPECTED_TREES
        )
        expect(refs.filter((r) => r.startsWith('V'))).toHaveLength(
          EXPECTED.verticalHabitats
        )

        // BMD-1101 AC2: the status the backend saves on upload reaches the
        // grid, for trees as well as parcels. Every row of this file is valid,
        // so every row is Complete. For the BNG Service template the column
        // renders (the heading above, and the blank totals cell below, hold in
        // both runs) but its values are not asserted in this epic (BMD-1088).
        if (!isServiceTemplateRun()) {
          const status = await areaBaselinePage.columnValues('status')
          expect(status).toHaveLength(EXPECTED_ROWS)
          expect(new Set(status)).toEqual(new Set([STATUS_COMPLETE]))
        }

        // Server-side ordering is by ref, ascending, across the combined list —
        // so the trees are interleaved by ref rather than appended.
        expect(refs).toEqual(
          [...refs].sort((a, b) =>
            a.localeCompare(b, REF_SORT_LOCALE, { numeric: true })
          )
        )

        // Folded in rather than paid for separately: the baseline tile carries
        // NO action line here. Frontend PR#266 (2026-09-04) set
        // `baselineAction: null` in the shared baseline controller, so the
        // inert "View on-site area baseline" text this used to assert is gone
        // entirely rather than merely unlinked — the link would point at the
        // page the user is already on. The change was made for BMD-859's
        // hedgerow twin and lands here because the controller is shared.
        await expect(areaBaselinePage.viewOnSiteAreaBaselineText()).toHaveCount(
          0
        )
        await expect(
          areaBaselinePage.unitSection().getByRole('link', {
            name: VIEW_ON_SITE_AREA_BASELINE
          })
        ).toHaveCount(0)
      }
    )

    // The highest-value assertion on this page. The totals row is summed
    // SERVER-SIDE from the rendered features (`sumFinite` in the controller),
    // while the tile above it comes from the backend's own persisted aggregate
    // (`baseline.units.habitatsTotal + treesTotal`). Two independent paths to
    // the same number — nothing else in any suite compares them, and a
    // disagreement means either the aggregate or the feature list is wrong.
    //
    // Compared numerically with a tolerance rather than as strings: the tile
    // uses `formatUnits` (15 s.f. → 2dp) and the totals cell
    // `formatHabitatUnits` (7 s.f. → 2dp), so they can differ in the last
    // place without either being wrong. The bug this guards against — a
    // missing collection or the wrong field — is orders of magnitude larger.
    test('the totals row agrees with the backend unit aggregate', async ({
      areaBaselinePage
    }) => {
      await areaBaselinePage.open(project.id)

      const tileUnits = await areaBaselinePage.tileUnits(TILE_BASELINE)
      const totalsUnits = Number(
        await areaBaselinePage.totalsCell('units').innerText()
      )

      expect(totalsUnits).toBeCloseTo(tileUnits, 1)

      await expect(areaBaselinePage.totalsCell('ref')).toHaveText('Total')
      await expect(areaBaselinePage.totalsCell('size')).toHaveText(HECTARES)
      // BMD-1101 AC4: the Status cell is blank in the totals row.
      await expect(areaBaselinePage.totalsCell('status')).toHaveText('')
      // The five non-numeric columns stay empty in the totals row.
      await expect(areaBaselinePage.totalsCell('broadHabitat')).toHaveText('')
      await expect(
        areaBaselinePage.totalsCell('strategicSignificance')
      ).toHaveText('')
    })

    test('every row renders formatted units, size and the fixed strategic significance', async ({
      areaBaselinePage
    }) => {
      await areaBaselinePage.open(project.id)

      // Across every row, not just the first: the formatters are applied per
      // cell, so a value that only some features carry (a non-finite score, a
      // missing size) would slip past a row-0 check.
      const [units, sizes, distinctiveness, condition, significance] =
        await Promise.all([
          areaBaselinePage.columnValues('units'),
          areaBaselinePage.columnValues('size'),
          areaBaselinePage.columnValues('distinctiveness'),
          areaBaselinePage.columnValues('condition'),
          areaBaselinePage.columnValues('strategicSignificance')
        ])

      // Length-checked as well as matched: a column that returned no cells at
      // all would satisfy its `for` loop vacuously.
      for (const column of [units, sizes, distinctiveness, condition]) {
        expect(column).toHaveLength(EXPECTED_ROWS)
      }

      for (const value of units) expect(value).toMatch(UNITS_2DP)
      for (const value of sizes) expect(value).toMatch(HECTARES)
      for (const value of distinctiveness)
        expect(value).toMatch(LABEL_AND_SCORE)
      for (const value of condition) expect(value).toMatch(LABEL_AND_SCORE)

      // BMD-315 AC9 pins this to Low (1) for MVS regardless of what the
      // GeoPackage carried — the engine hardcodes the baseline multiplier to 1,
      // so showing the uploaded category would misrepresent the units. Asserted
      // across every row because a leak would likely affect only some.
      expect(significance).toHaveLength(EXPECTED_ROWS)
      expect(new Set(significance)).toEqual(
        new Set([FIXED_STRATEGIC_SIGNIFICANCE])
      )
    })

    // BMD-1051 AC1: the GeoPackage's Baseline Strategic Significance is ignored
    // and every baseline feature is priced at Low (×1). The "Low (1)" column
    // above cannot witness that — the frontend prints it as a constant — so
    // the witness is the arithmetic: units = size × distinctiveness ×
    // condition, with no other multiplier on a baseline feature. The legacy
    // fixture gives 28 habitats and 20 trees a Medium or High value, which
    // would put their units 10–15% above the product. The BNG Service
    // template's drop-down offers only Low, so there it checks the arithmetic
    // alone, vertical area habitats included.
    //
    // Sole real-data witness: the backend's enrich-baseline-units.test.js
    // proves the ×1 sum only for features carrying NO strategic significance,
    // so nothing else shows an imported High or Medium is dropped.
    test('every row is priced at Low (×1) whatever strategic significance the file carried', async ({
      areaBaselinePage
    }) => {
      await areaBaselinePage.open(project.id)

      const [units, sizes, distinctiveness, condition] = await Promise.all([
        areaBaselinePage.columnValues('units'),
        areaBaselinePage.columnValues('size'),
        areaBaselinePage.columnValues('distinctiveness'),
        areaBaselinePage.columnValues('condition')
      ])
      expect(units).toHaveLength(EXPECTED_ROWS)

      units.forEach((value, row) => {
        const product =
          Number.parseFloat(sizes[row]) *
          score(distinctiveness[row]) *
          score(condition[row])
        expect(
          Math.abs(Number(value) - product),
          `row ${row}: ${value} vs ${sizes[row]} × ${distinctiveness[row]} × ${condition[row]}`
        ).toBeLessThanOrEqual(unitsTolerance(product))
      })
    })

    // BMD-857 AC6's last bullet. `controller.test.js:434` asserts the pane is
    // in the markup with the right aria-label; what it cannot see is whether
    // the pane ever actually overflows, which is the whole point of the
    // requirement — eight columns of real habitat data are what make it do so.
    // Chromium on Linux paints overlay scrollbars, so there is no bar to
    // assert on: the measurable fact is the overflow itself.
    test('the details table sits in a pane that overflows horizontally', async ({
      areaBaselinePage
    }) => {
      await areaBaselinePage.open(project.id)

      const { scrollWidth, clientWidth, scrollLeft } =
        await areaBaselinePage.scrollDetailsPaneToEnd()

      expect(scrollWidth).toBeGreaterThan(clientWidth)
      // It moved, so the overflow is scrollable rather than clipped.
      expect(scrollLeft).toBeGreaterThan(0)
    })
  })

  // ─── Page furniture (AC3, AC4, AC5, AC11, AC12) ──────────────────────────────
  //
  // The all-unit-types project, not the shared baseline-only one: the legacy
  // baseline-only file has an empty Hedgerows layer, so the Hedgerows nav link
  // AC3 names never renders on it. In the BNG Service template run it is the
  // default site's baseline-stage file, which has every unit type.
  // area-summary.spec.js builds the same project, so in CI (one worker,
  // module-scope cache) these tests cost no upload of their own.

  test.describe(
    'Area baseline — page furniture',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getRunAllUnitTypesProject(browser)
      })

      // `controller.test.js:104,124,137` covers all of this against mocked
      // `wreck` literals, which proves the RENDERING and not that a real
      // project reaches it. The upload href is the part worth pinning here
      // specifically: `uploadFileHref` is parameterised per page, so a test of
      // the helper proves the encoding while only this assertion proves THIS
      // page hands it its own returnUrl.
      test('renders the caption, results tiles and an upload action returning here', async ({
        areaBaselinePage
      }) => {
        await areaBaselinePage.open(project.id)

        await expect(areaBaselinePage.caption(project.name)).toBeVisible()
        await expect(areaBaselinePage.heading).toBeVisible()
        await expect(areaBaselinePage.resultsHeading).toBeVisible()
        await expect(areaBaselinePage.detailsHeading).toBeVisible()

        await expect(areaBaselinePage.tileHeadings()).toHaveText(TILE_HEADINGS)

        await expect(areaBaselinePage.uploadFileButton).toHaveAttribute(
          'href',
          uploadFileHref(project.id, `/projects/${project.id}/area-baseline`)
        )
      })

      // The only page in the service where the current nav item is a nested
      // CHILD and its parent stays a link — every other page marks a top-level
      // item current. `unit-type-navigation.test.js:141` proves the builder
      // produces that shape as a pure function; this proves the page renders it
      // from a project whose habitats actually earn all four entries.
      //
      // Each link is followed once elsewhere — see the "Nav click witnesses"
      // table in test/flows/project-management/area-summary.flow.md. What is
      // asserted here is that this page emits them at all, which on the legacy
      // `Baseline - no hedgerows.gpkg` it could not.
      test('renders the full left navigation with Baseline as the current child', async ({
        areaBaselinePage
      }) => {
        await areaBaselinePage.open(project.id)

        await expect(areaBaselinePage.navigation).toBeVisible()
        await expect(
          areaBaselinePage.navItem(BASELINE_NAV_CHILD)
        ).toHaveAttribute('aria-current', 'page')
        await expect(areaBaselinePage.navLink(BASELINE_NAV_CHILD)).toHaveCount(
          0
        )

        // BMD-1025 AC2: a baseline-only project, so Baseline is the area
        // section's only child. The 2026-10-01 manual validation caught Post
        // intervention rendering here while every journey test stayed green.
        await expect(
          areaBaselinePage.navItem(POST_INTERVENTION_NAV_CHILD)
        ).toHaveCount(0)
        await expect(
          areaBaselinePage.navItem(TRADING_RULES_NAV_CHILD)
        ).toHaveCount(0)

        const destinations = [
          [SUMMARY, 'project-summary'],
          [AREA_HABITATS, 'area-summary'],
          [HEDGEROWS, 'hedgerows-summary'],
          [WATERCOURSES, 'watercourses-summary']
        ]

        for (const [label, path] of destinations) {
          await expect(areaBaselinePage.navLink(label)).toHaveAttribute(
            'href',
            `/projects/${project.id}/${path}`
          )
        }
      })
    }
  )

  // ─── Drill-down into a feature ──────────────────────────────────────────────

  test.describe(
    'Area baseline — feature clickthrough',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getRunBaselineProject(browser)
      })

      // Wiring the unit tests cannot reach: they assert the href is in the
      // markup, not that following it resolves to that feature's page. The
      // href is built from HABITAT_UPLOAD_TYPES.baseline.detailsRoute with
      // featureId and projectId as query params, so this also proves the real
      // featureId the backend assigned round-trips.
      test('clicking a Ref opens that feature on the baseline habitat details page', async ({
        areaBaselinePage,
        baselineHabitatDetailsPage,
        page
      }) => {
        await areaBaselinePage.open(project.id)

        const firstRef = (await areaBaselinePage.columnValues('ref'))[0]
        await areaBaselinePage.refLink(firstRef).click()

        await page.waitForURL(/\/baseline-habitat-details\?/)
        await expect(baselineHabitatDetailsPage.heading).toBeVisible()
        // That habitat, not merely a habitat: the heading is built from the
        // feature the backend resolved the featureId to, so a link pointing at
        // the wrong row would still land on a valid page.
        await expect(baselineHabitatDetailsPage.heading).toContainText(firstRef)
        expect(page.url()).toContain(`projectId=${project.id}`)
        expect(page.url()).toContain('featureId=')
      })
    }
  )

  // ─── Trading rules status (BMD-1008) ─────────────────────────────────────────
  //
  // The third of AC5's four display surfaces — inside the "Area habitats
  // results" section, which is the wording the AC itself uses. Like the area
  // summary this page has its own controller wiring (`tradingRulesStatus:
  // areaTradingRulesStatus` passed to `createHabitatBaselineController`), so it
  // needs its own witness. See the sole-witness note in
  // `project-summary.spec.js` for why a journey test owns this at all.

  test.describe(
    'Area baseline — trading rules status',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // BMD-1008 AC4 on this page. A baseline-only project has nothing to trade
      // against, so the verdict is Not met rather than absent — which is also
      // what makes this page's default state assertable without a second
      // upload.
      test('a baseline with no post-intervention file reads "Not met"', async ({
        areaBaselinePage,
        browser
      }) => {
        const project = await getRunBaselineProject(browser)
        await areaBaselinePage.open(project.id)

        await expect(areaBaselinePage.resultsHeading).toBeVisible()
        await expectStatusTag(
          areaBaselinePage.tradingRulesTag(),
          STATUS_NOT_MET
        )
        // BMD-1025 AC4: and no link to the area trading summary.
        await expect(areaBaselinePage.areaTradingRulesLink()).toHaveCount(0)
      })

      test('a project that satisfies the trading rules reads "Met"', async ({
        areaBaselinePage,
        browser
      }) => {
        const project = await getRunAreaGainProject(browser)
        await areaBaselinePage.open(project.id)

        await expectStatusTag(areaBaselinePage.tradingRulesTag(), STATUS_MET)

        // BMD-1025 AC1 and AC3, folded in: with a post-intervention document
        // both routes to the area trading summary appear. The tile link is
        // built by this page's own controller (`tradingRulesHref`), so the
        // area summary's witness does not cover it.
        const tradingSummary = `/projects/${project.id}/area-trading-summary`
        await expect(
          areaBaselinePage.navLink(TRADING_RULES_NAV_CHILD)
        ).toHaveAttribute('href', tradingSummary)
        await expect(areaBaselinePage.areaTradingRulesLink()).toHaveAttribute(
          'href',
          tradingSummary
        )
      })
    }
  )

  // BMD-1101. The Status column on real uploaded data, which the frontend's
  // tests only render from hand-built features (baseline-habitat-grid.test.js,
  // linear-baseline-page-suite.js) and sort in jsdom
  // (habitat-details-sortable-table.test.js).
  test.describe(
    'Baseline grids — Status column',
    // Its file is cut by fixture-mutations.py. The BNG Service template run
    // reads its own file's rows, in its own describe below.
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await buildBaselineOnlyProject(
          browser,
          INCOMPLETE_EVERY_LAYER_FILE
        )
      })

      // AC3. The backend's integration tests prove a real upload saves the
      // Incomplete status on every layer (import-combinations.test.js:154,168)
      // but never render it. This is the only test that shows an Incomplete
      // saved on upload as the area and hedgerow grids' Status tag; the
      // watercourse grid is also covered by the blank-encroachment test in
      // watercourses-baseline.spec.js. Deleting it leaves the area and
      // hedgerow rendering of an uploaded Incomplete unchecked.
      test('each grid shows the Incomplete status saved on upload', async ({
        areaBaselinePage,
        hedgerowsBaselinePage,
        watercoursesBaselinePage
      }) => {
        const grids = [
          [areaBaselinePage, ['H001', 'H002', 'H003'], 1],
          [hedgerowsBaselinePage, ['HG001', 'HG002', 'HG003'], 0],
          [watercoursesBaselinePage, ['R001', 'R002'], 0]
        ]
        for (const [grid, refs, incompleteIndex] of grids) {
          await grid.open(project.id)
          expect(await grid.columnValues('ref')).toEqual(refs)
          const expected = refs.map((_, i) =>
            i === incompleteIndex ? STATUS_INCOMPLETE : STATUS_COMPLETE
          )
          expect(await grid.columnValues('status')).toEqual(expected)
        }
      })

      // AC5 and AC6. Sole witness that the tie-by-Ref sort is wired to the
      // grid: the jsdom tests drive the class directly, not application.js.
      // The area grid is the one that tells a tie-break from a plain reversal:
      // descending must read H002, H001, H003, where reversing the ascending
      // order would give H002, H003, H001.
      test('clicking Status sorts Complete first, then Incomplete first, with ties in Ref order', async ({
        areaBaselinePage
      }) => {
        await areaBaselinePage.open(project.id)
        const statusHeader = areaBaselinePage.columnHeader('status')
        const sortButton = areaBaselinePage.sortButton('status')

        await sortButton.click()
        await expect(statusHeader).toHaveAttribute('aria-sort', 'ascending')
        expect(await areaBaselinePage.columnValues('ref')).toEqual([
          'H001',
          'H003',
          'H002'
        ])

        await sortButton.click()
        await expect(statusHeader).toHaveAttribute('aria-sort', 'descending')
        expect(await areaBaselinePage.columnValues('ref')).toEqual([
          'H002',
          'H001',
          'H003'
        ])
      })
    }
  )

  // BMD-1058 AC6. A ref longer than 10 characters is shown as its first 10 and
  // an ellipsis; the rest stays in the link's accessible name. The split is
  // covered by frontend baseline-habitat-grid.test.js:74, against made-up
  // features. This checks it on a real saved ref. The hedgerow and watercourse
  // grids call the same buildRefCell, so they are not repeated.
  test.describe(
    'Area baseline — long references',
    // The long and padded refs are cut into a legacy file by
    // fixture-mutations.py; the BNG Service template corpus has none yet.
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_PAIR_BUILD_TIMEOUT })

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getLongPaddedRefsProject(browser)
      })

      test('shows only the first 10 characters of a longer ref', async ({
        areaBaselinePage
      }) => {
        await areaBaselinePage.open(project.id)

        for (const ref of [LONG_PADDED_REFS.long, LONG_PADDED_REFS.nonAscii]) {
          await expectRefCut(areaBaselinePage.refLink(gridRefName(ref)), ref)
        }
        await expectRefWhole(
          areaBaselinePage.refLink(LONG_PADDED_REFS.padded),
          LONG_PADDED_REFS.padded
        )
      })
    }
  )

  // The Status column and long references in the BNG Service template run,
  // each on a corpus file made for it.
  test.describe(
    'Baseline grids — BNG Service template Status column',
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getServiceTemplateIncompleteBaselineProject(browser)
      })

      test('each grid shows the Incomplete status saved on upload', async ({
        areaBaselinePage,
        hedgerowsBaselinePage,
        watercoursesBaselinePage
      }) => {
        const grids = [
          [areaBaselinePage, SERVICE_TEMPLATE_INCOMPLETE_REFS.area],
          [hedgerowsBaselinePage, SERVICE_TEMPLATE_INCOMPLETE_REFS.hedgerows],
          [
            watercoursesBaselinePage,
            SERVICE_TEMPLATE_INCOMPLETE_REFS.watercourses
          ]
        ]
        for (const [grid, incompleteRef] of grids) {
          await grid.open(project.id)
          const refs = await grid.columnValues('ref')
          expect(refs).toContain(incompleteRef)
          expect(refs.length, `${incompleteRef}'s grid rows`).toBeGreaterThan(1)
          const expected = refs.map((ref) =>
            ref === incompleteRef ? STATUS_INCOMPLETE : STATUS_COMPLETE
          )
          expect(await grid.columnValues('status')).toEqual(expected)
        }
      })

      // H002 is the area grid's one Incomplete row, second in Ref order, so
      // a descending sort that reversed the ascending one would put the last
      // Complete row second rather than H001.
      test('clicking Status sorts Complete first, then Incomplete first, with ties in Ref order', async ({
        areaBaselinePage
      }) => {
        const incompleteRef = SERVICE_TEMPLATE_INCOMPLETE_REFS.area
        await areaBaselinePage.open(project.id)
        const complete = (await areaBaselinePage.columnValues('ref')).filter(
          (ref) => ref !== incompleteRef
        )
        const statusHeader = areaBaselinePage.columnHeader('status')
        const sortButton = areaBaselinePage.sortButton('status')

        await sortButton.click()
        await expect(statusHeader).toHaveAttribute('aria-sort', 'ascending')
        expect(await areaBaselinePage.columnValues('ref')).toEqual([
          ...complete,
          incompleteRef
        ])

        await sortButton.click()
        await expect(statusHeader).toHaveAttribute('aria-sort', 'descending')
        expect(await areaBaselinePage.columnValues('ref')).toEqual([
          incompleteRef,
          ...complete
        ])
      })
    }
  )

  test.describe(
    'Area baseline — BNG Service template long references',
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getServiceTemplateLongRefsBaselineProject(browser)
      })

      test('shows only the first 10 characters of a longer ref', async ({
        areaBaselinePage
      }) => {
        await areaBaselinePage.open(project.id)

        for (const ref of SERVICE_TEMPLATE_LONG_REFS) {
          const link = areaBaselinePage.refLink(gridRefName(ref))
          await expectRefCut(link, ref)
          await expectRefTailHidden(link, ref)
        }
        await expectRefWhole(
          areaBaselinePage.refLink(SERVICE_TEMPLATE_PADDED_REF),
          SERVICE_TEMPLATE_PADDED_REF
        )
      })
    }
  )
})
