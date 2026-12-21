import { test, expect } from '@fixtures'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import { uploadFileHref } from '@utils/upload-file-navigation.js'
import {
  getAreaCreatedIncompleteProject,
  getAreaHabitatsNoLowProject,
  getAreaHabitatsNoMediumProject,
  getAreaTradingDeficitProject,
  getDefaultSiteProject,
  getEveryVerticalRetentionProject,
  getTreeCreatedNoHabitatTypeProject
} from '@utils/run-projects.js'
import { AREA_HABITATS_NO_MEDIUM } from '@utils/service-template-files.js'
import { buildPostInterventionOnlyProject } from '@utils/summary-projects.js'
import {
  AREA_HABITATS,
  BASELINE_NAV_CHILD,
  HEDGEROWS,
  POST_INTERVENTION_NAV_CHILD,
  SUMMARY,
  TRADING_RULES_NAV_CHILD,
  WATERCOURSES
} from '@utils/unit-type-labels.js'
import {
  expectStatusTag,
  STATUS_MET,
  STATUS_NOT_MET
} from '@utils/unit-type-tiles.js'
import { LOW_TILES } from '@pages/area-trading-summary.page.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'

const INTERTIDAL_HEADING = 'Intertidal sediment and Intertidal hard structures'
const TOTAL_BROAD_HABITAT_CHANGE = 'Total broad habitat change'
const TOTAL_ON_SITE_UNIT_CHANGE = 'Total on-site unit change'
const INCOMPLETE = 'Incomplete'
const CREATED = 'Created'
// An upload of its own, then two saves.
const EDIT_TEST_TIMEOUT = 180_000
const IGGI_HABITAT_TYPE =
  'Artificial hard structures with integrated greening of grey infrastructure (IGGI)'
// A unit change as the grid shows it, to 2 dp.
const UNIT_CHANGE_2DP = /^-?\d+\.\d{2}$/

