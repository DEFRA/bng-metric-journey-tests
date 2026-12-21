import { test, expect } from '@fixtures'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import {
  getAreaTradingDeficitProject,
  getDefaultSiteProject,
  getHedgerowCreatedIncompleteProject,
  getHedgerowLowDeficitVeryLowProject,
  getHedgerowsNoLowProject,
  getLowLossCoveredProject,
  getSmallSiteProject,
  getTradingAllMetProject,
  getVeryLowHedgerowLostProject
} from '@utils/run-projects.js'
import { HEDGEROWS_NO_LOW } from '@utils/service-template-files.js'
import { buildPostInterventionOnlyProject } from '@utils/summary-projects.js'
import { uploadFileHref } from '@utils/upload-file-navigation.js'
import {
  expectStatusTag,
  STATUS_MET,
  STATUS_NOT_MET
} from '@utils/unit-type-tiles.js'
import {
  CUMULATIVE_SURPLUS_TILE,
  HEDGEROWS_TRADING_SUMMARY_PATH,
  LOW,
  LOW_AVAILABLE_TILE,
  LOW_NET_CHANGE_TILE,
  MEDIUM,
  MEDIUM_AVAILABLE_TILE,
  MEDIUM_DEFICIT_TILE,
  TOTAL_UNIT_CHANGE,
  UNIT_CHANGE_COLUMNS,
  VERY_LOW,
  VERY_LOW_NET_CHANGE_TILE
} from '@pages/hedgerows-trading-summary.page.js'
import {
  AREA_HABITATS,
  BASELINE_NAV_CHILD,
  HEDGEROWS,
  POST_INTERVENTION_NAV_CHILD,
  SUMMARY,
  TRADING_RULES_NAV_CHILD,
  WATERCOURSES
} from '@utils/unit-type-labels.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
const INCOMPLETE = 'Incomplete'
const CREATED = 'Created'
// An upload of its own, then two saves.
const EDIT_TEST_TIMEOUT = 180_000

const LOW_TILES = [
  LOW_NET_CHANGE_TILE,
  MEDIUM_AVAILABLE_TILE,
  CUMULATIVE_SURPLUS_TILE
]
const VERY_LOW_TILES = [
  VERY_LOW_NET_CHANGE_TILE,
  LOW_AVAILABLE_TILE,
  CUMULATIVE_SURPLUS_TILE
]

// The figures the projects give, as the page shows them: from the documents
// bng-metric-backend saves for the harness corpus files these
// projects upload (harness 95b3ff2), priced by the same engine.
//
// - deficit: the Medium deficit scenario, hedgerows only in Medium and Low;
// - lowLossCovered: the lower-deficit-covered-from-above scenario, a Low loss
//   the Medium surplus covers;
// - sections: the default site — its Medium and Low grids. Its Low band is
//   Met;
// - allMet: a Low surplus carried down into a Met Very low band.
const FIGURES = {
  deficit: {
    mediumDeficit: '-2.49 units',
    lowTiles: ['2.35 units', '0.00 units', '2.35 units']
  },
  lowLossCovered: {
    mediumDeficit: '5.22 units',
    lowTiles: ['-1.24 units', '5.22 units', '3.98 units']
  },
  sections: {
    mediumDeficit: '3.76 units',
    mediumRows: [
      ['Ecologically valuable line of trees', '-3.27'],
      [
        'Ecologically valuable line of trees - associated with bank or ditch',
        '-0.24'
      ],
      ['Native hedgerow - associated with bank or ditch', '1.58'],
      ['Native hedgerow with trees', '3.97'],
      ['Species-rich native hedgerow', '1.72'],
      [TOTAL_UNIT_CHANGE, '3.76']
    ],
    lowTiles: ['-1.45 units', '3.76 units', '2.30 units'],
    lowStatus: STATUS_MET,
    lowRows: [
      ['Line of trees', '-0.57'],
      ['Line of trees - associated with bank or ditch', '0.53'],
      ['Native hedgerow', '-1.42'],
      [TOTAL_UNIT_CHANGE, '-1.45']
    ]
  },
  allMet: {
    lowCumulative: '1.12 units',
    veryLowTiles: ['0.00 units', '1.12 units', '1.12 units']
  }
}

const tradingSummaryUrl = (id) =>
  new RegExp(`/projects/${id}/${HEDGEROWS_TRADING_SUMMARY_PATH}$`)

