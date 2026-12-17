import { test, expect } from '@fixtures'
import { WATERCOURSES_TRADING_SUMMARY_PATH } from '@pages/watercourses-trading-summary.page.js'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import {
  AREA_HABITATS,
  BASELINE_NAV_CHILD,
  HEDGEROWS,
  POST_INTERVENTION_NAV_CHILD,
  SUMMARY,
  TILE_BASELINE,
  TRADING_RULES_NAV_CHILD,
  VIEW_TRADING_RULES,
  WATERCOURSES
} from '@utils/unit-type-labels.js'
import {
  getDefaultSiteBaselineProject,
  getDefaultSiteProject,
  getNetGainMetProject,
  getTradingAllMetProject,
  getWatercoursesCreatedOnlyProject
} from '@utils/run-projects.js'
import {
  expectStatusTag,
  STATUS_MET,
  STATUS_NOT_MET
} from '@utils/unit-type-tiles.js'
import { uploadFileHref } from '@utils/upload-file-navigation.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'

const TILE_NET_PERCENTAGE = 'Total on-site net percentage change'
const TILE_TRADING_RULES = 'Trading Rules'
const TILE_POST_INTERVENTION = 'On-site post intervention'
// With post-intervention data the same tile is re-headed with a hyphen, so a
// locator keyed to the baseline-only spelling will not find it.
const TILE_POST_INTERVENTION_WITH_PI = 'On-site post-intervention'
const TILE_NET_UNIT_CHANGE = 'Total on-site net unit change'
const TARGET_PERCENTAGE = 'Target percentage net gain'
const TARGET_UNITS_REQUIRED = 'Units required'
const TARGET_UNIT_DEFICIT = 'Unit deficit'

const NET_GAIN_TARGET = '10%'
const ZERO_UNITS = '0.00 units'
const UNITS_2DP = /^\d+\.\d{2} units$/
const POST_INTERVENTION_ONLY_PERCENTAGE = 'Not applicable'
const NET_GAIN_TARGET_MULTIPLIER = 1.1

// BMD-856 AC4: the Results section carries the same five tiles as the
// Watercourses section of the project summary.
const SHARED_TILES = [
  TILE_NET_PERCENTAGE,
  TILE_TRADING_RULES,
  TILE_BASELINE,
  TILE_POST_INTERVENTION_WITH_PI,
  TILE_NET_UNIT_CHANGE
]