// The area trading summary is read-only: it renders figures the backend
// calculated and saved at post-intervention upload (BMD-993). Both projects
// come from @utils/summary-projects.js, so each fixture pair is uploaded once
// per worker. Serial for the same reason as the other drill-down specs: the
// shared build must happen once, and concurrent uploads clobber the single
// pendingUploadId key.
//
// The frontend suite renders every AC of this page
// (area-trading-summary/controller.test.js) — against a mocked backend handed
// the worked-example literal. The engine and backend test the arithmetic on
// synthetic input. Nothing else shows that a REAL upload produces the fields
// this page reads, so these tests are the sole wiring witness: rename
// `postIntervention.tradingRules.areaHabitats` or `tradingRuleStatuses` on the
// backend and every mocked test stays green while the page breaks. Do not
// delete them without a backend integration test that uploads a trading-rules
// fixture pair and asserts the saved figures and statuses.
test.describe('project-management', { tag: '@project-management' }, () => {
  test.describe.configure({ mode: 'serial' })

  // ─── Medium deficit project ──────────────────────────────────────────────────
  //
  // harness trading-rules/higher-deficit-not-covered-from-below: a Medium
  // grassland lost (Medium band Not met, −153.69) and two Low grasslands
  // enhanced (Low band Met, +166.54); hedgerows, no rivers. Its pinned figures
  // come from the BMD-1024 manual validation runs, stable across 2026-09-28,
  // 2026-10-01 and 2026-10-02, in the legacy template. The suite uploads the
  // same scenario in the BNG Service template, which the backend prices to the
  // same figures.

  test.describe('Area trading summary — Medium deficit project', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    let project
    test.beforeAll(async ({ browser }) => {
      project = await getAreaTradingDeficitProject(browser)
    })

    // Followed from the results link rather than opened by URL, so the entry
    // point (BMD-1025) is exercised on the way in.
    test(
      'opens from "View area trading rules" with the caption, heading and upload button',
      { tag: ['@smoke', '@cross-browser'] },
      async ({ page, areaSummaryPage, areaTradingSummaryPage }) => {
        await areaSummaryPage.open(project.id)
        await areaSummaryPage.areaTradingRulesLink().click()

        await expect(page).toHaveURL(
          new RegExp(`/projects/${project.id}/area-trading-summary$`)
        )
        await expect(areaTradingSummaryPage.heading).toBeVisible()
        await expect(areaTradingSummaryPage.caption(project.name)).toBeVisible()
        // The returnUrl is built per page, so another page's upload-button
        // witness says nothing about this one.
        await expect(areaTradingSummaryPage.uploadFileButton).toHaveAttribute(
          'href',
          uploadFileHref(
            project.id,
            `/projects/${project.id}/area-trading-summary`
          )
        )
      }
    )

    // BMD-1024 AC1, as ruled by the team: "Post intervention" without a hyphen
    // and "Trading rules" with a lower-case r.
    //
    // Arrives by clicking the area summary's Trading rules child (BMD-1025
    // AC5) rather than by URL: every other page only asserts that child's
    // href, so this is the one place it is followed.
    test(
      'the left navigation expands Area habitats with Trading rules current',
      { tag: '@regression' },
      async ({ page, areaSummaryPage, areaTradingSummaryPage }) => {
        await areaSummaryPage.open(project.id)
        await areaSummaryPage.navLink(TRADING_RULES_NAV_CHILD).click()
        await expect(page).toHaveURL(
          new RegExp(`/projects/${project.id}/area-trading-summary$`)
        )

        await expect(areaTradingSummaryPage.navLink(SUMMARY)).toBeVisible()
        await expect(
          areaTradingSummaryPage.navLink(AREA_HABITATS)
        ).toBeVisible()
        await expect(areaTradingSummaryPage.areaNavChildren()).toHaveText([
          BASELINE_NAV_CHILD,
          POST_INTERVENTION_NAV_CHILD,
          TRADING_RULES_NAV_CHILD
        ])
        await expect(
          areaTradingSummaryPage.navItem(TRADING_RULES_NAV_CHILD)
        ).toHaveAttribute('aria-current', 'page')
        await expect(
          areaTradingSummaryPage.navLink(TRADING_RULES_NAV_CHILD)
        ).toHaveCount(0)

        // Conditional items: this pair has hedgerows and no rivers.
        await expect(areaTradingSummaryPage.navLink(HEDGEROWS)).toBeVisible()
        await expect(areaTradingSummaryPage.navLink(WATERCOURSES)).toHaveCount(
          0
        )
      }
    )

    // Sole real-data witness for the band statuses
    // (`tradingRuleStatuses.areaHabitats.medium` / `.low`). The BMD-1008 tests
    // render only `overall`, on other pages. The Medium "Met" and Low "Not met"
    // branches are rule-tested in backend area-trading-rule-statuses.test.js and
    // rendered in the frontend controller test; a variant here would add an
    // upload, not coverage.
    test(
      'the trading summary shows Medium "Not met" and Low "Met"',
      { tag: '@regression' },
      async ({ areaTradingSummaryPage }) => {
        await areaTradingSummaryPage.open(project.id)

        await expect(
          areaTradingSummaryPage.statusSection.getByRole('columnheader')
        ).toHaveText(['Distinctiveness group', 'Status'])
        await expectStatusTag(
          areaTradingSummaryPage.statusTag('Medium'),
          STATUS_NOT_MET
        )
        await expectStatusTag(
          areaTradingSummaryPage.statusTag('Low'),
          STATUS_MET
        )
      }
    )

    test(
      'the Medium section shows the deficit tile and a grid per broad habitat',
      { tag: '@regression' },
      async ({ areaTradingSummaryPage }) => {
        await areaTradingSummaryPage.open(project.id)

        expect(await areaTradingSummaryPage.mediumDeficitValue()).toBe(
          '-153.69 units'
        )
        await expectStatusTag(
          areaTradingSummaryPage.mediumDeficitTag(),
          STATUS_NOT_MET
        )

        await expect(
          areaTradingSummaryPage.broadHabitatHeading('Grassland')
        ).toBeVisible()
        const grid = await areaTradingSummaryPage.readGridContaining(
          areaTradingSummaryPage.mediumSection,
          'Other neutral grassland'
        )
        expect(grid).toEqual({
          headers: ['Habitat type', 'Unit change'],
          rows: [
            ['Other neutral grassland', '-153.69'],
            [TOTAL_BROAD_HABITAT_CHANGE, '-153.69']
          ]
        })

        // No Medium intertidal habitat in this pair, so no merged grid.
        await expect(
          areaTradingSummaryPage.broadHabitatHeading(INTERTIDAL_HEADING)
        ).toHaveCount(0)
      }
    )

    test(
      'the Low section shows its three tiles and the Low habitat grid',
      { tag: '@regression' },
      async ({ areaTradingSummaryPage }) => {
        await areaTradingSummaryPage.open(project.id)

        expect(
          await areaTradingSummaryPage.lowTileValue(LOW_TILES.netChange)
        ).toBe('166.54 units')
        expect(
          await areaTradingSummaryPage.lowTileValue(LOW_TILES.mediumSurplus)
        ).toBe('0.00 units')
        expect(
          await areaTradingSummaryPage.lowTileValue(LOW_TILES.cumulativeSurplus)
        ).toBe('166.54 units')
        // BMD-1029 (frontend PR#387): the cumulative tile carries the Low
        // band's status. The other two tiles carry none.
        await expectStatusTag(
          areaTradingSummaryPage.lowTileTag(LOW_TILES.cumulativeSurplus),
          STATUS_MET
        )
        await expect(
          areaTradingSummaryPage.lowTileTag(LOW_TILES.netChange)
        ).toHaveCount(0)

        const grid = await areaTradingSummaryPage.readGridContaining(
          areaTradingSummaryPage.lowSection,
          'Modified grassland'
        )
        expect(grid).toEqual({
          headers: ['Broad habitat', 'Habitat type', 'On-site unit change'],
          rows: [
            ['Grassland', 'Modified grassland', '166.54'],
            [TOTAL_ON_SITE_UNIT_CHANGE, '', '166.54']
          ]
        })
      }
    )

    // BMD-1024 AC8. The frontend asserts the hrefs in mocked markup; this
    // proves the page emits them for a real project.
    // Each href is followed once elsewhere, and the builder takes only the
    // project and the current href, so the click does not depend on the page:
    // Summary, Hedgerows and Watercourses from area-summary.spec.js; Area
    // habitats from the project summary (area-summary.spec.js); and each
    // section's Baseline, Post intervention
    // and Trading rules children from that section's own summary page (the
    // "both triggers" and entry-point tests in each destination's spec). The "Upload file" href is asserted
    // in the first test above; following it is project-summary.spec.js's job.
    test(
      'each left-navigation link points at its page',
      { tag: '@regression' },
      async ({ areaTradingSummaryPage }) => {
        await areaTradingSummaryPage.open(project.id)

        for (const [linkText, path] of [
          [SUMMARY, 'project-summary'],
          [AREA_HABITATS, 'area-summary'],
          [BASELINE_NAV_CHILD, 'area-baseline'],
          [POST_INTERVENTION_NAV_CHILD, 'area-post-intervention'],
          [HEDGEROWS, 'hedgerows-summary']
        ]) {
          await expect(
            areaTradingSummaryPage.navLink(linkText),
            linkText
          ).toHaveAttribute('href', `/projects/${project.id}/${path}`)
        }
      }
    )
  })

  // ─── Intertidal project ──────────────────────────────────────────────────────
  //
  // harness valid/IGGI pair. Only the intertidal row is pinned: the IGGI parcel
  // is Retained, so it nets to 0.00 whatever the engine does. The pair's other
  // figures moved when the engine changed between 2026-09-28 and 2026-10-01, and
  // its Medium verdict rests on a deficit that renders as "0.00 units" beside
  // "Not met" — precision a journey test should not pin.
  //
  // The suite uploads every-retention.gpkg, whose IGGI is the Created vertical
  // area habitat V003: a priced gain (+0.07 today), which the engine could
  // move. So it checks the merged grid's shape and that the gain is positive
  // and is the group's whole total, not the figure.

  test.describe('Area trading summary — intertidal project', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    let project
    test.beforeAll(async ({ browser }) => {
      project = await getEveryVerticalRetentionProject(browser)
    })

    // Sole witness for the intertidal merge on real data. The engine merges the
    // two intertidal broad habitats into "Intertidal sediment and hard
    // structures" (bng-library area-trading-rules.mjs); that is tested only on
    // the synthetic worked example, and the frontend renders it only from a
    // mocked literal. Do not delete without a backend integration test that
    // uploads an intertidal fixture and asserts the merged entry.
    test(
      'merges the intertidal broad habitats into one grid',
      { tag: '@regression' },
      async ({ areaTradingSummaryPage }) => {
        await areaTradingSummaryPage.open(project.id)

        await expect(
          areaTradingSummaryPage.broadHabitatHeading(INTERTIDAL_HEADING)
        ).toBeVisible()
        // Merged, so no grid under the habitat's own broad habitat.
        await expect(
          areaTradingSummaryPage.broadHabitatHeading(
            'Intertidal hard structures'
          )
        ).toHaveCount(0)

        const grid = await areaTradingSummaryPage.readGridContaining(
          areaTradingSummaryPage.mediumSection,
          IGGI_HABITAT_TYPE
        )

        expect(grid.headers).toEqual([
          'Broad habitat',
          'Habitat type',
          'On-site unit change'
        ])
        expect(grid.rows.map(([broad, type]) => [broad, type])).toEqual([
          ['Intertidal hard structures', IGGI_HABITAT_TYPE],
          [TOTAL_BROAD_HABITAT_CHANGE, '']
        ])
        const [iggiChange, totalChange] = grid.rows.map((row) => row[2])
        expect(iggiChange).toMatch(UNIT_CHANGE_2DP)
        expect(Number(iggiChange)).toBeGreaterThan(0)
        // The only habitat in the group, so it is the whole total.
        expect(totalChange).toBe(iggiChange)
      }
    )

    test(
      'lists Watercourses in the navigation, linking to the watercourses summary',
      { tag: '@regression' },
      async ({ areaTradingSummaryPage, browser }) => {
        // every-retention.gpkg has no watercourses, so this uses the default
        // site.
        const withWatercourses = await getDefaultSiteProject(browser)
        await areaTradingSummaryPage.open(withWatercourses.id)

        await expect(
          areaTradingSummaryPage.navLink(WATERCOURSES)
        ).toHaveAttribute(
          'href',
          `/projects/${withWatercourses.id}/watercourses-summary`
        )
      }
    )
  })

  // ─── A band with no habitats (BMD-1263 AC3) ──────────────────────────────────
  //
  // A band is listed only where the site has an area habitat of it with a
  // habitat type, in the baseline or in post-intervention. The frontend renders
  // that from a mocked figures list (area-trading-summary/controller.test.js)
  // and the backend tests which habitat types it lists on documents it builds
  // itself (enrich-post-intervention-area-trading-rules.test.js). These are the
  // only witnesses, from a real upload, that a site with no habitat of a band
  // shows no row, tile or grid for it. Individual trees and vertical area
  // habitats are area habitats, so the no-Medium site has no tree and the
  // no-Low site no vertical area habitat. Figures are the backend's for the
  // copies in test/example-files/service-template/, read on 2026-12-17.
  test.describe(
    'Area trading summary — a band with no habitats',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // area-habitats-no-medium.gpkg: three Low parcels and three Low vertical
      // area habitats. The Low crop H001 is replaced by a lower-scoring one,
      // so the Low band is in deficit with nothing above it to carry down.
      test('a site with no Medium area habitat lists the Low band alone', async ({
        browser,
        areaTradingSummaryPage
      }) => {
        const project = await getAreaHabitatsNoMediumProject(browser)
        await areaTradingSummaryPage.open(project.id)

        expect(await areaTradingSummaryPage.bandNames()).toEqual(['Low'])
        // No Medium heading, tile or broad habitat grid, the merged
        // intertidal one included: all are in the Medium section.
        await expect(areaTradingSummaryPage.mediumSection).toHaveCount(0)
        await expect(areaTradingSummaryPage.lowSection).toBeVisible()
        await expectStatusTag(
          areaTradingSummaryPage.statusTag('Low'),
          STATUS_NOT_MET
        )
        expect(
          await areaTradingSummaryPage.lowTileValue(LOW_TILES.netChange)
        ).toBe('-23.86 units')
        // The tile stays, at 0.00, though the site has no Medium band.
        expect(
          await areaTradingSummaryPage.lowTileValue(LOW_TILES.mediumSurplus)
        ).toBe('0.00 units')
        expect(
          await areaTradingSummaryPage.lowTileValue(LOW_TILES.cumulativeSurplus)
        ).toBe('-23.86 units')
        await expectStatusTag(
          areaTradingSummaryPage.lowTileTag(LOW_TILES.cumulativeSurplus),
          STATUS_NOT_MET
        )
      })

      // area-habitats-no-low.gpkg: three Medium parcels and the site's trees,
      // with no vertical area habitat. The Cropland margin H001 is replaced by
      // a lower-scoring one, so Cropland is in deficit.
      test('a site with no Low area habitat lists the Medium band alone', async ({
        browser,
        areaTradingSummaryPage
      }) => {
        const project = await getAreaHabitatsNoLowProject(browser)
        await areaTradingSummaryPage.open(project.id)

        expect(await areaTradingSummaryPage.bandNames()).toEqual(['Medium'])
        // No Low heading, tiles or grid.
        await expect(areaTradingSummaryPage.lowSection).toHaveCount(0)
        await expect(areaTradingSummaryPage.mediumSection).toBeVisible()
        await expectStatusTag(
          areaTradingSummaryPage.statusTag('Medium'),
          STATUS_NOT_MET
        )
        expect(await areaTradingSummaryPage.mediumDeficitValue()).toBe(
          '-47.72 units'
        )
        await expectStatusTag(
          areaTradingSummaryPage.mediumDeficitTag(),
          STATUS_NOT_MET
        )
        await expect(
          areaTradingSummaryPage.broadHabitatHeading('Cropland')
        ).toBeVisible()
      })
    }
  )

  // ─── Incomplete habitats (BMD-1263 AC1, AC2, AC4) ────────────────────────────
  //
  // An Incomplete habitat with a habitat type counts like a Complete one, at
  // the units saved for it; one with no habitat type does not count. The files
  // of the first two tests are the default site with one Created habitat
  // changed, so each figure there is read against the default site's:
  // Allotments 5.81 and Urban tree −0.54. Figures read on 2026-12-17.
  test.describe(
    'Area trading summary — Incomplete habitats',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // area-created-no-condition-or-timing.gpkg: H005, Created as Allotments,
      // is Incomplete, saved at 0 units, beside the site's Complete
      // Allotments. The type is listed once, for both, and nothing on the
      // page says one of them is Incomplete.
      test('an Incomplete habitat is counted with the Complete ones of its type, and not marked', async ({
        browser,
        page,
        areaTradingSummaryPage
      }) => {
        const project = await getAreaCreatedIncompleteProject(browser)
        await areaTradingSummaryPage.open(project.id)

        expect(await areaTradingSummaryPage.bandNames()).toEqual([
          'Medium',
          'Low'
        ])
        const grid = await areaTradingSummaryPage.readGridContaining(
          areaTradingSummaryPage.lowSection,
          'Allotments'
        )
        expect(
          grid.rows.filter(([, habitatType]) => habitatType === 'Allotments')
        ).toEqual([['Urban', 'Allotments', '0.82']])
        expect(grid.rows.at(-1)).toEqual([
          TOTAL_ON_SITE_UNIT_CHANGE,
          '',
          '-5.81'
        ])
        expect(
          await areaTradingSummaryPage.lowTileValue(LOW_TILES.netChange)
        ).toBe('-5.81 units')
        await expect(page.getByRole('main')).not.toContainText(INCOMPLETE)
      })

      // tree-created-no-habitat-type.gpkg: T005, a newly planted tree, has no
      // habitat type. Its units are in no figure: Urban tree reads the
      // default site's −0.54 less the 0.16 the tree would have added.
      test('an Incomplete habitat with no habitat type is left out of the figures', async ({
        browser,
        areaTradingSummaryPage
      }) => {
        const project = await getTreeCreatedNoHabitatTypeProject(browser)
        await areaTradingSummaryPage.open(project.id)

        const grid = await areaTradingSummaryPage.readGridContaining(
          areaTradingSummaryPage.mediumSection,
          'Urban tree'
        )
        expect(grid.rows).toEqual([
          ['Rural tree', '-0.39'],
          ['Urban tree', '-0.70'],
          [TOTAL_BROAD_HABITAT_CHANGE, '-1.10']
        ])
        expect(await areaTradingSummaryPage.mediumDeficitValue()).toBe(
          '-56.43 units'
        )
      })

      // AC1 and AC4. area-habitats-no-medium.gpkg lists the Low band alone
      // until its Created H001 becomes a Medium grassland with no target
      // condition: Incomplete, saved at 0 units, and the only habitat of the
      // Medium band. With its habitat type cleared it cannot be grouped, so
      // the band goes again.
      //
      // Sole witness, for area habitats, that an Incomplete habitat is counted
      // at all: in the tests above the same page renders whether it is or not,
      // as its type is listed for Complete habitats or it has none. The rule
      // is tested on built documents in the backend's
      // enrich-post-intervention-area-trading-rules.test.js and
      // post-intervention-area-edit.test.js; none of its integration tests
      // saves an Incomplete habitat and reads the trading figures. Deleting
      // this leaves no test that a real one reaches the page.
      test('an Incomplete habitat brings its band onto the page, and clearing its habitat type takes the band away', async ({
        browser,
        page,
        areaTradingSummaryPage: trading,
        areaPostInterventionPage: areaPage,
        postInterventionHabitatDetailsPage: details
      }) => {
        test.setTimeout(EDIT_TEST_TIMEOUT)
        // Not the shared project of the no-Medium test, as this one edits it.
        const project = await buildPostInterventionOnlyProject(
          browser,
          AREA_HABITATS_NO_MEDIUM
        )
        const ref = 'H001'
        const openHabitat = async () => {
          await trading.navLink(POST_INTERVENTION_NAV_CHILD).click()
          await areaPage.tab(CREATED).click()
          await areaPage.refLink(CREATED, ref).click()
        }
        const saveIncompleteAndOpenTrading = async () => {
          await details.saveButton.click()
          await expect(areaPage.heading).toBeVisible()
          await areaPage.tab(CREATED).click()
          expect(await areaPage.rowByRef(CREATED, ref)).toMatchObject({
            Status: INCOMPLETE
          })
          await areaPage.navLink(TRADING_RULES_NAV_CHILD).click()
          await expect(trading.heading).toBeVisible()
        }
        await trading.open(project.id)
        expect(await trading.bandNames()).toEqual(['Low'])

        await openHabitat()
        await details.broadHabitatSelect.selectOption('Grassland')
        await details.habitatTypeSelect.selectOption('Other neutral grassland')
        await details.targetConditionSelect.selectOption('')
        await saveIncompleteAndOpenTrading()

        expect(await trading.bandNames()).toEqual(['Medium', 'Low'])
        await expectStatusTag(trading.statusTag('Medium'), STATUS_MET)
        expect(await trading.mediumDeficitValue()).toBe('0.00 units')
        await expect(trading.broadHabitatHeading('Grassland')).toBeVisible()
        const grid = await trading.readGridContaining(
          trading.mediumSection,
          'Other neutral grassland'
        )
        expect(grid.rows).toEqual([
          ['Other neutral grassland', '0.00'],
          [TOTAL_BROAD_HABITAT_CHANGE, '0.00']
        ])
        await expect(page.getByRole('main')).not.toContainText(INCOMPLETE)

        await openHabitat()
        await details.habitatTypeSelect.selectOption('')
        await saveIncompleteAndOpenTrading()

        expect(await trading.bandNames()).toEqual(['Low'])
        await expect(trading.mediumSection).toHaveCount(0)
      })
    }
  )
})
