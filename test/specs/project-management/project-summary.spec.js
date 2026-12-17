import { readFile } from 'node:fs/promises'

import { test, expect } from '@fixtures'
import { HEDGEROWS_TRADING_SUMMARY_PATH } from '@pages/hedgerows-trading-summary.page.js'
import {
  ProjectSummaryPage,
  SITE_DETAILS_RED_LINE_AREA_LABEL,
  SITE_DETAILS_TARGET_LABEL
} from '@pages/project-summary.page.js'
import { WATERCOURSES_TRADING_SUMMARY_PATH } from '@pages/watercourses-trading-summary.page.js'
import {
  STORAGE_STATE,
  NO_PROJECTS_STORAGE_STATE,
  skipInE2e,
  baseUrl
} from '@utils/env.js'
import {
  describeRoleEnforcement,
  describeUnauthenticatedAccess
} from '@utils/access-checks.js'
import { setupProject } from '@utils/project-helpers.js'
import {
  getAdvanceAndDelayEveryLayerProject,
  getAreaTradingDeficitBaselineProject,
  getAreaTradingDeficitProject,
  getBaselineStageIncompleteProject,
  getDataCompleteProject,
  getDefaultSiteBaselineProject,
  getDefaultSiteProject,
  getNetGainMetProject,
  getNoRetainedAreaProject,
  getTradingAllMetProject,
  getVeryLowHedgerowLostProject,
  getWatercourseDegradedBaselineProject,
  getWatercourseDegradedProject,
  getWatercourseEnhancedShorterProject,
  getWatercourseEnhancementUnitLossProject,
  getWatercoursesCreatedOnlyProject
} from '@utils/run-projects.js'
import { openPiTabFor } from '@utils/post-intervention-grid.js'
import {
  WATERCOURSE_UNIT_LOSS_ACTION,
  WATERCOURSE_UNIT_LOSS_ERROR,
  watercourseUnitLossActionLink
} from '@utils/habitat-error-texts.js'
import { SMALL_SITE_BASELINE } from '@utils/service-template-files.js'
import {
  noBaselineSummaryRedirectHref,
  uploadFileHref
} from '@utils/upload-file-navigation.js'
import {
  STATUS_INCOMPLETE,
  VIEW_TRADING_RULES
} from '@utils/unit-type-labels.js'
import { reportPdfPath } from '@utils/report-navigation.js'
import {
  expectStatusTag,
  STATUS_MET,
  STATUS_NOT_MET
} from '@utils/unit-type-tiles.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
const PROJECT_LABEL = 'Project summary test'
const UPLOAD_TIMEOUT = 120_000
const HTTP_BAD_REQUEST = 400
const HTTP_NOT_FOUND = 404
const VALID_UUID_V4 = 'aaaaaaaa-bbbb-4ccc-bddd-eeeeeeeeeeee'
const UNKNOWN_UUID_V4 = 'aaaaaaaa-bbbb-4ccc-bddd-ffffffffffff'

const AREA_HABITATS = 'Area habitats'
const HEDGEROWS = 'Hedgerows'
const WATERCOURSES = 'Watercourses'
const UNIT_TYPES = [AREA_HABITATS, HEDGEROWS, WATERCOURSES]

// BMD-854 made the unit-type sections conditional on the project having data
// for that type. Every describe built on `getWatercourseDegradedBaselineProject`
// sees these two sections and no Hedgerows one: it is the degraded
// watercourse's baseline-stage file, one area habitat and four watercourses,
// no hedgerows.
const BASELINE_ONLY_UNIT_TYPES = [AREA_HABITATS, WATERCOURSES]

// The unit types whose units fall in the post-intervention variant's project.
// The default site's hedgerows gain 13.95%, so only area habitats and
// watercourses lose units.
const NET_LOSS_UNIT_TYPES = [AREA_HABITATS, WATERCOURSES]

// BMD-854 also removed the old casing mismatch: the navigation used to label
// its area entry "Area Habitats" while the section heading read "Area
// habitats". `buildUnitTypeNavigation` now shares the section's constant, so
// both read "Area habitats" — which is why the nav assertions below reuse the
// section labels directly rather than keeping a separate NAV_ITEMS list.

// The Actions table's rows (BMD-1111), above its download row (BMD-1141).
const ACTION_NOTE =
  '(Entries may have been removed as part of the data validation process)'
const DOWNLOAD_ACTION = 'Download metric calculation spreadsheet'
const BASELINE_ACTIONS = [
  {
    description: `1 incomplete baseline area habitat record. ${ACTION_NOTE}`,
    link: 'View baseline area habitats list',
    path: 'area-baseline'
  },
  {
    description: `1 incomplete baseline hedgerow habitat record. ${ACTION_NOTE}`,
    link: 'View baseline hedgerows list',
    path: 'hedgerows-baseline'
  },
  {
    description: `1 incomplete baseline watercourse habitat record. ${ACTION_NOTE}`,
    link: 'View baseline watercourses list',
    path: 'watercourses-baseline-summary'
  }
]
const PROJECT_DETAILS_ACTION = 'Complete your project details'
// BMD-1202: "{count} flag(s) to review", linking to the Flags page.
const FLAGS_ACTION = expect.stringMatching(/^\d+ flags? to review$/)
const PROJECT_DETAILS_ACTION_LINK = 'View and update project details'
// BMD-1141: the workbook is a zip, and only the macro-enabled one carries the
// VBA project part, as the backend's integration test checks it.
const ZIP_MAGIC = 'PK'
const MACROS_PART = 'xl/vbaProject.bin'
const METRIC_FORMATS = [
  { format: 'xlsm', hasMacros: true, linkText: 'Macro enabled (.xlsm)' },
  { format: 'xlsx', hasMacros: false, linkText: 'Macro disabled (.xlsx)' }
]
// Each link's visually hidden suffix, so a screen reader hears what it gets.
const METRIC_LINK_SUFFIX = ' metric calculation spreadsheet'
// The frontend names the file with the user's date, London's (en-CA formats
// it YYYY-MM-DD).
const LONDON_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})
function metricPath(projectId, format) {
  return `/projects/${projectId}/metric.${format}`
}
// The five details a project needs before it is complete. The project name is
// set when the project is created; the other four are entered here. The
// planning application's reference and type are optional and left blank.
const MANDATORY_PROJECT_DETAILS = {
  surveyCompletedBy: 'A Surveyor',
  day: '1',
  month: '6',
  year: '2026',
  applicant: 'An Applicant',
  localPlanningAuthority: 'Adur LPA'
}
const ENHANCED_TAB = 'Enhanced'
const CREATED_TAB = 'Created'
// The post-intervention rows' unit types, in row order, with how many
// Incomplete habitats advance-delay-both-set-every-layer.gpkg gives each: one
// Enhanced and one Created, so every row reads "record". The default site's
// R005 made two Created watercourses until BMD-1207 saved its blank timing as
// 0, so the plural wording is left to frontend action-rows.test.js. `fixture`
// names the page object that reads the list each row links to.
const POST_INTERVENTION_UNITS = [
  {
    recordNoun: 'area habitat',
    listNoun: 'area habitats',
    pagePath: 'area-post-intervention',
    fixture: 'areaPostInterventionPage',
    enhancedCount: 1,
    createdCount: 1
  },
  {
    recordNoun: 'hedgerow habitat',
    listNoun: 'hedgerows',
    pagePath: 'hedgerows-post-intervention',
    fixture: 'hedgerowsPostInterventionPage',
    enhancedCount: 1,
    createdCount: 1
  },
  {
    recordNoun: 'watercourse habitat',
    listNoun: 'watercourses',
    pagePath: 'watercourses-post-intervention',
    fixture: 'watercoursesPostInterventionPage',
    enhancedCount: 1,
    createdCount: 1
  }
]
// Enhanced rows before Created rows, as AC2 and AC4 give.
const POST_INTERVENTION_ACTIONS = [ENHANCED_TAB, CREATED_TAB].flatMap((tab) =>
  POST_INTERVENTION_UNITS.map((unit) => {
    const count = tab === CREATED_TAB ? unit.createdCount : unit.enhancedCount
    return {
      tab,
      count,
      description: `${count} incomplete ${tab.toLowerCase()} ${unit.recordNoun} record. ${ACTION_NOTE}`,
      link: `View ${tab.toLowerCase()} ${unit.listNoun} list`,
      path: `${unit.pagePath}#${tab.toLowerCase()}`,
      fixture: unit.fixture
    }
  })
)

const ZERO_UNITS = '0.00 units'
const UNITS_2DP = /^\d+\.\d{2} units$/

// The site details area tile (BMD-1252): `formatSummaryAreaSize` — 2 dp, `ha`
// suffix, no space.
const HECTARES_2DP = /^\d+\.\d{2}ha$/
const hectares = (value) => Number(value.replace('ha', ''))
// The ref of a special area habitat on the area habitats grid: an individual
// tree (T…) or a vertical area habitat (V…, a green wall or an intertidal hard
// structure). The metric leaves both out of the site area.
const SPECIAL_HABITAT_REF = /^[TV]\d+$/
const TREE_REF = /^T\d+$/
// The tile rounds to 2 dp, and the grid's sizes to 4, so the two can differ
// by up to one rounding step of the tile.
const AREA_TILE_TOLERANCE_HA = 0.01

const TILE_BASELINE = 'On-site baseline'
const TILE_POST_INTERVENTION = 'On-site post intervention'
// BMD-852: the same tile is headed differently once post-intervention data
// exists — "post-intervention" gains a hyphen. Tiles are looked up by their
// visible heading, so using the wrong one fails as a missing element rather
// than a wrong value. See "Known deviations" in the flow doc.
const TILE_POST_INTERVENTION_WITH_PI = 'On-site post-intervention'
const TILE_NET_UNIT_CHANGE = 'Total on-site net unit change'
const TILE_NET_PERCENTAGE = 'Total on-site net percentage change'

const VIEW_ON_SITE_POST_INTERVENTION = 'View on-site post intervention'
// BMD-897 (frontend PR#238, 2026-08-25): a unit type present ONLY in the
// post-intervention document has no baseline to divide by, so its percentage
// tile reads this literal rather than the non-finite "N/A" — and its baseline
// tile drops its action line entirely.
const POST_INTERVENTION_ONLY_PERCENTAGE = 'Not applicable'
const NET_PERCENTAGE_NOT_MET = '-100.00%'
// The ticket specifies the "Not met" status as having a red background; the
// GOV.UK red tag modifier is what paints it.
const RED_TAG_CLASS = /govuk-tag--red/
const GREEN_TAG_CLASS = /govuk-tag--green/
// Both tags in a unit-type section match this. Since BMD-1008 an area-habitats
// section holds two of them, which is why every tag locator is tile-scoped.
const TAG_TEXT = /^(Met|Not met)$/

