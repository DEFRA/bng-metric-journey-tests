import { test, expect } from '@fixtures'
import {
  LOW,
  LOW_TILES,
  MEDIUM,
  MEDIUM_DEFICIT_TILE,
  WATERCOURSES_TRADING_SUMMARY_PATH
} from '@pages/watercourses-trading-summary.page.js'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import { uploadFileHref } from '@utils/upload-file-navigation.js'
import {
  getDefaultSiteProject,
  getSmallSiteBaselineProject,
  getTradingAllMetProject,
  getWatercourseLowDeficitProject,
  getWatercourseProposedEncroachmentBlankProject,
  getWatercoursesCreatedOnlyIncompleteProject,
  getWatercoursesCreatedOnlyProject,
  getWatercoursesNoMediumProject
} from '@utils/run-projects.js'
import {
  expectStatusTag,
  STATUS_MET,
  STATUS_NOT_MET
} from '@utils/unit-type-tiles.js'
import {
  BASELINE_NAV_CHILD,
  POST_INTERVENTION_NAV_CHILD,
  TRADING_RULES_NAV_CHILD
} from '@utils/unit-type-labels.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
const INCOMPLETE = 'Incomplete'

const UNIT_CHANGE_COLUMNS = ['Habitat type', 'Unit change']

// The Medium band's rows where it has no deficit: trading-all-met.gpkg, whose Canals hold their units and Ditches
// gain 1.31.
const MEDIUM_MET_ROWS = [
  ['Canals', '0.00'],
  ['Ditches', '1.31']
]

const tradingSummaryUrl = (id) =>
  new RegExp(`/projects/${id}/${WATERCOURSES_TRADING_SUMMARY_PATH}$`)