// This page was the shared "under construction" placeholder until
// BMD-856/BMD-921 (frontend PR#250) built it on 2026-09-01. The placeholder
// tests that stood here failed on the very next CI run, which is exactly what
// they were written to do — see the note in the flow doc.
//
// Now structurally identical to the hedgerows summary, so as there, these tests
// do NOT re-assert the shared layout or the nav mechanics: area-summary.spec.js
// witnesses those against real data. Covered here is only what differs — the
// watercourse BACKEND FIELDS (baseline and post-intervention), this
// controller's own upload returnUrl and baseline link, the two routes into the
// page, and the post-intervention-only variant for THIS unit type.
test.describe('project-management', { tag: '@project-management' }, () => {
  test.describe.configure({ mode: 'serial' })

  test.describe('Watercourses summary — page content', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    let project
    test.beforeAll(async ({ browser }) => {
      project = await getDefaultSiteBaselineProject(browser)
    })

    test(
      'renders watercourse figures and targets from real backend data',
      { tag: ['@smoke', '@happy-path'] },
      async ({ watercoursesSummaryPage }) => {
        await watercoursesSummaryPage.open(project.id)

        await expect(watercoursesSummaryPage.heading).toBeVisible()
        await expect(
          watercoursesSummaryPage.caption(project.name)
        ).toBeVisible()
        await expect(watercoursesSummaryPage.resultsHeading).toBeVisible()

        // BMD-856 AC3/AC6. The upload button's returnUrl is built by THIS
        // controller for this page, so the area and hedgerow specs asserting
        // their own copies prove nothing here — the value is chosen per caller.
        await expect(watercoursesSummaryPage.uploadFileButton).toHaveAttribute(
          'href',
          uploadFileHref(
            project.id,
            `/projects/${project.id}/watercourses-summary`
          )
        )

        // Reads baseline.units.watercoursesTotal — a different backend field
        // again from habitatsTotal + treesTotal and hedgerowsTotal. The
        // frontend unit tests mock wreck, so nothing else proves it is emitted.
        expect(await watercoursesSummaryPage.tileValue(TILE_BASELINE)).toMatch(
          UNITS_2DP
        )

        await expect(watercoursesSummaryPage.targetsSection).toBeVisible()
        expect(
          await watercoursesSummaryPage.targetValue(TARGET_PERCENTAGE)
        ).toBe(NET_GAIN_TARGET)
        // Baseline-only, so the deficit is the whole requirement — same number
        // through the same formatter, hence an exact comparison.
        expect(
          await watercoursesSummaryPage.targetValue(TARGET_UNIT_DEFICIT)
        ).toBe(await watercoursesSummaryPage.targetValue(TARGET_UNITS_REQUIRED))

        // BMD-1031 AC4: no post-intervention document, so the tile carries the
        // inert text and no link to the watercourses trading summary.
        await expect(watercoursesSummaryPage.tradingRulesLink()).toHaveCount(0)
        await expect(
          watercoursesSummaryPage
            .unitSection()
            .getByText(VIEW_TRADING_RULES, { exact: true })
        ).toBeVisible()
      }
    )

    // BMD-861's half of frontend PR#266 (2026-09-04), the watercourse twin of
    // BMD-859 AC1 — this page's baseline tile link, its wording and its href —
    // is asserted and followed in watercourses-baseline.spec.js ("both
    // triggers on the watercourses summary open this page").

    test('Watercourses is current and expands its own Baseline child', async ({
      watercoursesSummaryPage
    }) => {
      await watercoursesSummaryPage.open(project.id)

      await expect(
        watercoursesSummaryPage.navItem(WATERCOURSES)
      ).toHaveAttribute('aria-current', 'page')
      // Current means bold text rather than a link: markCurrent deletes the
      // href, so the item is a <strong> with nothing to click.
      await expect(watercoursesSummaryPage.navLink(WATERCOURSES)).toHaveCount(0)

      // BMD-856 AC7. Asserting the hrefs rather than mere visibility: this
      // page has no back link, so the left nav is the only way out, and the
      // AC names a destination per link. Each is followed once elsewhere
      // (see the "Nav click witnesses" table in
      // test/flows/project-management/area-summary.flow.md), which is what makes
      // clicking all three again here redundant.
      const destinations = [
        [AREA_HABITATS, 'area-summary'],
        [HEDGEROWS, 'hedgerows-summary'],
        [SUMMARY, 'project-summary']
      ]

      for (const [label, path] of destinations) {
        await expect(watercoursesSummaryPage.navLink(label)).toHaveAttribute(
          'href',
          `/projects/${project.id}/${path}`
        )
      }
      // BMD-859/861: the Baseline child follows the current section now that
      // every unit type has a baseline page. The locator is nav-wide, so strict
      // mode fails if another section were expanded alongside this one.
      await expect(
        watercoursesSummaryPage.navLink(BASELINE_NAV_CHILD)
      ).toHaveAttribute(
        'href',
        `/projects/${project.id}/watercourses-baseline-summary`
      )
      // BMD-1031 AC2: Baseline is the ONLY child without a post-intervention
      // document. `navItem` matches a link or the current-page text alike, so
      // a count of zero rules out both.
      await expect(
        watercoursesSummaryPage.navItem(POST_INTERVENTION_NAV_CHILD)
      ).toHaveCount(0)
      await expect(
        watercoursesSummaryPage.navItem(TRADING_RULES_NAV_CHILD)
      ).toHaveCount(0)
    })

    // BMD-856 AC1. Sole witness that either route INTO this page from the
    // project summary works: project-summary.spec.js:947 asserts both hrefs are
    // rendered and watercourses-summary/controller.test.js proves the
    // destination renders against mocked data, but until this test neither link
    // had ever been followed. area-summary.spec.js:220 and
    // hedgerows-summary.spec.js:236 close the identical gap for the other two
    // unit types. The nav clicks in those two files reach this page from a
    // SIBLING drill-down, not from the summary, so they do not stand in for
    // this. Do not delete without moving both clicks onto another test that
    // reaches this page from the project summary.
    test('the nav link and the section heading both open this page', async ({
      page,
      projectSummaryPage,
      watercoursesSummaryPage
    }) => {
      const watercoursesUrl = `/projects/${project.id}/watercourses-summary`

      await projectSummaryPage.open(project.id)
      await projectSummaryPage.navLink(WATERCOURSES).click()
      await expect(page).toHaveURL(new RegExp(watercoursesUrl))
      await expect(watercoursesSummaryPage.heading).toBeVisible()

      await projectSummaryPage.open(project.id)
      await projectSummaryPage.sectionHeadingLink(WATERCOURSES).click()
      await expect(page).toHaveURL(new RegExp(watercoursesUrl))
      await expect(watercoursesSummaryPage.heading).toBeVisible()
    })
  })

  // ─── Post-intervention results and targets (BMD-856 AC4 + AC5) ───────────────
  //
  // Every other describe in this file runs on a baseline-only project or on the
  // BMD-897 post-intervention-ONLY variant, so until this one nothing had
  // rendered this page with BOTH documents populated: not the re-headed
  // post-intervention tile, not the real percentage, and not the deficit's
  // subtraction branch. `postIntervention.units.watercoursesTotal` reaching
  // THIS page is a distinct data family from the baseline field the smoke test
  // above holds.
  //
  // The arithmetic itself lives in the shared `buildTargetsSummary` (a pure
  // function, covered in the frontend unit suite), and the mocked
  // `watercourses-summary/controller.test.js` covers the rendering. What
  // neither can show is this controller's CHOICE of what to feed it —
  // `postInterventionUnits.watercoursesTotal` — which could be re-pointed at
  // hedgerows with every other test in the suite staying green.

  test.describe(
    'Watercourses summary — post-intervention results',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getDefaultSiteProject(browser)
      })

      test('the five Results tiles agree with the project summary', async ({
        watercoursesSummaryPage,
        projectSummaryPage
      }) => {
        await watercoursesSummaryPage.open(project.id)

        // The post-intervention tile is the one that changes shape once the
        // second document exists: re-headed with a hyphen, its upload link
        // replaced by inert text.
        expect(
          await watercoursesSummaryPage.tileValue(
            TILE_POST_INTERVENTION_WITH_PI
          )
        ).toMatch(UNITS_2DP)
        await expect(
          watercoursesSummaryPage.uploadPostInterventionLink()
        ).toHaveCount(0)
        // Asserting the action line IS still there as well as no longer being
        // the upload link: a bare toHaveCount(0) passes just as happily when
        // the line has disappeared altogether. BMD-862 (frontend PR#285) made
        // it a LINK to the new watercourses post-intervention page, where it
        // used to be the inert shared default.
        await expect(watercoursesSummaryPage.interventionLink()).toBeVisible()
        await expect(
          watercoursesSummaryPage.viewOnSitePostInterventionText()
        ).toHaveCount(0)

        // Read all five here, then compare against the project summary's
        // Watercourses section: both pages source them from the same backend
        // fields, so a mismatch means one of them is reading something else.
        const fromDrillDown = {}
        for (const tile of SHARED_TILES) {
          fromDrillDown[tile] = await watercoursesSummaryPage.tileValue(tile)
        }

        await projectSummaryPage.open(project.id)
        for (const tile of SHARED_TILES) {
          expect(
            await projectSummaryPage.tileValue(WATERCOURSES, tile),
            tile
          ).toBe(fromDrillDown[tile])
        }
      })

      // BMD-1031 AC1 and AC3 on this page: with a post-intervention document,
      // both routes to the watercourses trading summary appear. Following them
      // is watercourses-trading-summary.spec.js's job (AC5).
      test('the nav and the Trading Rules tile link to the watercourses trading summary', async ({
        watercoursesSummaryPage
      }) => {
        await watercoursesSummaryPage.open(project.id)

        const tradingSummaryHref = `/projects/${project.id}/${WATERCOURSES_TRADING_SUMMARY_PATH}`
        await expect(
          watercoursesSummaryPage.navLink(TRADING_RULES_NAV_CHILD)
        ).toHaveAttribute('href', tradingSummaryHref)
        await expect(
          watercoursesSummaryPage.tradingRulesLink()
        ).toHaveAttribute('href', tradingSummaryHref)
      })

      test('the deficit is the shortfall between units required and post-intervention', async ({
        watercoursesSummaryPage
      }) => {
        await watercoursesSummaryPage.open(project.id)

        const unitsRequired = await watercoursesSummaryPage.targetUnits(
          TARGET_UNITS_REQUIRED
        )
        const postIntervention = await watercoursesSummaryPage.tileUnits(
          TILE_POST_INTERVENTION_WITH_PI
        )
        // Fixture check before the assertion: watercourses must be present
        // post-intervention (or this is the BMD-897 variant, not this branch)
        // and must fall short (or the deficit would clamp to zero and prove
        // nothing).
        expect(postIntervention).toBeGreaterThan(0)
        expect(postIntervention).toBeLessThan(unitsRequired)

        // Units required is the baseline plus the 10% target. Approximate,
        // deliberately: the page multiplies the RAW baseline and formats the
        // product, while the tile shows the baseline already rounded to 2dp, so
        // an exact expectation can be a penny out.
        expect(unitsRequired).toBeCloseTo(
          (await watercoursesSummaryPage.tileUnits(TILE_BASELINE)) *
            NET_GAIN_TARGET_MULTIPLIER,
          1
        )

        expect(
          await watercoursesSummaryPage.targetValue(TARGET_UNIT_DEFICIT)
        ).toMatch(UNITS_2DP)
        // Both operands are rendered to 2dp, so allow for the rounding gap.
        expect(
          await watercoursesSummaryPage.targetUnits(TARGET_UNIT_DEFICIT)
        ).toBeCloseTo(unitsRequired - postIntervention, 1)
      })
    }
  )

  // ─── Post-intervention-only watercourses (BMD-897) ───────────────────────────

  test.describe(
    'Watercourses summary — post-intervention-only watercourses',
    // watercourses-created-only.gpkg, whose one watercourse is Created.
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getWatercoursesCreatedOnlyProject(browser)
      })

      // hedgerows-summary.spec.js witnesses this variant for hedgerows. It
      // needs its own witness here because each controller passes its OWN
      // habitat-type string to hasPostInterventionOnlyHabitat — a shared helper
      // is not shared coverage when the caller picks the parameter. Typo this
      // page's argument and every other test still passes.
      test('a watercourse gained from a zero baseline shows "Not applicable" and no baseline action', async ({
        watercoursesSummaryPage
      }) => {
        await watercoursesSummaryPage.open(project.id)

        expect(await watercoursesSummaryPage.tileValue(TILE_BASELINE)).toBe(
          ZERO_UNITS
        )
        expect(
          await watercoursesSummaryPage.tileValue(TILE_NET_PERCENTAGE)
        ).toBe(POST_INTERVENTION_ONLY_PERCENTAGE)

        // Section-wide, so it covers both tags: the net-percentage one and,
        // since BMD-1002, the trading-rules one — the backend's watercourse
        // verdict is null here because trading rules do not apply without a
        // baseline, and unknown must not render as failed.
        await expect(
          watercoursesSummaryPage.unitSection().getByText(/^(Met|Not met)$/)
        ).toHaveCount(0)

        // BMD-897 nulls the baseline action for this state — the inert line is
        // not rendered at all, rather than rendered without a link.
        await expect(
          watercoursesSummaryPage.viewOnSiteBaselineText()
        ).toHaveCount(0)

        // BMD-921 PO comment (frontend PR#353, 2026-10-02): the post-intervention
        // tile links to its own page, as on a standard project, instead of the
        // "Upload on-site post intervention file" it carried while this state
        // was treated as having no post-intervention file. project-summary.spec.js
        // witnesses the same fix on the project summary; this is the only
        // real-data witness on this page, the one the PO flagged — revert #353
        // or let this controller drop its `interventionAction` here and these
        // fail. watercourses-summary/controller.test.js:278 covers it on a mock.
        await expect(
          watercoursesSummaryPage.interventionLink()
        ).toHaveAttribute(
          'href',
          `/projects/${project.id}/watercourses-post-intervention`
        )
        await expect(
          watercoursesSummaryPage.uploadPostInterventionLink()
        ).toHaveCount(0)

        // And the tile keeps the UNHYPHENATED heading, because the variant is
        // treated as "not a standard intervention".
        expect(
          await watercoursesSummaryPage.tileValue(TILE_POST_INTERVENTION)
        ).toMatch(UNITS_2DP)
      })

      // BMD-921. Sole real-data witness that this controller forwards
      // `postInterventionOnly` into `buildTargetsSummary`.
      //
      // Kept separate from the BMD-897 test above because the controller passes
      // that flag TWICE, as two independent arguments — once to
      // buildUnitSummary (the Results rows above) and once to
      // buildTargetsSummary (the Targets tiles here). The test above would stay
      // green if the targets call lost the flag, which is the regression PR#275
      // was written to fix.
      //
      // The frontend unit suite covers the rule twice, and the mocked
      // watercourses-summary/controller.test.js WOULD catch that particular
      // edit — its targets assertions require "Not applicable" and forbid
      // "10%". But it mocks wreck, and unit-summary.test.js:230 calls
      // buildTargetsSummary with a fabricated options object, so neither shows a
      // real upload producing a project this branch fires on. Rename
      // `watercoursesTotal` or reshape the baseline/postIntervention documents
      // and both stay green while this page breaks. Do not delete without moving
      // the targets assertions onto another test that uploads a
      // watercourse-free baseline plus a watercourse-bearing post-intervention
      // file.
      test('the targets tiles drop the 10% goal when there is no baseline to grow from', async ({
        watercoursesSummaryPage
      }) => {
        await watercoursesSummaryPage.open(project.id)

        await expect(watercoursesSummaryPage.targetsSection).toBeVisible()

        // No baseline, so no percentage goal is meaningful — this is the tile
        // that read "10%" until PR#275.
        expect(
          await watercoursesSummaryPage.targetValue(TARGET_PERCENTAGE)
        ).toBe(POST_INTERVENTION_ONLY_PERCENTAGE)

        // Both derive from a zero baseline: nothing is required, so nothing is
        // outstanding however much the post-intervention file gained.
        expect(
          await watercoursesSummaryPage.targetValue(TARGET_UNITS_REQUIRED)
        ).toBe(ZERO_UNITS)
        expect(
          await watercoursesSummaryPage.targetValue(TARGET_UNIT_DEFICIT)
        ).toBe(ZERO_UNITS)

        // Fixture check: the zeroes above are only meaningful while the
        // post-intervention file actually carries watercourses. If the harness
        // re-prices it to zero this is the BMD-898 empty case, not this one, and
        // they would pass for the wrong reason.
        expect(
          await watercoursesSummaryPage.tileUnits(TILE_POST_INTERVENTION)
        ).toBeGreaterThan(0)
      })
    }
  )

  // ─── Trading rules status (BMD-1002) ─────────────────────────────────────────
  //
  // Sole real-data witness for THIS page's wiring: the controller passes
  // `watercourseTradingRulesStatus(project)` itself, and the mocked
  // watercourses-summary/controller.test.js hands it a fabricated verdict.

  test.describe(
    'Watercourses summary — trading rules status',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('watercourses that satisfy the trading rules show a green "Met" tag', async ({
        watercoursesSummaryPage,
        browser
      }) => {
        const project = await getTradingAllMetProject(browser)
        await watercoursesSummaryPage.open(project.id)

        await expectStatusTag(
          watercoursesSummaryPage.tradingRulesTag(),
          STATUS_MET
        )
      })

      // The project above is Met for both, so it cannot tell the two verdicts
      // apart. net-gain-met.gpkg's watercourses are Met while its area
      // habitats break their trading rules: a tag wired to the area function
      // by mistake would read "Not met" here.
      test('watercourses show "Met" while the same project\'s area habitats show "Not met"', async ({
        watercoursesSummaryPage,
        projectSummaryPage,
        browser
      }) => {
        const project = await getNetGainMetProject(browser)

        await watercoursesSummaryPage.open(project.id)
        await expectStatusTag(
          watercoursesSummaryPage.tradingRulesTag(),
          STATUS_MET
        )

        await projectSummaryPage.open(project.id)
        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(AREA_HABITATS),
          STATUS_NOT_MET
        )
      })
    }
  )
})