// The shared projects come from @utils/run-projects.js, so the unit-type
// drill-down specs share them rather than each paying for their own upload.
// The baseline-only project has area habitats and watercourses but no
// hedgerows, so one upload covers both the populated-section and the absent-
// section rendering; the all-unit-types project gives the populated Hedgerows
// section a real-data witness.

const NET_GAIN_TARGET_PERCENTAGE = 10

// Asserts the status tag matches the percentage the page actually rendered, so
// one helper proves both branches of the BMD-852 threshold rule.
async function expectStatusMatchesPercentage(projectSummaryPage, label) {
  const percentage = await projectSummaryPage.tileValue(
    label,
    TILE_NET_PERCENTAGE
  )
  expect(percentage).toMatch(/^-?\d+\.\d{2}%$/)

  const met = Number.parseFloat(percentage) >= NET_GAIN_TARGET_PERCENTAGE
  const tag = projectSummaryPage.statusTag(label)
  await expect(tag).toHaveText(met ? 'Met' : 'Not met')
  await expect(tag).toHaveClass(met ? GREEN_TAG_CLASS : RED_TAG_CLASS)

  return Number.parseFloat(percentage)
}

// Post-intervention sections source every figure from the backend. Asserting
// the three together is what makes a renamed or mixed-up field detectable: the
// net unit change has to equal post-intervention minus baseline for the *same*
// habitat type, which no single-field assertion can catch.
async function expectCoherentPostInterventionUnits(projectSummaryPage, label) {
  const baseline = await projectSummaryPage.tileUnits(label, TILE_BASELINE)
  const postIntervention = await projectSummaryPage.tileUnits(
    label,
    TILE_POST_INTERVENTION_WITH_PI
  )
  const netUnitChange = await projectSummaryPage.tileUnits(
    label,
    TILE_NET_UNIT_CHANGE
  )

  // BMD-852 AC1-3 specify the post-intervention total "to 15 significant
  // figures, 2 decimal places, rounded". Asserted on the rendered string —
  // the numeric checks below would pass just as happily on "161.264 units".
  expect(
    await projectSummaryPage.tileValue(label, TILE_POST_INTERVENTION_WITH_PI)
  ).toMatch(UNITS_2DP)

  expect(baseline).toBeGreaterThan(0)
  expect(postIntervention).toBeGreaterThan(0)
  // Both sides are rendered to 2dp, so the difference can be off by up to 0.01.
  expect(netUnitChange).toBeCloseTo(postIntervention - baseline, 1)
}

async function expectPopulatedUnitType(projectSummaryPage, label) {
  const tag = projectSummaryPage.statusTag(label)

  expect(
    await projectSummaryPage.tileUnits(label, TILE_BASELINE)
  ).toBeGreaterThan(0)
  expect(await projectSummaryPage.tileValue(label, TILE_NET_PERCENTAGE)).toBe(
    NET_PERCENTAGE_NOT_MET
  )
  await expect(tag).toBeVisible()
  await expect(tag).toHaveClass(RED_TAG_CLASS)
}

// BMD-898: a unit type with no features in either document disappears from the
// left navigation and the main page together. The unit types the project DOES
// have data for are asserted too — without that half, a blank or errored page
// would satisfy the absence checks on its own.
async function expectUnitTypeSuppressed(projectSummaryPage, absent, present) {
  for (const label of present) {
    await expect(projectSummaryPage.navItem(label)).toBeVisible()
    await expect(projectSummaryPage.sectionHeading(label)).toBeVisible()
  }

  await expect(projectSummaryPage.navItem(absent)).toHaveCount(0)
  await expect(
    projectSummaryPage.navigation.getByRole('link', { name: absent })
  ).toHaveCount(0)
  // The section region as well as its heading: `appUnitTypeSummary` renders no
  // <h2> when it is handed no headingHref, so a heading-only check could pass
  // while the section itself still rendered.
  await expect(projectSummaryPage.sectionHeading(absent)).toHaveCount(0)
  await expect(projectSummaryPage.unitSection(absent)).toHaveCount(0)
}

// BMD-897 AC1/AC2, the half of the section that goes quiet when a unit type has
// no baseline to compare against: a literal instead of a percentage, no status
// tag, and a baseline tile that loses its action line entirely. Two of the
// three are absences, so they are asserted with a count rather than by looking
// for different text.
//
// The ACs also enumerate the Trading Rules tile. It is deliberately not
// asserted here: `tradingRules` is an unbranched literal in `buildUnitSummary`,
// identical in every variant, and the deferred-elements describe below already
// witnesses it from real data. One witness per family, not one per variant.
async function expectPostInterventionOnlySuppressedTiles(
  projectSummaryPage,
  label
) {
  expect(await projectSummaryPage.tileValue(label, TILE_BASELINE)).toBe(
    ZERO_UNITS
  )
  expect(await projectSummaryPage.tileValue(label, TILE_NET_PERCENTAGE)).toBe(
    POST_INTERVENTION_ONLY_PERCENTAGE
  )
  await expect(projectSummaryPage.statusTag(label)).toHaveCount(0)
  await expect(projectSummaryPage.viewOnSiteBaselineText(label)).toHaveCount(0)
}

// The other half: the two tiles that do carry a figure.
//
// Note the tile heading. BMD-897 treats post-intervention-only as NOT a
// standard intervention, so this variant keeps the UNHYPHENATED "On-site post
// intervention" wording even though post-intervention data exists — reading the
// tile through it is what proves `postInterventionOnly` reached
// `buildPostInterventionSummary` at all. The hyphenated constant would fail
// here as a missing element rather than a wrong value.
//
// The action link no longer sets this variant apart. Until BMD-919/921
// (frontend PR#353, 2026-10-02) it carried the "Upload on-site post
// intervention file" link; it now carries the unit type's own View link to its
// post-intervention page, exactly as the standard both-documents tile does. The
// unhyphenated heading, "Not applicable" and the missing tag are what still
// distinguish it. The upload link is asserted ABSENT so a revert of #353 shows
// up here, and the View link through each type's own locator, because each
// names its unit type and a wrong label would otherwise find nothing quietly.
const POST_INTERVENTION_ONLY_LINK = {
  [HEDGEROWS]: (page) =>
    page.viewOnSiteHedgerowsPostInterventionLink(HEDGEROWS),
  [WATERCOURSES]: (page) =>
    page.viewOnSiteWatercoursesPostInterventionLink(WATERCOURSES)
}
const POST_INTERVENTION_PATH = {
  [HEDGEROWS]: 'hedgerows-post-intervention',
  [WATERCOURSES]: 'watercourses-post-intervention'
}

async function expectPostInterventionOnlyGain(
  projectSummaryPage,
  label,
  projectId
) {
  const postIntervention = await projectSummaryPage.tileValue(
    label,
    TILE_POST_INTERVENTION
  )
  const netUnitChange = await projectSummaryPage.tileValue(
    label,
    TILE_NET_UNIT_CHANGE
  )

  // Asserted on the rendered strings. The ACs specify 2 decimal places, and the
  // numeric read below would accept "1.0642 units" just as happily.
  expect(postIntervention).toMatch(UNITS_2DP)
  expect(netUnitChange).toMatch(UNITS_2DP)
  // The ACs state this equality holds "by definition", the baseline being zero.
  // Asserting the two tiles against each other is what makes a mixed-up habitat
  // type detectable: each is a positive number on its own either way.
  expect(netUnitChange).toBe(postIntervention)
  expect(
    await projectSummaryPage.tileUnits(label, TILE_POST_INTERVENTION)
  ).toBeGreaterThan(0)

  await expect(
    projectSummaryPage.uploadPostInterventionLink(label)
  ).toHaveCount(0)
  await expect(
    POST_INTERVENTION_ONLY_LINK[label](projectSummaryPage)
  ).toHaveAttribute(
    'href',
    `/projects/${projectId}/${POST_INTERVENTION_PATH[label]}`
  )
}