// The watercourses trading summary (BMD-1029, frontend PR#347).
test.describe('project-management', { tag: '@project-management' }, () => {
  test.describe.configure({ mode: 'serial' })

  // ─── Band sections (BMD-1029) ────────────────────────────────────────────────
  //
  // `watercourses-trading-summary/controller.test.js` covers every element of
  // this page against a fabricated project (`worked-example.fixture.js`), and
  // the backend covers the verdicts in `watercourse-trading-rule-statuses
  // .test.js` against synthetic figures. Neither shows that a REAL upload
  // produces `postIntervention.tradingRules.watercourses` and
  // `tradingRuleStatuses.watercourses` in the shape this page reads — no
  // integration test asserts either key. These tests are that witness: rename
  // or reshape either key on the backend and both sibling suites stay green
  // while this page loses its figures. Do not delete without an integration
  // test that uploads a watercourse-bearing pair and asserts both keys.
  //
  // Figures probed against the stack on 2026-10-15. Since BMD-1056 the
  // baseline is derived from the post-intervention file's Baseline columns, so
  // a fixture regeneration can move them — check the PI file first if one
  // disagrees. The BNG Service template figures are the backend's for the
  // copies in test/example-files/service-template/, read on 2026-11-22.
  test.describe(
    'Watercourses trading summary — band sections',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // Every watercourse is Medium; see MEDIUM_MET_ROWS.
      test('a Medium band with no deficit reads "Met" and no Low band is listed', async ({
        browser,
        watercoursesTradingSummaryPage
      }) => {
        const project = await getTradingAllMetProject(browser)
        await watercoursesTradingSummaryPage.open(project.id)

        expect(await watercoursesTradingSummaryPage.bandNames()).toEqual([
          MEDIUM
        ])
        await expectStatusTag(
          watercoursesTradingSummaryPage.statusTag(MEDIUM),
          STATUS_MET
        )
        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          )
        ).toBe('0.00 units')
        await expectStatusTag(
          watercoursesTradingSummaryPage.bandTileTag(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          ),
          STATUS_MET
        )
        expect(
          await watercoursesTradingSummaryPage.readBandGrid(MEDIUM)
        ).toEqual({ headers: UNIT_CHANGE_COLUMNS, rows: MEDIUM_MET_ROWS })
        await expect(
          watercoursesTradingSummaryPage.bandSection(LOW)
        ).toHaveCount(0)
      })

      // The default site: Ditches lose 5.52 units, a Medium deficit the Canals'
      // 0.35 gain cannot cover, while the one Low type, Culvert, gains 0.14.
      // The Medium surplus is offered to the Low band even though the Medium
      // band fails, so the Low band's cumulative surplus is 0.49 and Met: the
      // site-wide verdict is still Not met.
      test('a Medium deficit reads "Not met" while the Low band above zero reads "Met"', async ({
        browser,
        watercoursesTradingSummaryPage
      }) => {
        const project = await getDefaultSiteProject(browser)
        await watercoursesTradingSummaryPage.open(project.id)

        expect(await watercoursesTradingSummaryPage.bandNames()).toEqual([
          MEDIUM,
          LOW
        ])
        await expectStatusTag(
          watercoursesTradingSummaryPage.statusTag(MEDIUM),
          STATUS_NOT_MET
        )
        await expectStatusTag(
          watercoursesTradingSummaryPage.statusTag(LOW),
          STATUS_MET
        )

        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          )
        ).toBe('-5.52 units')
        expect(
          await watercoursesTradingSummaryPage.readBandGrid(MEDIUM)
        ).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: [
            ['Canals', '0.35'],
            ['Ditches', '-5.52']
          ]
        })

        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            LOW,
            LOW_TILES.netChange
          )
        ).toBe('0.14 units')
        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            LOW,
            LOW_TILES.mediumSurplus
          )
        ).toBe('0.35 units')
        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            LOW,
            LOW_TILES.cumulativeSurplus
          )
        ).toBe('0.49 units')
        await expectStatusTag(
          watercoursesTradingSummaryPage.bandTileTag(
            LOW,
            LOW_TILES.cumulativeSurplus
          ),
          STATUS_MET
        )
        expect(await watercoursesTradingSummaryPage.readBandGrid(LOW)).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: [['Culvert', '0.14']]
        })
      })

      // invalid-watercourse-culvert-enhanced.gpkg: R001, a culvert Enhanced in
      // place, which the metric does not offer, is saved Incomplete with no
      // units, so the one Low type, Culvert, loses its 0.63. The Ditch is
      // Retained, so the Medium band has neither deficit nor surplus to carry
      // down, and the Low band's running total is the loss alone.
      test('a Low running total below zero reads "Not met" with no Medium surplus to cover it', async ({
        browser,
        watercoursesTradingSummaryPage
      }) => {
        const project = await getWatercourseLowDeficitProject(browser)
        await watercoursesTradingSummaryPage.open(project.id)

        expect(await watercoursesTradingSummaryPage.bandNames()).toEqual([
          MEDIUM,
          LOW
        ])
        await expectStatusTag(
          watercoursesTradingSummaryPage.statusTag(MEDIUM),
          STATUS_MET
        )
        await expectStatusTag(
          watercoursesTradingSummaryPage.statusTag(LOW),
          STATUS_NOT_MET
        )

        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            LOW,
            LOW_TILES.netChange
          )
        ).toBe('-0.63 units')
        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            LOW,
            LOW_TILES.mediumSurplus
          )
        ).toBe('0.00 units')
        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            LOW,
            LOW_TILES.cumulativeSurplus
          )
        ).toBe('-0.63 units')
        await expectStatusTag(
          watercoursesTradingSummaryPage.bandTileTag(
            LOW,
            LOW_TILES.cumulativeSurplus
          ),
          STATUS_NOT_MET
        )
        await expect(
          watercoursesTradingSummaryPage.bandTileTag(LOW, LOW_TILES.netChange)
        ).toHaveCount(0)
        expect(await watercoursesTradingSummaryPage.readBandGrid(LOW)).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: [['Culvert', '-0.63']]
        })
      })

      // `created watercourses`: every watercourse is Created, so the derived
      // baseline has none and trading rules do not apply. The backend returns
      // null band statuses (watercourse-trading-rule-statuses.test.js:62) and
      // the page shows the band with NO tag rather than a red one — unknown is
      // not failed. SOLE real-data witness for that null-verdict path. The
      // project is watercourses-created-only.gpkg,
      // whose one watercourse, a ditch, is Created.
      test('watercourses that exist only post intervention get no verdict and no tag', async ({
        browser,
        watercoursesTradingSummaryPage
      }) => {
        const project = await getWatercoursesCreatedOnlyProject(browser)
        await watercoursesTradingSummaryPage.open(project.id)

        expect(await watercoursesTradingSummaryPage.bandNames()).toEqual([
          MEDIUM
        ])
        await expect(
          watercoursesTradingSummaryPage.statusTag(MEDIUM)
        ).toHaveCount(0)
        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          )
        ).toBe('0.00 units')
        await expect(
          watercoursesTradingSummaryPage.bandTileTag(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          )
        ).toHaveCount(0)
      })

      // The redirect target is passed per controller (`summaryPath`), so the
      // area and hedgerow pages' guards say nothing about this one.
      test('a project with no post-intervention file is sent to the watercourses summary', async ({
        browser,
        page
      }) => {
        const project = await getSmallSiteBaselineProject(browser)
        await page.goto(
          `/projects/${project.id}/${WATERCOURSES_TRADING_SUMMARY_PATH}`
        )

        await expect(page).toHaveURL(
          new RegExp(`/projects/${project.id}/watercourses-summary$`)
        )
      })

      // Unreachable from a real upload: the backend always calculates the
      // figures when a post-intervention file is accepted, so only a document
      // saved before BMD-1029 or a failed calculation reaches this branch.
      // `controller.test.js:346` covers it against a fabricated project.
      //
      // Unblock: a backend fault-injection hook (or a fixture that makes the
      // watercourse trading calculation fail) — upload it, then run the body.
      test.skip('a project whose figures were never calculated says so', async ({
        page
      }) => {
        // const project = await <project with no watercourse trading figures>
        // await page.goto(`/projects/${project.id}/${WATERCOURSES_TRADING_SUMMARY_PATH}`)
        // await expect(page.getByText('Trading rules have not been calculated for this project. Upload the post-intervention file again to calculate them.')).toBeVisible()
        // await expect(page.getByRole('table')).toHaveCount(0)
      })
    }
  )

  // ─── Entry points (BMD-1031 AC5) ─────────────────────────────────────────────
  //
  // Sole witness that the watercourses "Trading rules" nav child is
  // followable. The project summary's "View watercourses trading rules" link
  // is followed in project-summary.spec.js. No frontend unit test can follow a
  // link — watercourses-trading-summary/controller.test.js:460-501 renders each
  // entry page against a fabricated project and reads the href off the markup.
  // The target-met project is already built by project-summary.spec.js and
  // watercourses-baseline.spec.js, so in a shared worker this costs no upload.
  test.describe(
    'Watercourses trading summary — entry points',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // Arrives by clicking rather than by URL, so the nav shape asserted is
      // the one a user reaches: Watercourses expanded, Trading rules current.
      test('the Watercourses "Trading rules" nav child opens this page with Trading rules current, the caption and an upload action returning here', async ({
        browser,
        page,
        watercoursesSummaryPage,
        watercoursesTradingSummaryPage
      }) => {
        const project = await getTradingAllMetProject(browser)
        await watercoursesSummaryPage.open(project.id)

        // Nav-wide, but only the current section expands, so on the
        // watercourses summary this can only be the Watercourses child.
        await watercoursesSummaryPage.navLink(TRADING_RULES_NAV_CHILD).click()

        await expect(page).toHaveURL(tradingSummaryUrl(project.id))
        await expect(watercoursesTradingSummaryPage.heading).toBeVisible()
        await expect(
          watercoursesTradingSummaryPage.watercoursesNavChildren()
        ).toHaveText([
          BASELINE_NAV_CHILD,
          POST_INTERVENTION_NAV_CHILD,
          TRADING_RULES_NAV_CHILD
        ])
        await expect(
          watercoursesTradingSummaryPage.navItem(TRADING_RULES_NAV_CHILD)
        ).toHaveAttribute('aria-current', 'page')
        await expect(
          watercoursesTradingSummaryPage.navLink(TRADING_RULES_NAV_CHILD)
        ).toHaveCount(0)
        // The upload button's returnUrl is built per page, so another page's
        // witness says nothing about this one.
        await expect(
          watercoursesTradingSummaryPage.caption(project.name)
        ).toBeVisible()
        await expect(
          watercoursesTradingSummaryPage.uploadFileButton
        ).toHaveAttribute(
          'href',
          uploadFileHref(
            project.id,
            `/projects/${project.id}/${WATERCOURSES_TRADING_SUMMARY_PATH}`
          )
        )
      })
    }
  )

  // ─── A band with no watercourses, and Incomplete watercourses (BMD-1263) ─────
  //
  // A band is listed only where the site has a watercourse of it with a
  // habitat type, in the baseline or in post-intervention, Complete or
  // Incomplete: the frontend renders that from a mocked figures list, and the
  // backend tests which types it lists on documents it builds itself
  // (enrich-post-intervention-watercourse-trading-rules.test.js). The "no Low
  // band is listed" test above is the witness for a site with no Low
  // watercourse. Figures are the backend's for the copies in
  // test/example-files/service-template/, read on 2026-12-17.
  test.describe(
    'Watercourses trading summary — a band with no watercourses, and Incomplete watercourses',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // AC3. watercourses-no-medium.gpkg has two culverts, both Low: R001
      // Retained and R003 Created.
      test('a site with no Medium watercourse lists the Low band alone', async ({
        browser,
        watercoursesTradingSummaryPage
      }) => {
        const project = await getWatercoursesNoMediumProject(browser)
        await watercoursesTradingSummaryPage.open(project.id)

        expect(await watercoursesTradingSummaryPage.bandNames()).toEqual([LOW])
        // No Medium heading, tile or grid.
        await expect(
          watercoursesTradingSummaryPage.bandSection(MEDIUM)
        ).toHaveCount(0)
        await expectStatusTag(
          watercoursesTradingSummaryPage.statusTag(LOW),
          STATUS_MET
        )
        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            LOW,
            LOW_TILES.netChange
          )
        ).toBe('0.14 units')
        // The tile stays, at 0.00, though the site has no Medium band to
        // carry from.
        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            LOW,
            LOW_TILES.mediumSurplus
          )
        ).toBe('0.00 units')
        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            LOW,
            LOW_TILES.cumulativeSurplus
          )
        ).toBe('0.14 units')
        await expectStatusTag(
          watercoursesTradingSummaryPage.bandTileTag(
            LOW,
            LOW_TILES.cumulativeSurplus
          ),
          STATUS_MET
        )
        expect(await watercoursesTradingSummaryPage.readBandGrid(LOW)).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: [['Culvert', '0.14']]
        })
      })

      // AC1. watercourses-created-only-incomplete.gpkg: the site's one
      // watercourse, the Created ditch R004, is Incomplete, saved at 0 units.
      // Until BMD-1263 the page listed no band for it, and an empty Trading
      // summary table. The band has no tag, as a site with no baseline
      // watercourses has no verdict (the test above), and nothing on the page
      // says the ditch is Incomplete.
      test('a band whose only watercourse is Incomplete is listed, with its habitat type and saved units', async ({
        browser,
        page,
        watercoursesTradingSummaryPage
      }) => {
        const project =
          await getWatercoursesCreatedOnlyIncompleteProject(browser)
        await watercoursesTradingSummaryPage.open(project.id)

        expect(await watercoursesTradingSummaryPage.bandNames()).toEqual([
          MEDIUM
        ])
        await expect(
          watercoursesTradingSummaryPage.statusTag(MEDIUM)
        ).toHaveCount(0)
        await expect(
          watercoursesTradingSummaryPage.bandSection(MEDIUM)
        ).toBeVisible()
        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          )
        ).toBe('0.00 units')
        expect(
          await watercoursesTradingSummaryPage.readBandGrid(MEDIUM)
        ).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: [['Ditches', '0.00']]
        })
        await expect(page.getByRole('main')).not.toContainText(INCOMPLETE)
      })

      // AC2. watercourse-proposed-encroachment-blank.gpkg: the default site
      // with the Enhanced canal R006 and the Created ditch R004 Incomplete,
      // each saved at 0 units, beside Complete ditches. Canals and Ditches are
      // each listed once: Canals at −0.35, its baseline units with nothing yet
      // delivered against them (0.35 on the default site), and Ditches at
      // −6.05 (−5.52 there).
      test('Incomplete watercourses are counted with the Complete ones of their type, and not marked', async ({
        browser,
        page,
        watercoursesTradingSummaryPage
      }) => {
        const project =
          await getWatercourseProposedEncroachmentBlankProject(browser)
        await watercoursesTradingSummaryPage.open(project.id)

        expect(await watercoursesTradingSummaryPage.bandNames()).toEqual([
          MEDIUM,
          LOW
        ])
        expect(
          await watercoursesTradingSummaryPage.readBandGrid(MEDIUM)
        ).toEqual({
          headers: UNIT_CHANGE_COLUMNS,
          rows: [
            ['Canals', '-0.35'],
            ['Ditches', '-6.05']
          ]
        })
        expect(
          await watercoursesTradingSummaryPage.bandTileValue(
            MEDIUM,
            MEDIUM_DEFICIT_TILE
          )
        ).toBe('-6.40 units')
        await expectStatusTag(
          watercoursesTradingSummaryPage.statusTag(MEDIUM),
          STATUS_NOT_MET
        )
        await expect(page.getByRole('main')).not.toContainText(INCOMPLETE)
      })
    }
  )
})