// ─── Hedgerow trading rules — band statuses (BMD-1003 AC1–AC3) ───────────────
//
// SOLE WITNESS for the band keys of `tradingRuleStatuses.hedgerows` (`medium`,
// `low`, `veryLow`) on the GET /projects/{id} response envelope. The rule is
// unit-tested in the backend (hedgerow-trading-rule-statuses.test.js, AC1–AC3)
// against synthetic figures, and the page is unit-tested in the frontend
// (hedgerows-trading-summary/controller.test.js) against a fabricated
// `tradingRuleStatuses`; no integration test asserts the hedgerows key. Rename
// or reshape it on the backend and both suites stay green while this table
// loses its tags. Do not delete without an integration test that uploads a
// hedgerow-bearing pair and asserts `tradingRuleStatuses.hedgerows`.
//
// The three projects are chosen so each band reads BOTH values somewhere, and
// so no two bands share a value pattern across them — a page that read one
// band's key into another's row would fail at least one test. All three come
// from @utils/summary-projects.js; serial so each is built once.
test.describe('project-management', { tag: '@project-management' }, () => {
  test.describe.configure({ mode: 'serial' })

  test.describe(
    'Hedgerows trading summary — band statuses',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // harness trading-rules/higher-deficit-not-covered-from-below: the
      // Medium hedgerow loses 2.56 units, the Low one gains 2.45, and there is
      // no Very low hedgerow at all.
      test('a Medium deficit reads "Not met" and the Very low band is not listed', async ({
        browser,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getAreaTradingDeficitProject(browser)
        await hedgerowsTradingSummaryPage.open(project.id)

        // BMD-1028 AC3a.
        await expect(
          hedgerowsTradingSummaryPage.statusSection.getByRole('columnheader')
        ).toHaveText(['Distinctiveness group', 'Status'])

        // AC1, the deficit branch.
        expect(
          await hedgerowsTradingSummaryPage.bandTileValue(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          )
        ).toBe(FIGURES.deficit.mediumDeficit)
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(MEDIUM),
          STATUS_NOT_MET
        )
        // BMD-1028 AC4: the tile carries the band's tag too.
        await expectStatusTag(
          hedgerowsTradingSummaryPage.bandTileTag(MEDIUM, MEDIUM_DEFICIT_TILE),
          STATUS_NOT_MET
        )
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(LOW),
          STATUS_MET
        )
        // BMD-1028 AC6, Tile 2's floor: a Medium deficit is never carried
        // down, so "available" reads 0.00 rather than -2.56, and Tile 1 +
        // Tile 2 still equals Tile 3.
        expect(
          await hedgerowsTradingSummaryPage.bandTileValues(LOW, LOW_TILES)
        ).toEqual(FIGURES.deficit.lowTiles)
        // AC3's precondition: no Very low hedgerow on the baseline, so the band
        // is not derived and the page lists no row for it.
        expect(await hedgerowsTradingSummaryPage.bandNames()).toEqual([
          MEDIUM,
          LOW
        ])
        // BMD-1263 AC3: nor any heading, tile or grid.
        await expect(
          hedgerowsTradingSummaryPage.bandSection(VERY_LOW)
        ).toHaveCount(0)
      })

      // harness trading-rules/lower-deficit-covered-from-above: the Low
      // hedgerow LOSES 1.55 units, but the Medium surplus of 4.88 carries down
      // and covers it. The case that tells the cumulative rule from a naive
      // "net change below zero" one.
      test('a Low loss covered by the Medium surplus reads "Met"', async ({
        browser,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getLowLossCoveredProject(browser)
        await hedgerowsTradingSummaryPage.open(project.id)

        // AC1, the non-deficit branch.
        expect(
          await hedgerowsTradingSummaryPage.bandTileValue(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          )
        ).toBe(FIGURES.lowLossCovered.mediumDeficit)
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(MEDIUM),
          STATUS_MET
        )
        await expectStatusTag(
          hedgerowsTradingSummaryPage.bandTileTag(MEDIUM, MEDIUM_DEFICIT_TILE),
          STATUS_MET
        )
        // AC2, the non-deficit branch. BMD-1028 AC6: the Medium surplus is
        // what carries down.
        expect(
          await hedgerowsTradingSummaryPage.bandTileValues(LOW, LOW_TILES)
        ).toEqual(FIGURES.lowLossCovered.lowTiles)
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(LOW),
          STATUS_MET
        )
      })
    }
  )

  // ─── Band sections (BMD-1028 AC4–AC9) ────────────────────────────────────────
  //
  // SOLE WITNESS for `postIntervention.tradingRules.hedgerows.habitatTypes` —
  // the per-hedgerow-type unit changes in the grids — from a real upload. The
  // backend calculates them in enrich-post-intervention-hedgerow-trading-rules
  // .test.js from synthetic features, and the frontend renders them in
  // hedgerows-trading-summary/controller.test.js from a fabricated payload; no
  // integration test asserts the figures. Do not delete without an integration
  // test that uploads a hedgerow-bearing pair and asserts those figures.
  //
  // The linear pair is the one shipped pairing with every band present and
  // several hedgerow types per band, so one project carries all three sections.
  test.describe(
    'Hedgerows trading summary — band sections',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('the Medium section shows the deficit tile and each Medium hedgerow type with a total', async ({
        browser,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getDefaultSiteProject(browser)
        await hedgerowsTradingSummaryPage.open(project.id)

        expect(
          await hedgerowsTradingSummaryPage.bandTileValue(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          )
        ).toBe(FIGURES.sections.mediumDeficit)
        await expectStatusTag(
          hedgerowsTradingSummaryPage.bandTileTag(MEDIUM, MEDIUM_DEFICIT_TILE),
          STATUS_MET
        )
        // The rows add up to 2.21, the total to 2.22: each figure is rounded
        // for display on its own, so the two can differ by a penny.
        expect(await hedgerowsTradingSummaryPage.readBandGrid(MEDIUM)).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: FIGURES.sections.mediumRows
        })
      })

      test('the Low section shows its three tiles and each Low hedgerow type with a total', async ({
        browser,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getDefaultSiteProject(browser)
        await hedgerowsTradingSummaryPage.open(project.id)

        expect(
          await hedgerowsTradingSummaryPage.bandTileValues(LOW, LOW_TILES)
        ).toEqual(FIGURES.sections.lowTiles)
        // Only the cumulative tile carries the band's status.
        await expectStatusTag(
          hedgerowsTradingSummaryPage.bandTileTag(LOW, CUMULATIVE_SURPLUS_TILE),
          FIGURES.sections.lowStatus
        )
        await expect(
          hedgerowsTradingSummaryPage.bandTileTag(LOW, LOW_NET_CHANGE_TILE)
        ).toHaveCount(0)
        expect(await hedgerowsTradingSummaryPage.readBandGrid(LOW)).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: FIGURES.sections.lowRows
        })
      })

      // harness trading-rules/all-met: the Low hedgerow is enhanced (+1.26) and
      // the Very low one retained (0.00). SOLE WITNESS that the Very low
      // "available" tile is fed the Low CUMULATIVE figure — the only shared
      // pair where that figure is positive under a Very low band — and the only
      // real-data Very low "Met". The frontend tests the same carry-down
      // (controller.test.js "carries positive low availability down to very
      // low") with fabricated figures only.
      test('a Low surplus carries down into the Very low band, which reads "Met"', async ({
        browser,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getTradingAllMetProject(browser)
        await hedgerowsTradingSummaryPage.open(project.id)

        expect(await hedgerowsTradingSummaryPage.bandNames()).toEqual([
          MEDIUM,
          LOW,
          VERY_LOW
        ])
        expect(
          await hedgerowsTradingSummaryPage.bandTileValue(
            LOW,
            CUMULATIVE_SURPLUS_TILE
          )
        ).toBe(FIGURES.allMet.lowCumulative)
        expect(
          await hedgerowsTradingSummaryPage.bandTileValues(
            VERY_LOW,
            VERY_LOW_TILES
          )
        ).toEqual(FIGURES.allMet.veryLowTiles)
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(VERY_LOW),
          STATUS_MET
        )
        await expectStatusTag(
          hedgerowsTradingSummaryPage.bandTileTag(
            VERY_LOW,
            CUMULATIVE_SURPLUS_TILE
          ),
          STATUS_MET
        )
      })
    }
  )

  // ─── Navigation (BMD-1028 AC10) ──────────────────────────────────────────────
  //
  // The frontend asserts the nav hrefs in mocked markup; this proves the page
  // emits them for a real project. The linear pair has rivers, so it also
  // witnesses the Watercourses item's present branch (AC1).
  // Each href is followed once elsewhere, and the builder takes only the
  // project and the current href, so the click does not depend on the page:
  // Summary, Hedgerows and Watercourses from area-summary.spec.js; Area
  // habitats from the project summary (area-summary.spec.js); and each
  // section's Baseline, Post intervention
  // and Trading rules children from that section's own summary page (the
  // "both triggers" and entry-point tests in each destination's spec). AC11's "Upload file" target is
  // the href asserted in the entry-points describe below; following it is
  // project-summary.spec.js's job, since the destination does not depend on
  // the page.
  // ─── BNG Service template bands (BMD-1088) ────────────────────────────────────
  //
  // No corpus file has Low and Very low both below zero, so the suite reads
  // each band's Not met on its own project. It reads the Very low section with
  // a Low surplus carried down, and with a Low deficit carried down as 0.00.
  // The figures are the backend's for these corpus files (harness 95b3ff2, and
  // ebe73bf for trading-trade-down.gpkg).

  test.describe(
    'Hedgerows trading summary — BNG Service template bands',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('a Low and a Very low running total below zero each read "Not met"', async ({
        browser,
        hedgerowsTradingSummaryPage
      }) => {
        // The small site: Low below zero, with no Very low hedgerow.
        const lowDeficit = await getSmallSiteProject(browser)
        await hedgerowsTradingSummaryPage.open(lowDeficit.id)
        expect(
          await hedgerowsTradingSummaryPage.bandTileValue(
            LOW,
            CUMULATIVE_SURPLUS_TILE
          )
        ).toBe('-0.11 units')
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(LOW),
          STATUS_NOT_MET
        )

        // A Very low hedgerow lost to development, under Met Medium and Low.
        const veryLowDeficit = await getVeryLowHedgerowLostProject(browser)
        await hedgerowsTradingSummaryPage.open(veryLowDeficit.id)
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(MEDIUM),
          STATUS_MET
        )
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(LOW),
          STATUS_MET
        )
        expect(
          await hedgerowsTradingSummaryPage.bandTileValues(
            VERY_LOW,
            VERY_LOW_TILES
          )
        ).toEqual(['-0.33 units', '0.00 units', '-0.33 units'])
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(VERY_LOW),
          STATUS_NOT_MET
        )
      })

      // BMD-1242 AC4. getDefaultSiteProject uploads
      // the default site (default-site.gpkg), whose only Very low hedgerows
      // are Created ones (HG008 and HG014): its baseline has Medium and Low
      // hedgerows and no Very low one. The backend derived a band's status only where the
      // baseline held a hedgerow of that band, so the row and the tile were
      // drawn with no status. SOLE WITNESS, from a real upload, that a band
      // whose hedgerows are only in post-intervention gets one; the backend
      // tests the rule (hedgerow-trading-rule-statuses.test.js) on figures it
      // builds itself.
      test('a Very low band with hedgerows only in post-intervention reads "Met" in its row and on its tile', async ({
        browser,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getDefaultSiteProject(browser)
        await hedgerowsTradingSummaryPage.open(project.id)

        expect(await hedgerowsTradingSummaryPage.bandNames()).toEqual([
          MEDIUM,
          LOW,
          VERY_LOW
        ])
        // Created only: every Very low unit is a gain.
        expect(
          await hedgerowsTradingSummaryPage.readBandGrid(VERY_LOW)
        ).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: [
            ['Non-native and ornamental hedgerow', '0.96'],
            [TOTAL_UNIT_CHANGE, '0.96']
          ]
        })
        expect(
          await hedgerowsTradingSummaryPage.bandTileValues(
            VERY_LOW,
            VERY_LOW_TILES
          )
        ).toEqual(['0.96 units', '2.30 units', '3.27 units'])
        // BMD-1028 AC3d.
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(VERY_LOW),
          STATUS_MET
        )
        // BMD-1028 AC8, Tile 3.
        await expectStatusTag(
          hedgerowsTradingSummaryPage.bandTileTag(
            VERY_LOW,
            CUMULATIVE_SURPLUS_TILE
          ),
          STATUS_MET
        )
      })

      test('the Very low section shows the Low surplus carried down and its hedgerow type with a total', async ({
        browser,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getDefaultSiteProject(browser)
        await hedgerowsTradingSummaryPage.open(project.id)

        expect(
          await hedgerowsTradingSummaryPage.bandTileValues(
            VERY_LOW,
            VERY_LOW_TILES
          )
        ).toEqual(['0.96 units', '2.30 units', '3.27 units'])
        expect(
          await hedgerowsTradingSummaryPage.readBandGrid(VERY_LOW)
        ).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: [
            ['Non-native and ornamental hedgerow', '0.96'],
            [TOTAL_UNIT_CHANGE, '0.96']
          ]
        })
      })

      // trading-trade-down.gpkg: a Low hedgerow (-1.38 units) is replaced by
      // two Very low ones (+0.68), with no Medium hedgerow. The Low running
      // total is below zero, so nothing is carried down: "available" reads
      // 0.00, where passing the Low figure on would give -1.38 and a Very low
      // total of -0.70.
      test('the Very low section shows a Low deficit carried down as 0.00 and its hedgerow type with a total', async ({
        browser,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getHedgerowLowDeficitVeryLowProject(browser)
        await hedgerowsTradingSummaryPage.open(project.id)

        expect(await hedgerowsTradingSummaryPage.bandNames()).toEqual([
          LOW,
          VERY_LOW
        ])
        // BMD-1263 AC3: no Medium heading, tile or grid either.
        await expect(
          hedgerowsTradingSummaryPage.bandSection(MEDIUM)
        ).toHaveCount(0)
        expect(
          await hedgerowsTradingSummaryPage.bandTileValue(
            LOW,
            CUMULATIVE_SURPLUS_TILE
          )
        ).toBe('-1.38 units')
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(LOW),
          STATUS_NOT_MET
        )
        expect(
          await hedgerowsTradingSummaryPage.bandTileValues(
            VERY_LOW,
            VERY_LOW_TILES
          )
        ).toEqual(['0.68 units', '0.00 units', '0.68 units'])
        expect(
          await hedgerowsTradingSummaryPage.readBandGrid(VERY_LOW)
        ).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: [
            ['Non-native and ornamental hedgerow', '0.68'],
            [TOTAL_UNIT_CHANGE, '0.68']
          ]
        })
      })
    }
  )

  test.describe(
    'Hedgerows trading summary — navigation',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('each left-navigation link points at its page', async ({
        browser,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getDefaultSiteProject(browser)
        await hedgerowsTradingSummaryPage.open(project.id)

        for (const [linkText, path] of [
          [SUMMARY, 'project-summary'],
          [AREA_HABITATS, 'area-summary'],
          [HEDGEROWS, 'hedgerows-summary'],
          [BASELINE_NAV_CHILD, 'hedgerows-baseline'],
          [POST_INTERVENTION_NAV_CHILD, 'hedgerows-post-intervention'],
          [WATERCOURSES, 'watercourses-summary']
        ]) {
          await expect(
            hedgerowsTradingSummaryPage.navLink(linkText),
            linkText
          ).toHaveAttribute('href', `/projects/${project.id}/${path}`)
        }
      })
    }
  )

  // ─── Entry points (BMD-1027 AC5) ─────────────────────────────────────────────
  //
  // Sole witness that the hedgerows "Trading rules" nav child is followable.
  // The project summary's "View hedgerows trading rules" link is followed in
  // project-summary.spec.js. No frontend unit test can follow a link —
  // `unit-type-navigation.test.js:339` builds the nav child from a fabricated
  // project. Same project as the "Met" band test above, so no extra upload.
  test.describe(
    'Hedgerows trading summary — entry points',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // Arrives by clicking rather than by URL, so the nav shape asserted is
      // the one a user reaches: Hedgerows expanded, Trading rules current.
      test('the Hedgerows "Trading rules" nav child opens this page with Trading rules current, the rest of the nav, the caption and an upload action returning here', async ({
        browser,
        page,
        hedgerowsSummaryPage,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getLowLossCoveredProject(browser)
        await hedgerowsSummaryPage.open(project.id)

        // Nav-wide, but only the current section expands, so on the hedgerows
        // summary this can only be the Hedgerows child.
        await hedgerowsSummaryPage.navLink(TRADING_RULES_NAV_CHILD).click()

        await expect(page).toHaveURL(tradingSummaryUrl(project.id))
        await expect(hedgerowsTradingSummaryPage.heading).toBeVisible()
        await expect(
          hedgerowsTradingSummaryPage.hedgerowsNavChildren()
        ).toHaveText([
          BASELINE_NAV_CHILD,
          POST_INTERVENTION_NAV_CHILD,
          TRADING_RULES_NAV_CHILD
        ])
        await expect(
          hedgerowsTradingSummaryPage.navItem(TRADING_RULES_NAV_CHILD)
        ).toHaveAttribute('aria-current', 'page')
        await expect(
          hedgerowsTradingSummaryPage.navLink(TRADING_RULES_NAV_CHILD)
        ).toHaveCount(0)

        // BMD-1028 AC1: the rest of the nav. This pair has no rivers, so
        // Watercourses is absent; the navigation describe below covers the
        // present branch.
        for (const name of [SUMMARY, AREA_HABITATS, HEDGEROWS]) {
          await expect(
            hedgerowsTradingSummaryPage.navLink(name),
            name
          ).toBeVisible()
        }
        await expect(
          hedgerowsTradingSummaryPage.navigation.getByText(WATERCOURSES)
        ).toHaveCount(0)

        // BMD-1028 AC2. The upload button's returnUrl is built per page, so
        // another page's witness says nothing about this one.
        await expect(
          hedgerowsTradingSummaryPage.caption(project.name)
        ).toBeVisible()
        await expect(
          hedgerowsTradingSummaryPage.uploadFileButton
        ).toHaveAttribute(
          'href',
          uploadFileHref(
            project.id,
            `/projects/${project.id}/${HEDGEROWS_TRADING_SUMMARY_PATH}`
          )
        )
      })
    }
  )

  // ─── A band with no hedgerows, and Incomplete hedgerows (BMD-1263) ───────────
  //
  // A band is listed only where the site has a hedgerow of it with a habitat
  // type, in the baseline or in post-intervention, Complete or Incomplete: the
  // frontend renders that from a mocked figures list, and the backend tests
  // which types it lists on documents it builds itself
  // (enrich-post-intervention-hedgerow-trading-rules.test.js). Other tests
  // here are the witnesses for a site with no Very low hedgerow ("the Very low
  // band is not listed") and for one with no Medium hedgerow
  // (trading-trade-down.gpkg). Figures are the backend's for the copies in
  // test/example-files/service-template/, read on 2026-12-17.
  test.describe(
    'Hedgerows trading summary — a band with no hedgerows, and Incomplete hedgerows',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // AC3. hedgerows-no-low.gpkg is the default site without its Low
      // hedgerows: its Medium ones gain 3.76 units and its Very low ones, both
      // Created, 0.96.
      test('a site with no Low hedgerow lists the Medium and Very low bands, and no Low one', async ({
        browser,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getHedgerowsNoLowProject(browser)
        await hedgerowsTradingSummaryPage.open(project.id)

        expect(await hedgerowsTradingSummaryPage.bandNames()).toEqual([
          MEDIUM,
          VERY_LOW
        ])
        // No Low heading, tiles or grid.
        await expect(hedgerowsTradingSummaryPage.bandSection(LOW)).toHaveCount(
          0
        )
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(MEDIUM),
          STATUS_MET
        )
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(VERY_LOW),
          STATUS_MET
        )
        expect(
          await hedgerowsTradingSummaryPage.bandTileValue(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          )
        ).toBe('3.76 units')
        // The Medium surplus still reaches Very low, through a Low band with
        // no hedgerow of its own; the label stays as it is.
        expect(
          await hedgerowsTradingSummaryPage.bandTileValues(
            VERY_LOW,
            VERY_LOW_TILES
          )
        ).toEqual(['0.96 units', '3.76 units', '4.72 units'])
        expect(
          await hedgerowsTradingSummaryPage.readBandGrid(VERY_LOW)
        ).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: [
            ['Non-native and ornamental hedgerow', '0.96'],
            [TOTAL_UNIT_CHANGE, '0.96']
          ]
        })
      })

      // AC2. hedgerow-created-no-condition-or-timing.gpkg: HG015, Created as
      // Native hedgerow with trees, is Incomplete, saved at 0 units, beside
      // the site's Complete hedgerows of that type. The type is listed once,
      // at 1.91 (the default site's 3.97 less what HG015 would have added),
      // and nothing on the page says one of them is Incomplete.
      test('an Incomplete hedgerow is counted with the Complete ones of its type, and not marked', async ({
        browser,
        page,
        hedgerowsTradingSummaryPage
      }) => {
        const project = await getHedgerowCreatedIncompleteProject(browser)
        await hedgerowsTradingSummaryPage.open(project.id)

        expect(await hedgerowsTradingSummaryPage.bandNames()).toEqual([
          MEDIUM,
          LOW,
          VERY_LOW
        ])
        const grid = await hedgerowsTradingSummaryPage.readBandGrid(MEDIUM)
        expect(
          grid.rows.filter(([type]) => type === 'Native hedgerow with trees')
        ).toEqual([['Native hedgerow with trees', '1.91']])
        expect(grid.rows.at(-1)).toEqual([TOTAL_UNIT_CHANGE, '1.70'])
        expect(
          await hedgerowsTradingSummaryPage.bandTileValue(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          )
        ).toBe('1.70 units')
        await expectStatusTag(
          hedgerowsTradingSummaryPage.statusTag(MEDIUM),
          STATUS_MET
        )
        await expect(page.getByRole('main')).not.toContainText(INCOMPLETE)
      })

      // AC1 and AC4. hedgerows-no-low.gpkg lists no Low band until its Created
      // HG015 becomes a Native hedgerow with no target condition: Incomplete,
      // saved at 0 units, and the only hedgerow of the Low band. With its
      // habitat type cleared it cannot be grouped, so the band goes again.
      //
      // Sole witness, for hedgerows, that an Incomplete hedgerow is counted at
      // all: the test above renders the same page whether it is or not, as its
      // type is listed for Complete hedgerows. The rule is tested on built
      // documents in the backend's
      // enrich-post-intervention-hedgerow-trading-rules.test.js; none of its
      // integration tests saves an Incomplete hedgerow and reads the trading
      // figures. Deleting this leaves no test that a real one reaches the page.
      test('an Incomplete hedgerow brings its band onto the page, and clearing its habitat type takes the band away', async ({
        browser,
        page,
        hedgerowsTradingSummaryPage: trading,
        hedgerowsPostInterventionPage: hedgerowsPage,
        postInterventionHabitatDetailsPage: details
      }) => {
        test.setTimeout(EDIT_TEST_TIMEOUT)
        // Not the shared project of the no-Low test, as this one edits it.
        const project = await buildPostInterventionOnlyProject(
          browser,
          HEDGEROWS_NO_LOW
        )
        const ref = 'HG015'
        const openHedgerow = async () => {
          await trading.navLink(POST_INTERVENTION_NAV_CHILD).click()
          await hedgerowsPage.tab(CREATED).click()
          await hedgerowsPage.refLink(CREATED, ref).click()
        }
        const saveIncompleteAndOpenTrading = async () => {
          await details.saveButton.click()
          await expect(hedgerowsPage.heading).toBeVisible()
          await hedgerowsPage.tab(CREATED).click()
          expect(await hedgerowsPage.rowByRef(CREATED, ref)).toMatchObject({
            Status: INCOMPLETE
          })
          await hedgerowsPage.navLink(TRADING_RULES_NAV_CHILD).click()
          await expect(trading.heading).toBeVisible()
        }
        await trading.open(project.id)
        expect(await trading.bandNames()).toEqual([MEDIUM, VERY_LOW])

        await openHedgerow()
        await details.habitatTypeSelect.selectOption('Native hedgerow')
        await details.targetConditionSelect.selectOption('')
        await saveIncompleteAndOpenTrading()

        expect(await trading.bandNames()).toEqual([MEDIUM, LOW, VERY_LOW])
        await expectStatusTag(trading.statusTag(LOW), STATUS_MET)
        // The Medium band's 3.76 less the 2.06 HG015 gave it when it was a
        // Complete Native hedgerow with trees.
        expect(await trading.bandTileValues(LOW, LOW_TILES)).toEqual([
          '0.00 units',
          '1.70 units',
          '1.70 units'
        ])
        expect(await trading.readBandGrid(LOW)).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: [
            ['Native hedgerow', '0.00'],
            [TOTAL_UNIT_CHANGE, '0.00']
          ]
        })
        await expect(page.getByRole('main')).not.toContainText(INCOMPLETE)

        await openHedgerow()
        await details.habitatTypeSelect.selectOption('')
        await saveIncompleteAndOpenTrading()

        expect(await trading.bandNames()).toEqual([MEDIUM, VERY_LOW])
        await expect(trading.bandSection(LOW)).toHaveCount(0)
      })
    }
  )
})