test.describe('project-management', { tag: '@project-management' }, () => {
  // Serial mode keeps the shared upload above from racing the other uploads in
  // this file's worker.
  test.describe.configure({ mode: 'serial' })

  // ─── Page content ───────────────────────────────────────────────────────────

  test.describe('Project summary — page content', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    let project
    test.beforeAll(async ({ browser }) => {
      project = await getWatercourseDegradedBaselineProject(browser)
    })

    // BMD-854 (frontend PR#237, 2026-08-25) made the unit-type sections
    // CONDITIONAL. `buildProjectSummary` filters on a `visible` flag: area
    // habitats always renders, hedgerows and watercourses only when
    // `projectHasHabitatData(project, type)` finds a non-empty array on the
    // baseline or the post-intervention document. The same condition drives
    // the left-hand navigation, so the nav is two to four items, not four.
    //
    // This project has area habitats and watercourses but no hedgerows, so it
    // is the witness for both branches at once — two sections present, one
    // absent.
    // Before BMD-854 all three rendered unconditionally and the absent one
    // showed N/A / 0.00 units, which is why this test used to loop over all
    // three; that state is no longer reachable this way.
    test(
      'summary renders the caption, heading and navigation, with a unit-type section only where the project has data',
      { tag: ['@smoke', '@happy-path', '@cross-browser'] },
      async ({ projectSummaryPage, page }) => {
        await projectSummaryPage.open(project.id)

        await expect(page).toHaveTitle(/^Summary - /)
        await expect(projectSummaryPage.heading).toBeVisible()
        await expect(projectSummaryPage.caption(project.name)).toBeVisible()
        await expect(projectSummaryPage.uploadFileButton).toBeVisible()
        await expect(projectSummaryPage.navigation).toBeVisible()
        // "Summary" is the current page: rendered bold, as a <strong> carrying
        // aria-current, rather than as one of the sibling links.
        await expect(projectSummaryPage.currentNavItem).toHaveAttribute(
          'aria-current',
          'page'
        )

        for (const label of [AREA_HABITATS, WATERCOURSES]) {
          await expect(projectSummaryPage.sectionHeading(label)).toBeVisible()
          await expect(projectSummaryPage.navItem(label)).toBeVisible()
        }

        // The empty Hedgerows layer is dropped from both the page and the nav.
        await expect(projectSummaryPage.sectionHeading(HEDGEROWS)).toHaveCount(
          0
        )
        await expect(projectSummaryPage.navItem(HEDGEROWS)).toHaveCount(0)
      }
    )
  })

  // ─── Unit types absent from both documents (BMD-898) ─────────────────────────
  //
  // `projectHasHabitatData` is an OR across the baseline and post-intervention
  // documents, so a unit type is only suppressed when BOTH are empty for it.
  // Every other post-intervention project in this file drives that OR *true*:
  // they pair a linear-free baseline with a PI file that HAS the type, which
  // renders BMD-897's post-intervention-only variant rather than nothing. The
  // both-empty branch needs a file with no features of the type in either
  // stage.
  //
  // AC1 (baseline only, no hedgerows) is asserted in "page content" above,
  // which already owns that fixture. These three complete the set.
  //
  // Sole witnesses that the both-empty shape reaches the page from real
  // uploads. The frontend unit suite names all four cases explicitly
  // (../bng-metric-frontend/src/server/project-summary/controller.test.js:439)
  // but mocks the backend client and deletes the key from a hand-written
  // payload — it proves the rendering, never that an empty Hedgerows or Rivers
  // layer persists as an empty array. The backend cannot stand in either: its
  // only fixture (integration-tests/fixtures/baseline-complete.gpkg) carries 2
  // hedgerows and 1 river, and both persistence tests assert `length > 0`
  // (baseline-persistence.test.js:51, post-intervention-persistence.test.js:40).
  // Do not delete without adding an empty-layer fixture there first.

  test.describe(
    'Project summary — unit types absent from both documents',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('a baseline with no watercourses drops the Watercourses section and nav item', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getAreaTradingDeficitBaselineProject(browser)
        await projectSummaryPage.open(project.id)

        // The mirror of the no-hedgerows case in "page content": the same rule
        // reached through the other habitat-type string. `buildUnitTypeNavigation`
        // and the controller each call `projectHasHabitatData` once per type, so
        // the hedgerow witness does not cover this call site.
        await expectUnitTypeSuppressed(projectSummaryPage, WATERCOURSES, [
          AREA_HABITATS,
          HEDGEROWS
        ])
      })

      test('hedgerows absent from both documents drops the section and nav item', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getWatercourseDegradedProject(browser)
        await projectSummaryPage.open(project.id)

        // The project really does carry post-intervention data — the tile
        // heading only gains its hyphen in that variant. Without this the test
        // would still pass against a baseline-only project, i.e. against AC1.
        await expect(
          projectSummaryPage.tileHeading(
            AREA_HABITATS,
            TILE_POST_INTERVENTION_WITH_PI
          )
        ).toBeVisible()

        // Watercourses survives on the PI file's Retained rivers, which the
        // upload also derives into the baseline (BMD-1056/BMD-1066).
        await expectUnitTypeSuppressed(projectSummaryPage, HEDGEROWS, [
          AREA_HABITATS,
          WATERCOURSES
        ])
      })

      test('watercourses absent from both documents drops the section and nav item', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getAreaTradingDeficitProject(browser)
        await projectSummaryPage.open(project.id)

        await expect(
          projectSummaryPage.tileHeading(
            AREA_HABITATS,
            TILE_POST_INTERVENTION_WITH_PI
          )
        ).toBeVisible()

        // Hedgerows survives on the PI file's Retained hedgerows.
        await expectUnitTypeSuppressed(projectSummaryPage, WATERCOURSES, [
          AREA_HABITATS,
          HEDGEROWS
        ])
      })
    }
  )

  // ─── Unit figures ────────────────────────────────────────────────────────────
  //
  // This is the reason the file exists. The frontend unit suite
  // (../bng-metric-frontend/src/server/project-summary/controller.test.js) covers
  // every rendering branch here, but mocks the backend client and hands the
  // controller a hand-written `{ habitatsTotal, treesTotal, hedgerowsTotal,
  // watercoursesTotal }`. Backend integration
  // (../bng-metric-backend/integration-tests/baseline-persistence.test.js:81)
  // pins the stored totals but never renders. Neither proves the two halves
  // agree: `normaliseUnits` turns a missing field into 0, so renaming a total
  // backend-side would show 0.00 units on every tile with all of those tests
  // still green. These assertions are the only witness that the page reads the
  // units a real upload actually produced.

  test.describe(
    'Project summary — unit figures',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getWatercourseDegradedBaselineProject(browser)
      })

      test('post-intervention is zero and net unit change negates the baseline for every unit type', async ({
        projectSummaryPage
      }) => {
        await projectSummaryPage.open(project.id)

        for (const label of BASELINE_ONLY_UNIT_TYPES) {
          const baseline = await projectSummaryPage.tileUnits(
            label,
            TILE_BASELINE
          )

          expect(
            await projectSummaryPage.tileValue(label, TILE_BASELINE)
          ).toMatch(UNITS_2DP)
          // Baseline-only project: post-intervention is hardcoded to zero.
          expect(
            await projectSummaryPage.tileValue(label, TILE_POST_INTERVENTION)
          ).toBe(ZERO_UNITS)
          // Asserted as the rendered string rather than a parsed number: with
          // no post-intervention data the net change is `-baseline`, and for a
          // unit type with no features that is JavaScript's -0. The controller
          // has an explicit guard turning it back into 0 so the user never sees
          // "-0.00 units", and comparing numbers would silently accept either.
          expect(
            await projectSummaryPage.tileValue(label, TILE_NET_UNIT_CHANGE)
          ).toBe(baseline === 0 ? ZERO_UNITS : `-${baseline.toFixed(2)} units`)
        }
      })

      test('a populated unit type shows -100.00% and a red "Not met" tag', async ({
        projectSummaryPage
      }) => {
        await projectSummaryPage.open(project.id)

        // Area habitats and watercourses both carry features in this fixture.
        // The red modifier is the "red background colour" the ticket asks for.
        // The component test proves the macro honours a `classes` value it is
        // handed; only this asserts the controller supplies the red one.
        for (const label of [AREA_HABITATS, WATERCOURSES]) {
          await expectPopulatedUnitType(projectSummaryPage, label)
        }
      })

      // REMOVED 2026-09-01: 'a unit type with no features shows N/A, zero units
      // and no status tag'. BMD-854 (frontend PR#237) made the sections
      // conditional, so a unit type with no features renders NO SECTION rather
      // than a section full of zeroes — the N/A / 0.00 / no-tag state this
      // asserted is unreachable through an empty unit type. The replacement
      // coverage is in "Project summary — page content", which asserts the
      // Hedgerows section and its nav item are both absent for this fixture.
      //
      // Do not restore this against a different fixture expecting it to pass.
      // The `-0 renders as 0.00` guard it also covered (unit-summary.js
      // `formatUnits`) survives in the frontend unit tests; nothing on this
      // page can reach it now, because a section needs features to render and
      // features carry units.

      // The degraded watercourse's baseline has no trees, so this uses the
      // default site's baseline-stage file.
      test('the area habitats figure includes individual tree units, matching the area habitats baseline', async ({
        browser,
        projectSummaryPage,
        areaBaselinePage
      }) => {
        const treesProject = await getDefaultSiteBaselineProject(browser)
        await projectSummaryPage.open(treesProject.id)
        const summaryAreaUnits = await projectSummaryPage.tileValue(
          AREA_HABITATS,
          TILE_BASELINE
        )

        // BMD-1043 removed the habitat list this was compared against; the
        // area habitats baseline grid lists parcels and trees together and
        // totals both (collectAreaFeatures), so its Units total stands in.
        await areaBaselinePage.open(treesProject.id)
        const gridAreaUnits = await areaBaselinePage
          .totalsCell('units')
          .innerText()

        // Both pages fold the trees into their area-habitats total. This
        // equality is what pins treesTotal reaching the summary: the backend
        // integration suite asserts habitatsTotal, hedgerowsTotal and
        // watercoursesTotal but never treesTotal, so dropping it would leave
        // every other test green.
        //
        // The two formatters round to 2dp but cap at different significant
        // figures (7 on the grid, 15 here). That only diverges above ~10^5
        // units, well beyond any fixture — if this ever fails on a large file,
        // check the formatter before assuming a data bug.
        expect(summaryAreaUnits).toBe(`${gridAreaUnits.trim()} units`)

        // The fixture's trees are listed as their own rows, so the total above
        // is not just parcels.
        await expect(
          areaBaselinePage
            .featureRows()
            .filter({ hasText: /Urban tree|Rural tree/ })
            .first()
        ).toBeVisible()
      })
    }
  )

  // ─── Site details (BMD-1252) ─────────────────────────────────────────────────
  //
  // The frontend renders the section from hand-built projects
  // (project-summary/controller.test.js, site-details.test.js). What these
  // hold is that a real upload feeds it: that the backend stores the site
  // size on the baseline, and that it is the size without the trees and
  // vertical area habitats.

  test.describe(
    'Project summary — site details',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // The default site's baseline has individual trees and vertical area
      // habitats, so the area with them and the area without them differ.
      let treesProject
      test.beforeAll(async ({ browser }) => {
        treesProject = await getDefaultSiteBaselineProject(browser)
      })

      test('the section closes the page, with the target and the red line boundary area', async ({
        projectSummaryPage
      }) => {
        await projectSummaryPage.open(treesProject.id)

        await expect(projectSummaryPage.sectionHeadings.last()).toHaveText(
          'Site details'
        )
        // Plain text: there is no site details page to link to.
        await expect(
          projectSummaryPage.siteDetailsHeading.getByRole('link')
        ).toHaveCount(0)
        await expect(projectSummaryPage.siteDetailsTileLabels()).toHaveText([
          SITE_DETAILS_TARGET_LABEL,
          SITE_DETAILS_RED_LINE_AREA_LABEL
        ])
        expect(
          await projectSummaryPage.siteDetailsTileValue(
            SITE_DETAILS_TARGET_LABEL
          )
        ).toBe('10%')
        expect(
          await projectSummaryPage.siteDetailsTileValue(
            SITE_DETAILS_RED_LINE_AREA_LABEL
          )
        ).toMatch(HECTARES_2DP)
      })

      // The area habitats baseline grid lists parcels, individual trees and
      // vertical area habitats together, and totals them all. A tree stands
      // on a parcel and a green wall on a building, so neither is more site:
      // the red line boundary area is the grid's total less those rows. A
      // tile fed the grid's total fails here. The default site has both
      // kinds.
      test('the red line boundary area is the baseline area without the trees and vertical area habitats', async ({
        projectSummaryPage,
        areaBaselinePage
      }) => {
        await projectSummaryPage.open(treesProject.id)
        const redLineArea = hectares(
          await projectSummaryPage.siteDetailsTileValue(
            SITE_DETAILS_RED_LINE_AREA_LABEL
          )
        )

        await areaBaselinePage.open(treesProject.id)
        const gridTotal = hectares(
          (await areaBaselinePage.totalsCell('size').innerText()).trim()
        )
        const refs = await areaBaselinePage.columnValues('ref')
        const sizes = await areaBaselinePage.columnValues('size')
        const specialArea = sizes
          .filter((_, index) => SPECIAL_HABITAT_REF.test(refs[index].trim()))
          .reduce((total, size) => total + hectares(size), 0)

        expect(refs.some((ref) => TREE_REF.test(ref.trim()))).toBe(true)
        expect(specialArea).toBeGreaterThan(0)
        expect(Math.abs(redLineArea - (gridTotal - specialArea))).toBeLessThan(
          AREA_TILE_TOLERANCE_HA
        )
      })

      // Sole journey witness for the site size a baseline + post intervention
      // upload writes. That upload sizes its Baseline tables on a path of its
      // own (backend save-upload-for-project.js, `baselineHabitatSizes`), not
      // the baseline upload's, so the tests above do not reach it. The default
      // site's two files share one baseline, so both builds must show the same
      // area; a combined upload that stores no site size shows "N/A" here.
      // backend import-upload-file.test.js holds the sum on that path, but
      // never renders it. Do not delete without another journey test reading
      // the site details of a project built from a combined upload.
      test('a project built from a baseline and post intervention upload shows the same site details', async ({
        projectSummaryPage,
        browser
      }) => {
        const combinedProject = await getDefaultSiteProject(browser)

        await projectSummaryPage.open(treesProject.id)
        const baselineOnlyArea = await projectSummaryPage.siteDetailsTileValue(
          SITE_DETAILS_RED_LINE_AREA_LABEL
        )

        await projectSummaryPage.open(combinedProject.id)
        expect(
          await projectSummaryPage.siteDetailsTileValue(
            SITE_DETAILS_TARGET_LABEL
          )
        ).toBe('10%')
        const combinedArea = await projectSummaryPage.siteDetailsTileValue(
          SITE_DETAILS_RED_LINE_AREA_LABEL
        )
        expect(combinedArea).toMatch(HECTARES_2DP)
        expect(combinedArea).toBe(baselineOnlyArea)
      })
    }
  )

  // ─── Populated hedgerows ─────────────────────────────────────────────────────

  test.describe(
    'Project summary — populated hedgerows',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getDefaultSiteBaselineProject(browser)
      })

      // Sole witness that `hedgerowsTotal` reaches the page from a real upload.
      // Most tests in this file run on a project with no hedgerows, where the
      // hedgerow tiles legitimately read 0.00 units — so renaming the field
      // backend-side would render 0.00 with all of them still green. Backend
      // integration (baseline-persistence.test.js:82) pins the stored total but
      // never renders, and the frontend unit suite renders a hand-written
      // total. Do not delete without moving the assertion onto another test
      // that uploads a hedgerow-bearing baseline.
      test('a hedgerow-bearing baseline renders its units, -100.00% and a red "Not met" tag', async ({
        projectSummaryPage
      }) => {
        await projectSummaryPage.open(project.id)

        await expectPopulatedUnitType(projectSummaryPage, HEDGEROWS)

        const baseline = await projectSummaryPage.tileUnits(
          HEDGEROWS,
          TILE_BASELINE
        )
        // Post-intervention stays zero and the net change negates the baseline,
        // as it does for the other two unit types.
        expect(
          await projectSummaryPage.tileValue(HEDGEROWS, TILE_POST_INTERVENTION)
        ).toBe(ZERO_UNITS)
        expect(
          await projectSummaryPage.tileValue(HEDGEROWS, TILE_NET_UNIT_CHANGE)
        ).toBe(`-${baseline.toFixed(2)} units`)

        // BMD-1027 AC4: no post-intervention document, so the hedgerows
        // Trading Rules tile keeps the inert text and has no link to the
        // hedgerows trading summary.
        await expect(
          projectSummaryPage.viewTradingRulesText(HEDGEROWS)
        ).toBeVisible()
        await expect(
          projectSummaryPage.hedgerowsTradingRulesLink()
        ).toHaveCount(0)
      })
    }
  )

  // ─── Post-intervention variant (BMD-852) ─────────────────────────────────────
  //
  // BMD-852 widened the guard so a project carrying both documents renders here
  // instead of redirecting to the task list, and switched every figure in these
  // sections over to backend-supplied values: `habitatsNetUnitChange`,
  // `habitatsNetUnitChangePercentage` and their hedgerow / watercourse
  // counterparts (backend src/validation/project-shared-schemas.js:102-121).
  //
  // The frontend computes none of them, and `formatOptionalUnits` renders any
  // non-finite value as "N/A", so a renamed field would blank the page rather
  // than fail loudly. The frontend unit tests cover every branch here but mock
  // the backend client; the backend integration test asserts the stored values
  // against the same engine call that produced them
  // (post-intervention-persistence.test.js:179). Neither witnesses the wiring.

  test.describe(
    'Project summary — post-intervention variant',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getDefaultSiteProject(browser)
      })

      test(
        'a project with both documents renders the summary rather than redirecting',
        { tag: ['@smoke', '@happy-path'] },
        async ({ projectSummaryPage, page }) => {
          await projectSummaryPage.open(project.id)

          // Before BMD-852 this project was bounced to the task list.
          await expect(page).toHaveURL(
            new RegExp(`/projects/${project.id}/project-summary`)
          )
          await expect(projectSummaryPage.heading).toBeVisible()
          // The header upload button stays available even once both files exist.
          await expect(projectSummaryPage.uploadFileButton).toBeVisible()
          for (const label of UNIT_TYPES) {
            await expect(projectSummaryPage.sectionHeading(label)).toBeVisible()
          }
        }
      )

      test('every unit type shows backend baseline, post-intervention and net unit values that agree', async ({
        projectSummaryPage
      }) => {
        await projectSummaryPage.open(project.id)

        for (const label of UNIT_TYPES) {
          await expectCoherentPostInterventionUnits(projectSummaryPage, label)
        }
      })

      test('a net loss shows the backend percentage and a red "Not met" tag', async ({
        projectSummaryPage
      }) => {
        await projectSummaryPage.open(project.id)

        for (const label of NET_LOSS_UNIT_TYPES) {
          const percentage = await projectSummaryPage.tileValue(
            label,
            TILE_NET_PERCENTAGE
          )
          // Each of these unit types loses units, so each shows a negative
          // percentage well below the 10% target.
          expect(percentage).toMatch(/^-\d+\.\d{2}%$/)
          expect(Number.parseFloat(percentage)).toBeLessThan(0)

          const tag = projectSummaryPage.statusTag(label)
          await expect(tag).toBeVisible()
          await expect(tag).toHaveClass(RED_TAG_CLASS)
        }
      })

      test('the post-intervention tile is re-headed and its upload link is replaced', async ({
        projectSummaryPage
      }) => {
        await projectSummaryPage.open(project.id)

        for (const label of UNIT_TYPES) {
          // The heading gains a hyphen once post-intervention data exists.
          await expect(
            projectSummaryPage.tileHeading(
              label,
              TILE_POST_INTERVENTION_WITH_PI
            )
          ).toBeVisible()
          await expect(
            projectSummaryPage.tileHeading(label, TILE_POST_INTERVENTION)
          ).toHaveCount(0)

          // Whatever the tile now offers, it is no longer the upload link —
          // there is nothing left to upload for this habitat type.
          await expect(
            projectSummaryPage.uploadPostInterventionLink(label)
          ).toHaveCount(0)
        }

        // BMD-860, BMD-862 (frontend PR#285) and BMD-858 (frontend PR#350) each
        // gave one unit type a post-intervention page, and each tile now LINKS
        // there under its own wording — so the shared inert default is gone
        // from every section. Asserting the inert text for one type is what
        // broke at each of those three merges; the links themselves are
        // asserted, and clicked, in the per-type tests below.
        for (const label of UNIT_TYPES) {
          await expect(
            projectSummaryPage
              .unitSection(label)
              .getByText(VIEW_ON_SITE_POST_INTERVENTION, { exact: true })
          ).toHaveCount(0)
        }
      })

      // BMD-1025 AC3. `project-summary/controller.test.js:285` proves the link
      // against mocked data; this is the real-data witness on THIS page — the
      // href is built per controller (`tradingRulesHref`), so the area summary
      // clicking its own tile link in area-trading-summary.spec.js says nothing
      // about this one. Its absence without a post-intervention document is
      // the deferred-elements test below.
      //
      // The three Trading Rules click-throughs are the @happy-path witnesses
      // for the trading summary pages: they ride this already-shared project,
      // so the CDP run reaches all three pages without another upload.
      test(
        'the area habitats Trading Rules tile opens the area trading summary',
        { tag: '@happy-path' },
        async ({ page, projectSummaryPage, areaTradingSummaryPage }) => {
          const target = `/projects/${project.id}/area-trading-summary`
          await projectSummaryPage.open(project.id)

          const link = projectSummaryPage.areaTradingRulesLink()
          await expect(link).toHaveAttribute('href', target)

          await link.click()
          await expect(page).toHaveURL(new RegExp(`${target}$`))
          await expect(areaTradingSummaryPage.heading).toBeVisible()
        }
      )

      // BMD-1027 AC5 / BMD-1031 AC5. Sole witnesses that these two links are
      // followable from the project summary — the trading-summary specs used to
      // repeat the same clicks on other fixture pairs, but the href depends only
      // on the project id. Reusing this describe's project means the CDP
      // @happy-path run covers them for free.
      test(
        'the hedgerows Trading Rules tile opens the hedgerows trading summary',
        { tag: '@happy-path' },
        async ({ page, projectSummaryPage, hedgerowsTradingSummaryPage }) => {
          const target = `/projects/${project.id}/${HEDGEROWS_TRADING_SUMMARY_PATH}`
          await projectSummaryPage.open(project.id)

          const link = projectSummaryPage.hedgerowsTradingRulesLink()
          await expect(link).toHaveAttribute('href', target)

          await link.click()
          await expect(page).toHaveURL(new RegExp(`${target}$`))
          await expect(hedgerowsTradingSummaryPage.heading).toBeVisible()
        }
      )

      test(
        'the watercourses Trading Rules tile opens the watercourses trading summary',
        { tag: '@happy-path' },
        async ({
          page,
          projectSummaryPage,
          watercoursesTradingSummaryPage
        }) => {
          const target = `/projects/${project.id}/${WATERCOURSES_TRADING_SUMMARY_PATH}`
          await projectSummaryPage.open(project.id)

          const link = projectSummaryPage.watercoursesTradingRulesLink()
          await expect(link).toHaveAttribute('href', target)

          await link.click()
          await expect(page).toHaveURL(new RegExp(`${target}$`))
          await expect(watercoursesTradingSummaryPage.heading).toBeVisible()
        }
      )

      // BMD-858 AC1. `project-summary/controller.test.js:828` proves the link
      // and its href against mocked data; only this proves it renders from a
      // real project and resolves.
      test(
        'the area habitats post-intervention tile opens the area post-intervention page',
        { tag: '@happy-path' },
        async ({ page, projectSummaryPage, areaPostInterventionPage }) => {
          const target = `/projects/${project.id}/area-post-intervention`
          await projectSummaryPage.open(project.id)

          const link =
            projectSummaryPage.viewOnSiteAreaPostInterventionLink(AREA_HABITATS)
          await expect(link).toHaveAttribute('href', target)

          await link.click()
          await expect(page).toHaveURL(new RegExp(target))
          await expect(areaPostInterventionPage.heading).toBeVisible()
        }
      )

      // BMD-860 AC1. The hedgerow tile's text became a link to the new
      // post-intervention page. `project-summary/controller.test.js:353`
      // proves the href is rendered against mocked data; only this proves it
      // resolves — and that it renders at all, which needs a project whose
      // hedgerows exist in BOTH documents (the post-intervention-only shape
      // suppresses the whole action line).
      test(
        'the hedgerows post-intervention tile opens the hedgerows post-intervention page',
        { tag: '@happy-path' },
        async ({ page, projectSummaryPage, hedgerowsPostInterventionPage }) => {
          const target = `/projects/${project.id}/hedgerows-post-intervention`
          await projectSummaryPage.open(project.id)

          const link =
            projectSummaryPage.viewOnSiteHedgerowsPostInterventionLink(
              HEDGEROWS
            )
          await expect(link).toHaveAttribute('href', target)

          await link.click()
          await expect(page).toHaveURL(new RegExp(target))
          await expect(hedgerowsPostInterventionPage.heading).toBeVisible()
        }
      )

      // BMD-862 AC1, the watercourse twin of the test above. Until it, the only
      // watercourse assertion here was the ABSENCE of the inert default in the
      // deferred-elements test — which passes just as happily if the action
      // line disappears altogether. `project-summary/controller.test.js:761`
      // proves the link and its href against mocked data; only this proves it
      // renders from a real project and resolves. Each unit type names itself
      // in its link wording, so the hedgerow test above witnesses none of it.
      test(
        'the watercourses post-intervention tile opens the watercourses post-intervention page',
        { tag: '@happy-path' },
        async ({
          page,
          projectSummaryPage,
          watercoursesPostInterventionPage
        }) => {
          const target = `/projects/${project.id}/watercourses-post-intervention`
          await projectSummaryPage.open(project.id)

          const link =
            projectSummaryPage.viewOnSiteWatercoursesPostInterventionLink(
              WATERCOURSES
            )
          await expect(link).toHaveAttribute('href', target)

          await link.click()
          await expect(page).toHaveURL(new RegExp(target))
          await expect(watercoursesPostInterventionPage.heading).toBeVisible()
        }
      )
    }
  )

  // ─── Post-intervention against a zero-unit baseline (BMD-852) ────────────────

  test.describe(
    'Project summary — post-intervention with no baseline units',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getNoRetainedAreaProject(browser)
      })

      // The baseline has no hedgerows and the post-intervention file does, so
      // this is the post-intervention-ONLY case. Until BMD-897 the percentage
      // was computed against zero, came back non-finite and rendered "N/A";
      // BMD-897 gave the state its own branch and its own wording, because
      // there is no baseline to express a change against. This is still the
      // only route a real upload can take to it — the frontend unit test
      // reaches it with a fabricated payload (controller.test.js).
      test('a habitat type gained from a zero baseline shows "Not applicable" and no status tag', async ({
        projectSummaryPage
      }) => {
        await projectSummaryPage.open(project.id)

        await expectPostInterventionOnlySuppressedTiles(
          projectSummaryPage,
          HEDGEROWS
        )
      })

      // Documents a real oddity rather than an intended design: the units did
      // go up, and the page says so in the net-unit-change tile, but the
      // percentage tile reads "Not applicable" and no "Met" tag appears. See
      // "Known deviations" in
      // test/flows/project-management/project-summary.flow.md.
      test('the gain is still reported in the net unit change tile, above the post-intervention link', async ({
        projectSummaryPage
      }) => {
        await projectSummaryPage.open(project.id)

        await expectPostInterventionOnlyGain(
          projectSummaryPage,
          HEDGEROWS,
          project.id
        )
      })

      // The mirror of the two tests above for the other linear unit type, and
      // the ONLY project-summary witness for it. `buildProjectSummary` calls
      // `hasPostInterventionOnlyHabitat` once per unit type, each with its own
      // habitat-type string, so the hedgerow tests above do not cover this call
      // site — point it at the wrong type and both still pass.
      //
      // Nothing else covers it either. The frontend unit suite parameterises
      // both types
      // (../bng-metric-frontend/src/server/project-summary/controller.test.js:501)
      // but mocks the backend client and hand-writes the payload, so it proves
      // the rendering and never that a real watercourse-bearing PI file over a
      // watercourse-free baseline produces this shape. The watercourses
      // drill-down (watercourses-summary.spec.js:129) renders the variant from
      // real data, but through a different controller and a page with no
      // section headings. The backend cannot stand in at all: its only fixture
      // (integration-tests/fixtures/baseline-complete.gpkg) carries rivers, and
      // both persistence tests assert `length > 0`
      // (baseline-persistence.test.js:51, post-intervention-persistence.test.js:40).
      //
      // Do not delete without moving these assertions onto another
      // project-summary test built on getWatercoursesCreatedOnlyProject.
      test('watercourses gained from a zero baseline render the same variant', async ({
        projectSummaryPage,
        browser
      }) => {
        // watercourses-created-only.gpkg. watercourses-summary.spec.js needs
        // the same project, and the cache keeps it per worker, so whichever
        // of the two runs first pays for the upload and the other reuses it —
        // the suite spends one build either way, not two.
        const watercourseProject =
          await getWatercoursesCreatedOnlyProject(browser)
        await projectSummaryPage.open(watercourseProject.id)

        await expectPostInterventionOnlySuppressedTiles(
          projectSummaryPage,
          WATERCOURSES
        )
        await expectPostInterventionOnlyGain(
          projectSummaryPage,
          WATERCOURSES,
          watercourseProject.id
        )
      })
    }
  )

  // ─── Net gain meets the target (BMD-852) ─────────────────────────────────────
  //
  // The green "Met" state is the headline of BMD-852's AC1-3 and, until the
  // harness net-gain fixtures were sourced, had no end-to-end witness at all —
  // only `percentageSummary` unit tests, which are a pure function, and a
  // controller test handed a fabricated payload. These render it from real
  // uploads.
  //
  // Two projects cover all three habitat types: the area pair gains on areas
  // only; the linear pair gains on hedgerows *and* watercourses at once.

  test.describe(
    'Project summary — net gain meets the target',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('area habitats above the target show a green "Met" tag', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getTradingAllMetProject(browser)
        await projectSummaryPage.open(project.id)

        const percentage = await expectStatusMatchesPercentage(
          projectSummaryPage,
          AREA_HABITATS
        )
        expect(percentage).toBeGreaterThanOrEqual(NET_GAIN_TARGET_PERCENTAGE)
        await expectCoherentPostInterventionUnits(
          projectSummaryPage,
          AREA_HABITATS
        )
      })

      test('hedgerows and watercourses above the target show a green "Met" tag', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getTradingAllMetProject(browser)
        await projectSummaryPage.open(project.id)

        for (const label of [HEDGEROWS, WATERCOURSES]) {
          const percentage = await expectStatusMatchesPercentage(
            projectSummaryPage,
            label
          )
          expect(percentage).toBeGreaterThanOrEqual(NET_GAIN_TARGET_PERCENTAGE)
          await expectCoherentPostInterventionUnits(projectSummaryPage, label)
        }
      })

      // The threshold is 10%, not 0. Every other "Not met" case in this file is
      // a net *loss*, so without this one an implementation that flipped the
      // tag on any positive change would pass the whole suite.
      // watercourse-enhanced-shorter.gpkg's watercourses gain 2.7%.
      test('a positive gain below the target still shows a red "Not met" tag', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getWatercourseEnhancedShorterProject(browser)
        await projectSummaryPage.open(project.id)

        const percentage = await expectStatusMatchesPercentage(
          projectSummaryPage,
          WATERCOURSES
        )
        expect(percentage).toBeGreaterThan(0)
        expect(percentage).toBeLessThan(NET_GAIN_TARGET_PERCENTAGE)
      })
    }
  )

  // ─── Trading rules status (BMD-1008) ─────────────────────────────────────────
  //
  // SOLE WITNESS, and the reason these tests exist. The verdict is derived in
  // bng-library and served by the backend on the `GET /projects/{id}` RESPONSE
  // ENVELOPE — beside the project, not inside it, because `projectSchema`
  // rejects unknown keys. `fetch-project.js` merges it back onto the project so
  // callers read one object.
  //
  // Nothing else in any suite crosses that seam. The library and backend unit
  // tests assert the rule from figures; every frontend test is handed a
  // fabricated `tradingRuleStatuses` with `wreck` mocked; and
  // `grep -rn tradingRuleStatuses ../bng-metric-backend/integration-tests/`
  // returns nothing. Rename or move that envelope key and all four display
  // surfaces would silently lose their tag with no test failing anywhere.
  //
  // Do not delete these without first adding an integration test asserting
  // `tradingRuleStatuses.areaHabitats` on the `GET /projects/{id}` payload.
  //
  // Area habitats only. Watercourses (BMD-1002) and hedgerows (BMD-1003) have
  // their own describes below.

  test.describe(
    'Project summary — area habitats trading rules status',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('a project that breaks the trading rules shows a red "Not met" tag', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getDefaultSiteProject(browser)
        await projectSummaryPage.open(project.id)

        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(AREA_HABITATS),
          STATUS_NOT_MET
        )
      })

      test('a project that satisfies the trading rules shows a green "Met" tag', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getTradingAllMetProject(browser)
        await projectSummaryPage.open(project.id)

        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(AREA_HABITATS),
          STATUS_MET
        )
      })

      // The regression guard for what BMD-1008 broke. Two tags reading
      // "Met"/"Not met" now live in the same <section> — the net-gain verdict
      // and the trading-rules one — and the section-scoped text locator that
      // used to find the first resolved to both, failing strict mode in four
      // tests at once. Counting them is what stops a future locator quietly
      // collapsing back onto whichever it happens to find first.
      //
      // The two verdicts are independent: a site can clear 10% net gain and
      // still break the trading rules. No shipped fixture pairing separates
      // them, so this asserts they are distinct ELEMENTS rather than distinct
      // values — see `area-trading-rules-statuses.test.mjs`, "is Not met when
      // only the Medium band is Not met", for the rule that makes them differ.
      test('the trading-rules tag and the net-gain tag are separate elements', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getTradingAllMetProject(browser)
        await projectSummaryPage.open(project.id)

        await expect(
          projectSummaryPage.tradingRulesTag(AREA_HABITATS)
        ).toHaveCount(1)
        await expect(projectSummaryPage.statusTag(AREA_HABITATS)).toHaveCount(1)
        await expect(
          projectSummaryPage.unitSection(AREA_HABITATS).getByText(TAG_TEXT)
        ).toHaveCount(2)
      })

      // What the test above could not show: the BNG Service template corpus has
      // a file that separates the two verdicts. net-gain-met.gpkg's area
      // habitats gain 290.4%, so the net-gain tag reads Met, while their
      // trading rules are not met.
      test('area habitats can clear the net gain target and still break the trading rules', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getNetGainMetProject(browser)
        await projectSummaryPage.open(project.id)

        const percentage = await expectStatusMatchesPercentage(
          projectSummaryPage,
          AREA_HABITATS
        )
        expect(percentage).toBeGreaterThanOrEqual(NET_GAIN_TARGET_PERCENTAGE)
        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(AREA_HABITATS),
          STATUS_NOT_MET
        )
      })

      // BMD-1008 AC4. A project with no post-intervention document is a
      // verdict, not an unknown: nothing has been delivered to trade against,
      // so the backend returns Not met rather than null. The upload link is
      // what proves the precondition — it is replaced by inert text the moment
      // a post-intervention document exists.
      test('a baseline with no post-intervention file reads "Not met"', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getWatercourseDegradedBaselineProject(browser)
        await projectSummaryPage.open(project.id)

        await expect(
          projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
        ).toBeVisible()

        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(AREA_HABITATS),
          STATUS_NOT_MET
        )
        // BMD-1002 AC, the watercourse twin: this baseline holds watercourses,
        // so their verdict is Not met too rather than no tag at all.
        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(WATERCOURSES),
          STATUS_NOT_MET
        )
      })
    }
  )

  // ─── Watercourses trading rules status (BMD-1002) ────────────────────────────
  //
  // SOLE WITNESS for `tradingRuleStatuses.watercourses` on the GET
  // /projects/{id} response envelope, as the BMD-1008 block above is for
  // areaHabitats. The backend unit tests derive the verdict from figures and
  // every frontend test is handed a fabricated `tradingRuleStatuses`; no
  // integration test asserts the watercourses key. Do not delete without one.
  //
  // Each project is chosen so its watercourse verdict DIFFERS from its area
  // verdict: `watercourseTradingRulesStatus` is wired per page, and a tile
  // wired to the area function by mistake would otherwise still pass.

  test.describe(
    'Project summary — watercourses trading rules status',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('watercourses that satisfy the trading rules show "Met" while area habitats show "Not met"', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getNetGainMetProject(browser)
        await projectSummaryPage.open(project.id)

        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(WATERCOURSES),
          STATUS_MET
        )
        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(AREA_HABITATS),
          STATUS_NOT_MET
        )

        // BMD-1031 AC3: with a post-intervention document the tile links to
        // the watercourses trading summary. The post-intervention variant
        // describe above follows it (AC5).
        await expect(
          projectSummaryPage.watercoursesTradingRulesLink()
        ).toHaveAttribute(
          'href',
          `/projects/${project.id}/${WATERCOURSES_TRADING_SUMMARY_PATH}`
        )
      })

      test('watercourses that break the trading rules show "Not met" while area habitats show "Met"', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getDataCompleteProject(browser)
        await projectSummaryPage.open(project.id)

        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(WATERCOURSES),
          STATUS_NOT_MET
        )
        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(AREA_HABITATS),
          STATUS_MET
        )
      })
    }
  )

  // ─── Hedgerows trading rules status (BMD-1003) ───────────────────────────────
  //
  // SOLE WITNESS for `tradingRuleStatuses.hedgerows.overall` on the GET
  // /projects/{id} response envelope, as the blocks above are for area habitats
  // and watercourses. The backend unit tests derive the verdict from figures
  // (hedgerow-trading-rule-statuses.test.js, AC4) and every frontend test is
  // handed a fabricated `tradingRuleStatuses`; no integration test asserts the
  // hedgerows key. Do not delete without one.

  test.describe(
    'Project summary — hedgerows trading rules status',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // Every hedgerow band Met (see hedgerows-trading-summary.spec.js).
      test('hedgerows that satisfy the trading rules in every band show a green "Met" tag', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getTradingAllMetProject(browser)
        await projectSummaryPage.open(project.id)

        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(HEDGEROWS),
          STATUS_MET
        )

        // BMD-1027 AC3: with a post-intervention document the tile links to
        // the hedgerows trading summary. The post-intervention variant
        // describe above follows it (AC5).
        await expect(
          projectSummaryPage.hedgerowsTradingRulesLink()
        ).toHaveAttribute(
          'href',
          `/projects/${project.id}/${HEDGEROWS_TRADING_SUMMARY_PATH}`
        )
      })

      // AC4's OR: the Medium band is Met here and only Very low fails
      // (trading-lost-to-development.gpkg), so a verdict built from the Medium
      // band alone would read Met. This project has no watercourses, so a tile
      // mis-wired to the watercourse function would not read Not met.
      test('one failing hedgerow band is enough to show a red "Not met" tag', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getVeryLowHedgerowLostProject(browser)
        await projectSummaryPage.open(project.id)

        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(HEDGEROWS),
          STATUS_NOT_MET
        )
      })

      // The area-function mis-wiring guard: area habitats Met, hedgerows Not
      // met (data-complete.gpkg). The Met test above cannot tell the two
      // functions apart.
      test('hedgerows show "Not met" while area habitats show "Met"', async ({
        projectSummaryPage,
        browser
      }) => {
        const project = await getDataCompleteProject(browser)
        await projectSummaryPage.open(project.id)

        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(HEDGEROWS),
          STATUS_NOT_MET
        )
        await expectStatusTag(
          projectSummaryPage.tradingRulesTag(AREA_HABITATS),
          STATUS_MET
        )
      })
    }
  )

  // ─── Deferred elements ───────────────────────────────────────────────────────

  test.describe(
    'Project summary — deferred elements',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getWatercourseDegradedBaselineProject(browser)
      })

      // BMD-870 scoped out the trading-rules clickthrough, the drill-down
      // links and the project-details link; all rendered as text with no href.
      // BMD-849 later removed the project-details section altogether.
      // The original test pinned all of them together and noted that "when one
      // lands, this test fails and is replaced by a navigation assertion rather
      // than the deferred state quietly persisting". BMD-854 and BMD-857 landed
      // the drill-downs on 2026-08-25/27, so that is exactly what happened —
      // the two halves are now separate tests.
      test('elements still deferred to later tickets render as text rather than links', async ({
        projectSummaryPage
      }) => {
        await projectSummaryPage.open(project.id)

        for (const label of BASELINE_ONLY_UNIT_TYPES) {
          // Asserting the copy *is there* as well as unlinked: a bare
          // `toHaveCount(0)` on the link passes just as happily when the text
          // has disappeared altogether.
          //
          // The clickthrough is what this test is about and is still deferred;
          // the status tag that BMD-1008 put above it is asserted by the
          // trading-rules describe above.
          await expect(
            projectSummaryPage.viewTradingRulesText(label)
          ).toBeVisible()
          await expect(
            projectSummaryPage
              .unitSection(label)
              .getByRole('link', { name: VIEW_TRADING_RULES })
          ).toHaveCount(0)
        }
        // BMD-1031 AC4. The loop's link locator is a substring match on "View
        // trading rules", which "View watercourses trading rules" does not
        // contain, so it could never catch the watercourses link appearing.
        await expect(
          projectSummaryPage.watercoursesTradingRulesLink()
        ).toHaveCount(0)

        // BMD-849 (frontend PR#545) removed the project details section from
        // the foot of the page: the left navigation's "Project details" item
        // is the way in (project-details.spec.js).
        await expect(projectSummaryPage.projectDetailsHeading).toHaveCount(0)
        await expect(projectSummaryPage.projectDetailsBody).toHaveCount(0)
        await expect(projectSummaryPage.projectDetailsLink).toHaveCount(0)
      })

      // The other half of the split above: what BMD-854 (nav + section
      // headings) and BMD-857 (area baseline tile) turned into real links.
      // Every one of these was a `toHaveCount(0)` assertion before.
      test('the drill-down navigation and headings are links', async ({
        projectSummaryPage
      }) => {
        await projectSummaryPage.open(project.id)

        // Nav: the current page stays a <strong>, its siblings are links.
        await expect(projectSummaryPage.navItem(AREA_HABITATS)).toBeVisible()
        await expect(
          projectSummaryPage.navigation.getByRole('link', {
            name: AREA_HABITATS
          })
        ).toHaveAttribute('href', `/projects/${project.id}/area-summary`)
        await expect(
          projectSummaryPage.navigation.getByRole('link', {
            name: WATERCOURSES
          })
        ).toHaveAttribute(
          'href',
          `/projects/${project.id}/watercourses-summary`
        )

        // Section headings became links to the same drill-down pages.
        await expect(
          projectSummaryPage.sectionHeadingLink(AREA_HABITATS)
        ).toHaveAttribute('href', `/projects/${project.id}/area-summary`)
        await expect(
          projectSummaryPage.sectionHeadingLink(WATERCOURSES)
        ).toHaveAttribute(
          'href',
          `/projects/${project.id}/watercourses-summary`
        )

        // BMD-857 linked the area baseline tile; BMD-859/861 did the same for
        // the linear types, so every baseline tile is now a link — each with
        // its own unit type in the wording. The inert-text assertion that used
        // to live in the deferred test above moved here when that landed.
        await expect(
          projectSummaryPage.viewOnSiteAreaBaselineLink(AREA_HABITATS)
        ).toHaveAttribute('href', `/projects/${project.id}/area-baseline`)
        await expect(
          projectSummaryPage.viewOnSiteWatercoursesBaselineLink(WATERCOURSES)
        ).toHaveAttribute(
          'href',
          `/projects/${project.id}/watercourses-baseline-summary`
        )
      })

      // BMD-857 AC2. Sole witness that this route into the area baseline
      // works: the assertions above prove the href is RENDERED, and
      // `area-baseline/controller.test.js` proves the destination renders
      // against mocked data — but until this test nothing had followed the
      // link. area-summary.spec.js:312 closed the same gap for the other two
      // entry points. Do not delete without moving the click onto another test
      // that reaches the area baseline from the project summary.
      test('the area habitats baseline tile opens the area baseline page', async ({
        page,
        projectSummaryPage,
        areaBaselinePage
      }) => {
        await projectSummaryPage.open(project.id)
        await projectSummaryPage
          .viewOnSiteAreaBaselineLink(AREA_HABITATS)
          .click()

        await expect(page).toHaveURL(
          new RegExp(`/projects/${project.id}/area-baseline`)
        )
        await expect(areaBaselinePage.heading).toBeVisible()
        await expect(areaBaselinePage.detailsTable).toBeVisible()
      })
    }
  )

  // ─── Upload entry points ─────────────────────────────────────────────────────

  test.describe(
    'Project summary — upload entry points',
    { tag: ['@regression', '@happy-path'] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getWatercourseDegradedBaselineProject(browser)
      })

      test('"Upload file" opens the file-type selection page, whose Back returns to the summary', async ({
        projectSummaryPage,
        uploadFilePage,
        page
      }) => {
        const summaryUrl = `/projects/${project.id}/project-summary`
        await projectSummaryPage.open(project.id)

        await expect(projectSummaryPage.uploadFileButton).toHaveAttribute(
          'href',
          uploadFileHref(project.id, summaryUrl)
        )
        await projectSummaryPage.uploadFileButton.click()

        await expect(uploadFilePage.heading).toBeVisible()
        // The returnUrl round-trip is what BMD-870 added: Back and Cancel come
        // back here rather than defaulting to the task list.
        await uploadFilePage.assertReturnLinks(summaryUrl)

        await uploadFilePage.backLink.click()
        await expect(page).toHaveURL(new RegExp(summaryUrl))
      })

      test('every in-section post-intervention link points at the same selection page', async ({
        projectSummaryPage,
        uploadFilePage,
        page
      }) => {
        await projectSummaryPage.open(project.id)
        const expectedHref = uploadFileHref(
          project.id,
          `/projects/${project.id}/project-summary`
        )

        // The links are worded for post-intervention but resolve to the shared
        // chooser, where the user still has to pick the file type. Every
        // rendered section carries one, and the ticket treats each as its own
        // entry point.
        for (const label of BASELINE_ONLY_UNIT_TYPES) {
          await expect(
            projectSummaryPage.uploadPostInterventionLink(label)
          ).toHaveAttribute('href', expectedHref)
        }

        // One click stands for the rest — the href is the same value from the
        // same controller variable, so what is left to prove is that following
        // one of them really lands on the selection page. Was HEDGEROWS until
        // BMD-854 stopped rendering that section for this fixture.
        await projectSummaryPage
          .uploadPostInterventionLink(WATERCOURSES)
          .click()

        await expect(page).toHaveURL(new RegExp(expectedHref.split('?')[0]))
        await expect(uploadFilePage.heading).toBeVisible()
      })
    }
  )

  // ─── No baseline ─────────────────────────────────────────────────────────────

  test.describe('Project summary — no baseline', { tag: '@regression' }, () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    // The both-documents case needs a real baseline *and* post-intervention
    // upload, so it is asserted in
    // test/specs/upload-post-intervention/upload-post-intervention.spec.js,
    // which already pays for both.
    // BMD-1076 (frontend PR#396) replaced BMD-1043's in-page upload prompt
    // with a redirect to the upload-type page, the summary as its returnUrl.
    test('a project with no baseline is redirected to the upload-type page', async ({
      createProjectFlow,
      projectDashboardPage,
      projectSummaryPage,
      uploadFilePage,
      page
    }) => {
      const { id, name } = await setupProject(
        createProjectFlow,
        projectDashboardPage,
        PROJECT_LABEL
      )

      await projectSummaryPage.open(id)

      await expect(page).toHaveURL(noBaselineSummaryRedirectHref(id))
      await expect(uploadFilePage.heading).toBeVisible()
      await expect(page.getByText(name)).toBeVisible()
    })
  })

  // ─── Error state ─────────────────────────────────────────────────────────────

  test.describe('Project summary — error state', { tag: '@regression' }, () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    test('unknown project UUID returns the 404 error page', async ({
      projectSummaryPage,
      page
    }) => {
      const response = await projectSummaryPage.open(UNKNOWN_UUID_V4)

      // Unlike the task list, which catches the backend 404 and re-renders
      // itself with `error: true`, the summary throws Boom.notFound and lands
      // on the global error page.
      expect(response.status()).toBe(HTTP_NOT_FOUND)
      await expect(page.getByRole('heading', { name: '404' })).toBeVisible()
      await expect(projectSummaryPage.heading).toBeHidden()
    })

    // A non-404 backend failure on this page is covered in
    // test/specs/resilience/postgres-outage.spec.js ("project summary").
  })

  // ─── Cross-user visibility ───────────────────────────────────────────────────

  test.describe(
    'Project summary — cross-user visibility',
    { tag: '@regression' },
    () => {
      test.skip(skipInE2e(NO_PROJECTS_STORAGE_STATE), E2E_SKIP_REASON)

      test("a project's summary is not visible to a different user via direct URL", async ({
        browser
      }) => {
        test.setTimeout(UPLOAD_TIMEOUT + 60_000)

        const { id, name } =
          await getWatercourseDegradedBaselineProject(browser)

        const otherContext = await browser.newContext({
          storageState: NO_PROJECTS_STORAGE_STATE,
          baseURL: baseUrl
        })
        try {
          const otherPage = await otherContext.newPage()
          const otherSummary = new ProjectSummaryPage(otherPage)
          const response = await otherSummary.open(id)

          // The backend scopes GET /projects/{id} by owner (visibleToUser), so
          // it 404s and the summary throws to the global 404 page, with none
          // of the creator's project content.
          expect(response.status()).toBe(HTTP_NOT_FOUND)
          await expect(
            otherPage.getByRole('heading', { name: '404' })
          ).toBeVisible()
          await expect(otherSummary.heading).toBeHidden()
          await expect(otherPage.getByText(name)).toBeHidden()

          // The post-intervention pages took over listing a project's features
          // when BMD-1043 removed the post-intervention habitat list, whose
          // cross-user witness went with it. Their owner check runs before the
          // no-baseline redirect, so a baseline-only project is enough here.
          for (const path of [
            'area-post-intervention',
            'hedgerows-post-intervention',
            'watercourses-post-intervention'
          ]) {
            const piResponse = await otherPage.goto(`/projects/${id}/${path}`)
            expect(piResponse.status(), path).toBe(HTTP_NOT_FOUND)
            await expect(otherPage.getByText(name)).toBeHidden()
          }

          // BMD-984: the site report is reachable from this project too, and is
          // the one route that answers with a file rather than a page — so a
          // leak here would hand over a PDF of somebody else's site. Folded in
          // rather than given its own spec because the second context and the
          // other user's session are already paid for above. The backend rule
          // is covered by ../bng-metric-backend/integration-tests/report.test.js:135;
          // this is the witness that the frontend passes the 404 through as a
          // 404 rather than as a 502 or an empty download.
          const reportResponse = await otherPage.goto(reportPdfPath(id))

          expect(reportResponse.status()).toBe(HTTP_NOT_FOUND)

          // BMD-1137: this project's baseline R003 carries an orange flag, so
          // a leak would list it. BMD-1141: the metric workbook is the other
          // route answering with a file — a leak would hand over somebody
          // else's whole metric. The backend rule is covered by
          // ../bng-metric-backend/integration-tests/metric-workbook.test.js:136;
          // this is the witness that the frontend passes the 404 through.
          const flagsResponse = await otherPage.goto(`/projects/${id}/flags`)
          expect(flagsResponse.status()).toBe(HTTP_NOT_FOUND)
          await expect(otherPage.getByText(name)).toBeHidden()
          await expect(otherPage.getByText('R003')).toBeHidden()

          const metricResponse = await otherPage.goto(metricPath(id, 'xlsx'))
          expect(metricResponse.status()).toBe(HTTP_NOT_FOUND)
        } finally {
          await otherContext.close()
        }
      })
    }
  )

  // ─── Actions still to do (BMD-1111) ──────────────────────────────────────────
  //
  // SOLE WITNESS that the Actions rows count what the backend really saves.
  // The frontend unit tests hand `action-rows.js` a fabricated project, so a
  // backend that stopped saving `status: 'Incomplete'`, or changed how it
  // records Enhanced and Created, would leave them passing while the rows
  // vanished. They also cannot show that a row's `#enhanced` / `#created`
  // fragment opens the list on that tab. Do not delete without another test
  // of both.
  //
  // Each row's count is checked against the Incomplete tags on the list it
  // links to, which is what the row promises the user. The baseline test uses
  // a project other specs build, so costs no upload of its own; the
  // post-intervention test's project is built for it alone (one upload), as no
  // other file gives a row of every intervention and unit type; the project
  // details test saves, so it builds and uploads its own.
  //
  // Not witnessed here: an Incomplete tree or vertical habitat counted in the
  // area habitat rows. The count shares collectAreaFeatures with the area
  // post-intervention grid, and no journey test shows either one Incomplete
  // there; see the backend coverage proposal in project-summary.flow.md.

  test.describe(
    'Project summary — actions still to do',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // baseline-incomplete-every-layer-baseline.gpkg: H002 and HG001 with no
      // Baseline Condition and R007 with no riparian encroachment, so one
      // Incomplete habitat on each layer and the singular "record".
      test('each incomplete baseline row links to its baseline list, which shows that many Incomplete habitats', async ({
        page,
        projectSummaryPage,
        areaBaselinePage,
        hedgerowsBaselinePage,
        watercoursesBaselinePage,
        browser
      }) => {
        const project = await getBaselineStageIncompleteProject(browser)
        await projectSummaryPage.open(project.id)

        // AC2: baseline rows first, area then hedgerows then watercourses, then
        // project details, and the download row last. The whole list, so a row
        // with a count of zero, or a post-intervention row, would show here.
        expect(await projectSummaryPage.actionDescriptions()).toEqual([
          ...BASELINE_ACTIONS.map(({ description }) => description),
          // BMD-1202: the orange flags to review come before project details.
          // Their count is the file's, which this test is not about.
          FLAGS_ACTION,
          PROJECT_DETAILS_ACTION,
          DOWNLOAD_ACTION
        ])

        const listPages = {
          'area-baseline': areaBaselinePage,
          'hedgerows-baseline': hedgerowsBaselinePage,
          'watercourses-baseline-summary': watercoursesBaselinePage
        }
        for (const { link, path } of BASELINE_ACTIONS) {
          await projectSummaryPage.open(project.id)
          await projectSummaryPage.actionLink(link).click()

          await expect(page).toHaveURL(
            new RegExp(`/projects/${project.id}/${path}$`)
          )
          await expect(listPages[path].heading).toBeVisible()
          const statuses = await listPages[path].columnValues('status')
          expect(
            statuses.filter((status) => status.trim() === STATUS_INCOMPLETE),
            `Incomplete habitats listed on ${path}`
          ).toHaveLength(1)
        }
      })

      // advance-delay-both-set-every-layer.gpkg: an Incomplete Enhanced and
      // Created habitat on every layer, so all six rows. None of the Enhanced
      // or Created tabs is the one a page opens on by default (Retained), so a
      // selected tab here is the fragment's doing, on each of the three pages.
      test(
        'every incomplete Enhanced and Created row shows, Enhanced first, and opens its list on its tab',
        { tag: '@happy-path' },
        async ({
          page,
          projectSummaryPage,
          areaPostInterventionPage,
          hedgerowsPostInterventionPage,
          watercoursesPostInterventionPage,
          browser
        }) => {
          const grids = {
            areaPostInterventionPage,
            hedgerowsPostInterventionPage,
            watercoursesPostInterventionPage
          }
          // Its project is built for it alone, so this test always uploads.
          test.setTimeout(UPLOAD_TIMEOUT + 60_000)
          const project = await getAdvanceAndDelayEveryLayerProject(browser)
          await projectSummaryPage.open(project.id)

          // AC2, AC4: the six rows in order, each "record" for one, then
          // project details and download. No baseline row (the
          // baseline is complete) and no Retained row: a Retained habitat is
          // never incomplete.
          expect(await projectSummaryPage.actionDescriptions()).toEqual([
            ...POST_INTERVENTION_ACTIONS.map(({ description }) => description),
            // BMD-1202: this file's flags, after the post-intervention rows.
            FLAGS_ACTION,
            PROJECT_DETAILS_ACTION,
            DOWNLOAD_ACTION
          ])

          // AC7: each link opens its list on its tab, which shows as many
          // Incomplete habitats as the row counts.
          for (const {
            tab,
            count,
            link,
            path,
            fixture
          } of POST_INTERVENTION_ACTIONS) {
            await projectSummaryPage.open(project.id)
            await projectSummaryPage.actionLink(link).click()

            await expect(page).toHaveURL(
              new RegExp(`/projects/${project.id}/${path}$`)
            )
            const grid = grids[fixture]
            await expect(grid.tab(tab), link).toHaveAttribute(
              'aria-selected',
              'true'
            )
            await expect(grid.panelHeading(tab), link).toBeVisible()
            const statuses = await grid.columnValues(tab, 'Status')
            expect(
              statuses.filter((status) => status === STATUS_INCOMPLETE),
              `Incomplete habitats listed by "${link}"`
            ).toHaveLength(count)
          }
        }
      )

      // BMD-1073 (backend #777) saves the watercourse enhancement unit loss
      // error; BMD-1229 (frontend #609) lists it here, BMD-1228 (frontend
      // #605) on the habitat's details page. watercourse-enhancement-unit-loss.gpkg:
      // the Enhanced R006 delivers 0.69 units against 0.77 on its baseline,
      // and the Enhanced R004 gains (0.87 against 0.66).
      //
      // Sole journey witness that an upload saves enhancementUnitLoss and the
      // two pages render it. The backend decides it in
      // utilities/enrichment/post-intervention/watercourse-enhancement-unit-loss.js,
      // tested on fabricated features (watercourse-enhancement-unit-loss.test.js),
      // and no integration test uploads a file that raises it. The frontend's
      // project-summary/action-rows.test.js and
      // post-intervention-habitat-details/controller-errors.test.js render a
      // fabricated `enhancementUnitLoss: true`, so a renamed or dropped field
      // would leave them passing. Do not delete without a backend integration
      // test that uploads this file and reads the flag back from Postgres.
      test('an Enhanced watercourse with fewer units than its baseline is listed first and its details page shows the error', async ({
        page,
        projectSummaryPage,
        postInterventionHabitatDetailsPage: details,
        browser
      }) => {
        test.setTimeout(UPLOAD_TIMEOUT + 60_000)
        const project = await getWatercourseEnhancementUnitLossProject(browser)
        await projectSummaryPage.open(project.id)

        // BMD-1073 AC1, BMD-1229: R006's error row comes before every other
        // row. AC2: R004, which gains units, has none; nor is any habitat
        // Incomplete, as the error is not an incomplete status.
        expect(await projectSummaryPage.actionDescriptions()).toEqual([
          WATERCOURSE_UNIT_LOSS_ACTION,
          FLAGS_ACTION,
          PROJECT_DETAILS_ACTION,
          DOWNLOAD_ACTION
        ])

        // BMD-1073 AC1, BMD-1228: the link opens R006's details page, which
        // shows the error, and the units it still delivers (not zero).
        await projectSummaryPage
          .actionLink(watercourseUnitLossActionLink('R006'))
          .click()
        await expect(page).toHaveURL(/\/post-intervention-habitat-details\?/)
        await expect(
          page.getByRole('heading', { level: 1, name: 'R006', exact: true })
        ).toBeVisible()
        await expect(details.errorsHeading).toBeVisible()
        await expect(details.errorItems).toHaveText([
          WATERCOURSE_UNIT_LOSS_ERROR
        ])
        await expect(details.habitatUnitsValue).toHaveText('0.69')

        // AC2: R004's details page has no error panel.
        const { unitPage, label } = await openPiTabFor(
          page,
          project.id,
          'watercourse',
          'R004'
        )
        await unitPage.refLink(label, 'R004').click()
        await expect(
          page.getByRole('heading', { level: 1, name: 'R004', exact: true })
        ).toBeVisible()
        await expect(details.errorsPanel).toBeHidden()
      })

      // The project details row reads the details the backend saves, not a
      // habitat status, so it needs a witness of its own. It saves, so it
      // builds its own project and no other test shares it.
      test('a project with details missing has a row that goes once the mandatory details are saved', async ({
        page,
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        projectSummaryPage,
        projectDetailsPage
      }) => {
        const project = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )
        await uploadBaselineFileFlow.uploadFileAndWaitForSummary(
          project.id,
          SMALL_SITE_BASELINE
        )

        // AC2, AC5: a new project holds only its name, so the row shows, after
        // any habitat rows and directly above the download row.
        const before = await projectSummaryPage.actionDescriptions()
        expect(before.slice(-2)).toEqual([
          PROJECT_DETAILS_ACTION,
          DOWNLOAD_ACTION
        ])

        // AC8: the link opens Project details, naming this page to return to.
        const summaryPath = `/projects/${project.id}/project-summary`
        await projectSummaryPage.actionLink(PROJECT_DETAILS_ACTION_LINK).click()
        await expect(page).toHaveURL(
          `/project-details/${project.id}?returnUrl=${encodeURIComponent(summaryPath)}`
        )
        await expect(projectDetailsPage.heading).toBeVisible()

        await projectDetailsPage.fill(MANDATORY_PROJECT_DETAILS)
        await projectDetailsPage.submit()

        // Save comes back here, and with the optional details still blank the
        // row is gone.
        await expect(page).toHaveURL(summaryPath)
        await expect(projectSummaryPage.heading).toBeVisible()
        // BMD-1202 AC3: the small site's baseline has no incomplete habitat
        // but does have flags, so they are now the only thing left to do. The
        // Actions table still shows, holding just the flags row and the
        // download row. Only journey witness of the flags-only shape;
        // project-summary/controller.test.js renders it from a fabricated
        // project.
        await expect(projectSummaryPage.actionsTable).toBeVisible()
        expect(await projectSummaryPage.actionDescriptions()).toEqual([
          FLAGS_ACTION,
          DOWNLOAD_ACTION
        ])
      })
    }
  )

  // ─── Metric spreadsheet download (BMD-1141) ──────────────────────────────────
  //
  // SOLE WITNESS that a real workbook reaches the user under the frontend's
  // filename. project-metric/controller.test.js hands the controller made-up
  // bytes, and ../bng-metric-backend/integration-tests/metric-workbook.test.js
  // never goes through the frontend, which discards the backend's
  // content-disposition and names the file itself. Do not delete without a
  // frontend-side download test against a real backend.

  test.describe('Project summary — metric spreadsheet download', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    let project
    test.beforeAll(async ({ browser }) => {
      project = await getWatercourseDegradedBaselineProject(browser)
    })

    test(
      'each format downloads a real workbook named after the project and the date',
      { tag: ['@smoke', '@happy-path'] },
      async ({ projectSummaryPage }) => {
        // Two downloads, each allowed 45 s by the page object, so a slow
        // first build cannot leave the second to the test timeout instead
        // of its own "no download" message.
        test.slow()
        await projectSummaryPage.open(project.id)

        for (const { format, hasMacros, linkText } of METRIC_FORMATS) {
          // AC1: the link the user picks names its format. The download
          // below finds it by test id, so its wording is checked here.
          await expect(
            projectSummaryPage.metricLink(format),
            format
          ).toHaveAccessibleName(`${linkText}${METRIC_LINK_SUFFIX}`)

          const download = await projectSummaryPage.downloadMetric(format)

          // AC7: "{project name}-metric-{YYYY-MM-DD}.{format}". The shared
          // project's name has only safe characters, so it is kept whole.
          expect(download.suggestedFilename(), format).toBe(
            `${project.name}-metric-${LONDON_DATE.format(new Date())}.${format}`
          )
          expect(await download.failure(), format).toBeNull()

          // Real bytes, not an error page: a zip, with macros only in xlsm.
          const bytes = await readFile(await download.path())
          expect(bytes.subarray(0, 2).toString('latin1'), format).toBe(
            ZIP_MAGIC
          )
          expect(bytes.includes(MACROS_PART), format).toBe(hasMacros)
        }
      }
    )
  })

  test.describe(
    'Project summary — metric spreadsheet errors',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // AC11: the frontend's own guard, which answers before asking the
      // backend to build anything.
      test('a project with no baseline gets the 404 page, not a file', async ({
        createProjectFlow,
        projectDashboardPage,
        page
      }) => {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )

        const response = await page.goto(metricPath(id, 'xlsx'))

        expect(response.status()).toBe(HTTP_NOT_FOUND)
        await expect(page.getByRole('heading', { name: '404' })).toBeVisible()
      })

      test('a format the service does not make returns 400', async ({
        page
      }) => {
        const response = await page.goto(metricPath(VALID_UUID_V4, 'csv'))

        expect(response.status()).toBe(HTTP_BAD_REQUEST)
      })
    }
  )

  test.describe(
    'Project summary — route parameter validation',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('non-UUID id path param returns 400', async ({ page }) => {
        const response = await page.goto('/projects/not-a-uuid/project-summary')

        expect(response.status()).toBe(HTTP_BAD_REQUEST)
      })
    }
  )

  // The route validates `{id}` as a uuidv4, and Hapi runs validation before the
  // role pre-handler, so the role check must be driven with a real v4 id.
  describeRoleEnforcement('Project summary', 'project-summary', {
    smoke: true,
    projectId: VALID_UUID_V4
  })
  describeUnauthenticatedAccess('Project summary', 'project-summary')
  // The metric download is its own route with its own `pre` array, so the
  // summary's role gate does not cover it.
  describeRoleEnforcement('Project metric spreadsheet', 'metric.xlsx', {
    projectId: VALID_UUID_V4
  })
  describeUnauthenticatedAccess('Project metric spreadsheet', 'metric.xlsx', {
    smoke: false
  })
})
