import { test, expect } from '@fixtures'
import { FLAGS_COLUMNS } from '@pages/flags.page.js'
import { STORAGE_STATE, skipInE2e } from '@utils/env.js'
import {
  describeRoleEnforcement,
  describeUnauthenticatedAccess
} from '@utils/access-checks.js'
import { setupProject } from '@utils/project-helpers.js'
import {
  getRunAllUnitTypesPostInterventionProject,
  getRunNoHedgerowsBaselineProject,
  getRunNoHedgerowsPostInterventionProject,
  getRunNoWatercoursesProject
} from '@utils/run-projects.js'
import {
  FLAG1_TEXT as FLAG1,
  FLAG2_TEXT as FLAG2,
  FLAG5_TEXT as FLAG5,
  FLAG6_TEXT as FLAG6,
  FLAG7_TEXT as FLAG7,
  FLAG9_TEXT as FLAG9,
  ORANGE_FLAG_TEXTS
} from '@utils/orange-flag-texts.js'
import { SERVICE_TEMPLATE_ONLY } from '@utils/template-run.js'
import { AREA_HABITATS, FLAGS, SUMMARY } from '@utils/unit-type-labels.js'
import {
  noBaselineSummaryRedirectHref,
  uploadFileHref
} from '@utils/upload-file-navigation.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
const PROJECT_LABEL = 'Flags test'
const HTTP_BAD_REQUEST = 400
const HTTP_NOT_FOUND = 404
// The route validates `{id}` as a uuidv4, and Hapi runs validation before the
// role pre-handler, so the role check needs a v4-shaped id that is nobody's.
const V4_PROJECT_ID = '00000000-0000-4000-8000-000000000000'
const UNKNOWN_UUID_V4 = 'aaaaaaaa-bbbb-4ccc-bddd-ffffffffffff'
// A shared project may be built (two uploads) by whichever test asks first.
const SHARED_BUILD_TIMEOUT = 180_000

// watercourse-degraded.gpkg (getRunNoHedgerowsPostInterventionProject in the
// BNG Service template run). The backend flags R003 at both stages: its
// baseline Ditches is in Fairly Poor condition (FLAG7), and its Created
// replacement raises FLAG1, FLAG6 and FLAG7. H001, R001 and R002 are Retained,
// and R004's Created row raises nothing, so none of them is listed. Rows
// sharing a Ref fall back to stage order, Baseline first.
const DEGRADED_WATERCOURSE_ROWS = [
  {
    Stage: 'Baseline',
    Ref: 'R003',
    'Unit type': 'Watercourse',
    'Habitat type': 'Ditches',
    Flag: [FLAG7],
    'Supporting information': 'No data'
  },
  {
    Stage: 'Created',
    Ref: 'R003',
    'Unit type': 'Watercourse',
    'Habitat type': 'Ditches',
    Flag: [FLAG1, FLAG6, FLAG7],
    'Supporting information': 'Encroachment increases, with no other impact'
  }
]
// The Actions row counts flags, not habitats: one on the baseline R003 and
// three on the Created one.
const DEGRADED_WATERCOURSE_FLAG_COUNT = 4
// The baseline-stage file alone (getRunNoHedgerowsBaselineProject): only the
// baseline R003's FLAG7, so the singular wording (BMD-1202 AC1).
const SINGLE_FLAG_ACTION = '1 flag to review'
const FLAGS_ROW = /to review$/

// The project summary's Actions rows a project with no habitat to complete
// still shows (BMD-1111): its details, then the download row, always last.
const PROJECT_DETAILS_ACTION = 'Complete your project details'
const DOWNLOAD_ACTION = 'Download metric calculation spreadsheet'

const NO_DATA = 'No data'
const DELAYED_COMMENT = 'Delayed: work starts 30 or more years after the losses'

// default-site.gpkg (getRunAllUnitTypesPostInterventionProject in the BNG
// Service template run): one known row for each stage and unit type it flags,
// with vertical habitats and trees among the Area rows, and FLAG2, FLAG5,
// FLAG7 and FLAG9 in Flag ref order. H024 is flagged at both stages, so its
// Enhanced Ref must open the post-intervention page, not the baseline one.
const ENHANCED_REF = 'H024'
const DEFAULT_SITE_KNOWN_ROWS = [
  {
    Stage: 'Baseline',
    Ref: 'H024',
    'Unit type': 'Area',
    'Habitat type': 'Other coniferous woodland',
    Flag: [FLAG7],
    'Supporting information': NO_DATA
  },
  {
    Stage: 'Enhanced',
    Ref: ENHANCED_REF,
    'Unit type': 'Area',
    'Habitat type': 'Other coniferous woodland',
    Flag: [FLAG7, FLAG9],
    'Supporting information': NO_DATA
  },
  {
    Stage: 'Created',
    Ref: 'H027',
    'Unit type': 'Area',
    'Habitat type': 'Blackthorn scrub',
    Flag: [FLAG2, FLAG7],
    'Supporting information': NO_DATA
  },
  {
    Stage: 'Created',
    Ref: 'HG016',
    'Unit type': 'Hedgerow',
    'Habitat type': 'Native hedgerow with trees',
    Flag: [FLAG5, FLAG9],
    'Supporting information': DELAYED_COMMENT
  },
  {
    Stage: 'Baseline',
    Ref: 'R002',
    'Unit type': 'Watercourse',
    'Habitat type': 'Ditches',
    Flag: [FLAG7],
    'Supporting information': NO_DATA
  },
  {
    Stage: 'Created',
    Ref: 'R003',
    'Unit type': 'Watercourse',
    'Habitat type': 'Culvert',
    Flag: [FLAG5, FLAG9],
    'Supporting information': DELAYED_COMMENT
  },
  {
    Stage: 'Enhanced',
    Ref: 'T001',
    'Unit type': 'Area',
    'Habitat type': 'Urban tree',
    Flag: [FLAG9],
    'Supporting information': 'Crown works and mulching to raise the condition'
  },
  {
    Stage: 'Enhanced',
    Ref: 'V002',
    'Unit type': 'Area',
    'Habitat type': 'Ground based green wall',
    Flag: [FLAG5],
    'Supporting information': NO_DATA
  },
  {
    Stage: 'Created',
    Ref: 'V003',
    'Unit type': 'Area',
    'Habitat type': 'Artificial features of hard structures',
    Flag: [FLAG5, FLAG7, FLAG9],
    'Supporting information': DELAYED_COMMENT
  }
]

const STAGES = ['Baseline', 'Created', 'Enhanced']
const UNIT_TYPES = ['Area', 'Hedgerow', 'Watercourse']

// The head of the left navigation on a flagged project (BMD-1179).
const NAV_HEAD = [SUMMARY, FLAGS, AREA_HABITATS]
const NO_FLAGS_NAV_HEAD = [SUMMARY, AREA_HABITATS]

// The sortable table compares a Ref by its data-sort-value, which pads every
// run of digits, so "H9" sorts before "H10".
function refSortKey(reference) {
  return reference.replaceAll(/\d+/g, (digits) => digits.padStart(12, '0'))
}

/**
 * Whether the Refs are in ascending order within each run of equal values in
 * the sorted column — the tie-by-Ref rule.
 */
function tiesInRefOrder(sortedValues, refs) {
  return sortedValues.every(
    (value, index) =>
      index === 0 ||
      value !== sortedValues[index - 1] ||
      refSortKey(refs[index - 1]).localeCompare(refSortKey(refs[index])) <= 0
  )
}

/**
 * Whether the rows are in the page's default order: Ref ascending, and rows
 * sharing a Ref in stage order, Baseline first.
 */
function inDefaultOrder(rows) {
  return rows.every((row, index) => {
    if (index === 0) {
      return true
    }
    const previous = rows[index - 1]
    const byRef = refSortKey(previous.Ref).localeCompare(refSortKey(row.Ref))
    return (
      byRef < 0 ||
      (byRef === 0 &&
        STAGES.indexOf(previous.Stage) <= STAGES.indexOf(row.Stage))
    )
  })
}

// The Flags page (BMD-1137) and its Actions row on the project summary
// (BMD-1202). Read-only: every describe reads a project other specs already
// build through @utils/run-projects.js, so in CI (one worker) this file costs
// no upload of its own. Serial so each shared build happens once.
//
// SOLE WITNESS that the flag codes the backend saves reach the page, in the
// right stage, worded, and that the Actions row counts what the page lists.
// The frontend unit tests (flags/controller.test.js, orange-flags.test.js,
// action-rows.test.js) hand the page fabricated projects, and the backend's
// integration-tests/orange-flags.test.js never renders. Do not delete without
// another test that renders flags from a real upload.
//
// Not witnessed here: the "Flags have not been checked" inset. It needs a
// project saved before BMD-822, which no upload can now produce; its rendering
// is covered by flags/controller.test.js. See flags.flow.md.
test.describe('project-management', { tag: '@project-management' }, () => {
  test.describe.configure({ mode: 'serial', timeout: SHARED_BUILD_TIMEOUT })

  // ─── Page content ───────────────────────────────────────────────────────────

  test.describe('Flags — page content', { tag: SERVICE_TEMPLATE_ONLY }, () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    let project
    test.beforeAll(async ({ browser }) => {
      project = await getRunNoHedgerowsPostInterventionProject(browser)
    })

    test(
      'lists each flagged habitat with its stage, type, worded flags in code order and supporting information',
      { tag: ['@smoke', '@cross-browser'] },
      async ({ flagsPage }) => {
        await flagsPage.open(project.id)

        await expect(flagsPage.heading).toBeVisible()
        await expect(flagsPage.caption(project.name)).toBeVisible()
        await expect(flagsPage.currentNavItem()).toBeVisible()
        await expect(flagsPage.currentNavItem()).toHaveAttribute(
          'aria-current',
          'page'
        )
        await expect(flagsPage.columnHeaders()).toHaveText(FLAGS_COLUMNS)
        // AC1/AC10: the button goes to the upload-type page and back here.
        await expect(flagsPage.uploadFileButton).toHaveAttribute(
          'href',
          uploadFileHref(project.id, `/projects/${project.id}/flags`)
        )

        // AC3/AC5: Retained habitats and unflagged ones are left out, rows
        // are in Ref order, and a habitat's flags read FLAG1 to FLAG10.
        expect(await flagsPage.rows()).toEqual(DEGRADED_WATERCOURSE_ROWS)

        await expect(flagsPage.noFlagsMessage).toBeHidden()
        await expect(flagsPage.notWorkedOutMessage).toBeHidden()
      }
    )
  })

  // ─── Every stage and unit type ──────────────────────────────────────────────

  test.describe(
    'Flags — every stage and unit type',
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getRunAllUnitTypesPostInterventionProject(browser)
      })

      // default-site.gpkg flags habitats on every unit type at every stage.
      //
      // SOLE WITNESS that an Enhanced habitat's saved flags reach the page
      // (AC2) and that its Ref opens the post-intervention details page
      // (AC9). collectFlaggedHabitats takes Enhanced rows on a branch of its
      // own; orange-flags.test.js and flags/controller.test.js test it with
      // fabricated projects, and the backend's integration-tests/
      // orange-flags.test.js saves Enhanced flags but never renders them.
      // Do not delete without another test that renders an Enhanced row
      // from a real upload. Also the only journey check of the default Ref
      // order (AC5) across distinct, padded Refs.
      test('lists flagged habitats at every stage and unit type, in Ref order, with an Enhanced Ref opening its details', async ({
        flagsPage,
        page
      }) => {
        await flagsPage.open(project.id)

        const rows = await flagsPage.rows()
        expect([...new Set(rows.map((row) => row.Stage))].sort()).toEqual(
          STAGES
        )
        expect(
          [...new Set(rows.map((row) => row['Unit type']))].sort()
        ).toEqual(UNIT_TYPES)
        // AC2/AC3: known rows keep their stage, unit type and flags, in
        // Flag ref order.
        expect(rows).toEqual(expect.arrayContaining(DEFAULT_SITE_KNOWN_ROWS))

        // AC2: every listed habitat has a flag, each in the ticket's words.
        expect(rows.filter((row) => row.Flag.length === 0)).toEqual([])
        const texts = [...new Set(rows.flatMap((row) => row.Flag))]
        expect(
          texts.filter((text) => !ORANGE_FLAG_TEXTS.includes(text))
        ).toEqual([])

        // AC5: Ref ascending, and only Ref marked as sorted.
        expect(inDefaultOrder(rows)).toBe(true)
        await expect(flagsPage.columnHeader('Ref')).toHaveAttribute(
          'aria-sort',
          'ascending'
        )
        for (const column of ['Stage', 'Unit type', 'Habitat type']) {
          await expect(flagsPage.columnHeader(column), column).toHaveAttribute(
            'aria-sort',
            'none'
          )
        }

        // AC9: the Enhanced H024 opens the post-intervention details page,
        // not the baseline H024's.
        await flagsPage.refLink('Enhanced', ENHANCED_REF).click()

        await expect(page).toHaveURL(
          new RegExp(
            `/post-intervention-habitat-details\\?featureId=[^&]+&projectId=${project.id}$`
          )
        )
        await expect(
          page.getByRole('heading', {
            level: 1,
            name: new RegExp(ENHANCED_REF)
          })
        ).toBeVisible()
      })
    }
  )

  // ─── Entry points ───────────────────────────────────────────────────────────

  test.describe('Flags — entry points', { tag: SERVICE_TEMPLATE_ONLY }, () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    let project
    test.beforeAll(async ({ browser }) => {
      project = await getRunNoHedgerowsPostInterventionProject(browser)
    })

    // BMD-1202: the row counts flags, not flagged habitats, so its count is
    // the number of Flag lines on the page it opens.
    test(
      "the summary's Actions row counts every flag on the Flags page it opens",
      { tag: ['@regression', '@happy-path'] },
      async ({ projectSummaryPage, flagsPage, page }) => {
        await projectSummaryPage.open(project.id)

        expect(await projectSummaryPage.actionDescriptions()).toContain(
          `${DEGRADED_WATERCOURSE_FLAG_COUNT} flags to review`
        )
        await projectSummaryPage.actionLink('View flags').click()

        await expect(page).toHaveURL(`/projects/${project.id}/flags`)
        await expect(flagsPage.heading).toBeVisible()
        expect(await flagsPage.flagCount()).toBe(
          DEGRADED_WATERCOURSE_FLAG_COUNT
        )
      }
    )

    // BMD-1202 AC1: one flag reads "flag", not "flags". The rule is the
    // frontend's (action-rows.test.js, a fabricated project); this is the only
    // journey test to render the singular from a real upload. The project is
    // shared with project-summary.spec.js, so one worker builds it once.
    test(
      'a single flag reads "1 flag to review" and links to the Flags page',
      { tag: '@regression' },
      async ({ projectSummaryPage, browser }) => {
        const singleFlagProject =
          await getRunNoHedgerowsBaselineProject(browser)
        await projectSummaryPage.open(singleFlagProject.id)

        const descriptions = await projectSummaryPage.actionDescriptions()
        expect(
          descriptions.filter((description) => FLAGS_ROW.test(description))
        ).toEqual([SINGLE_FLAG_ACTION])
        await expect(
          projectSummaryPage.actionLink('View flags')
        ).toHaveAttribute('href', `/projects/${singleFlagProject.id}/flags`)
      }
    )

    // BMD-1179: the item sits between Summary and Area habitats, reads just
    // "Flags" (no count or badge), keeps its place on its own page, and is
    // the only current item there. Sole journey witness for the position;
    // the frontend's unit-type-navigation.test.js checks it against
    // fabricated projects only.
    test(
      'the Flags item in the left navigation, between Summary and Area habitats, opens the Flags page as the only current item',
      { tag: '@regression' },
      async ({ projectSummaryPage, flagsPage, page }) => {
        await projectSummaryPage.open(project.id)

        expect(
          (await projectSummaryPage.navItemTexts()).slice(0, NAV_HEAD.length)
        ).toEqual(NAV_HEAD)
        await projectSummaryPage.navLink(FLAGS).click()

        await expect(page).toHaveURL(`/projects/${project.id}/flags`)
        await expect(flagsPage.heading).toBeVisible()
        const items = await flagsPage.navItemTexts()
        expect(items.slice(0, NAV_HEAD.length)).toEqual(NAV_HEAD)
        await expect(flagsPage.currentNavItems()).toHaveCount(1)
        await expect(flagsPage.currentNavItems()).toHaveText(FLAGS)
        // Every other item is still available as a link.
        expect(await flagsPage.navLinkTexts()).toEqual(
          items.filter((item) => item !== FLAGS)
        )
      }
    )
  })

  // ─── Habitat details link ───────────────────────────────────────────────────

  test.describe(
    'Flags — habitat details link',
    { tag: SERVICE_TEMPLATE_ONLY },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getRunNoHedgerowsPostInterventionProject(browser)
      })

      // Each stage links to its own details page (AC9): the two R003 rows are
      // different features with the same Ref. The baseline one is locked (the
      // project has post-intervention data) and still shows its saved flag in
      // the details page's Flags panel (BMD-1114 AC1). Since BMD-962 (frontend
      // PR#601) the Baseline link carries this page as its returnUrl, so Back
      // and Cancel on baseline habitat details come back here. The
      // post-intervention details page takes only its own list as a return
      // target, so the Created link carries none.
      test(
        "a row's Ref opens that habitat's details page for its stage",
        { tag: ['@regression', '@happy-path'] },
        async ({ flagsPage, baselineHabitatDetailsPage, page }) => {
          const flagsPath = `/projects/${project.id}/flags`
          const opened = [
            {
              stage: 'Baseline',
              path: '/baseline-habitat-details',
              returnUrl: flagsPath
            },
            {
              stage: 'Created',
              path: '/post-intervention-habitat-details',
              returnUrl: null
            }
          ]
          for (const { stage, path, returnUrl } of opened) {
            await flagsPage.open(project.id)
            await flagsPage.refLink(stage, 'R003').click()

            await expect(page, stage).toHaveURL(
              new RegExp(`${path}\\?featureId=[^&]+&projectId=${project.id}`)
            )
            const { searchParams } = new URL(page.url())
            expect(searchParams.get('projectId'), stage).toBe(project.id)
            expect(searchParams.get('returnUrl'), stage).toBe(returnUrl)
            await expect(
              page.getByRole('heading', { level: 1, name: /R003/ }),
              stage
            ).toBeVisible()
          }

          // Back on the locked baseline R003: no form, and its one saved
          // flag in the panel (the post-intervention panel is BMD-1133).
          await flagsPage.open(project.id)
          await flagsPage.refLink('Baseline', 'R003').click()
          await expect(page).toHaveURL(/\/baseline-habitat-details\?/)
          await expect(baselineHabitatDetailsPage.flagsHeading).toBeVisible()
          await expect(baselineHabitatDetailsPage.saveButton).toHaveCount(0)
          await expect(baselineHabitatDetailsPage.flagItems).toHaveText([FLAG7])
          // BMD-962 AC1 and AC2: Back and Cancel return to the Flags page it
          // was opened from. Both render the same computed href, so each is
          // checked and clicked on its own: a check for the string alone
          // passes off whichever link still carries it.
          //
          // This is the journey check that the Flags page's returnUrl is
          // honoured. A click from the Flags page also sends it as the
          // Referer, which the frontend falls back to, so the page is loaded
          // again without one (page.goto sends none): only returnUrl can then
          // name the Flags page. From a baseline list, returnUrl and the
          // fallback are the same URL, so no list test can tell them apart.
          const flagsUrl = new URL(flagsPath, page.url()).href
          const { backLink, cancelLink } = baselineHabitatDetailsPage
          await page.goto(page.url())
          await expect(backLink).toHaveAttribute('href', flagsPath)
          await expect(cancelLink).toHaveAttribute('href', flagsPath)

          await backLink.click()
          await expect(page).toHaveURL(flagsUrl)
          await expect(flagsPage.heading).toBeVisible()

          // Re-enter by the Ref link, then drop the Referer as above.
          await flagsPage.refLink('Baseline', 'R003').click()
          await expect(page).toHaveURL(/\/baseline-habitat-details\?/)
          await page.goto(page.url())
          await cancelLink.click()
          await expect(page).toHaveURL(flagsUrl)
          await expect(flagsPage.heading).toBeVisible()
        }
      )
    }
  )

  // ─── Sorting ────────────────────────────────────────────────────────────────

  test.describe(
    'Flags — sorting',
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getRunAllUnitTypesPostInterventionProject(browser)
      })

      // The default site flags habitats on every unit type at every stage, so
      // Unit type ties on most rows. The Flags table is the one grid whose Ref
      // is not its first column: it names it with data-ref-column, and a tie
      // must still fall back to Ref, ascending, in both directions.
      test('sorting by Unit type groups the rows, with Refs ascending within each group in both directions', async ({
        flagsPage
      }) => {
        await flagsPage.open(project.id)

        for (const direction of ['ascending', 'descending']) {
          await flagsPage.sortButton('Unit type').click()
          await expect(flagsPage.columnHeader('Unit type')).toHaveAttribute(
            'aria-sort',
            direction
          )

          const unitTypes = await flagsPage.columnValues('Unit type')
          const refs = await flagsPage.columnValues('Ref')
          const groups = [...new Set(unitTypes)]
          expect(groups, direction).toEqual(
            direction === 'ascending' ? UNIT_TYPES : [...UNIT_TYPES].reverse()
          )
          expect(tiesInRefOrder(unitTypes, refs), direction).toBe(true)
        }
      })
    }
  )

  // ─── No flags ───────────────────────────────────────────────────────────────

  test.describe(
    'Flags — no flags',
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getRunNoWatercoursesProject(browser)
      })

      // trading-higher-deficit-not-covered-from-below-baseline.gpkg: the
      // backend works the flags out and finds none, so every habitat has an
      // empty orangeFlags. The page says so, the summary has no flags row,
      // and the left navigation does not link the page (BMD-1179).
      test('a project with no flags says so, has no flags row in its summary and no Flags link in the left nav', async ({
        flagsPage,
        projectSummaryPage
      }) => {
        await flagsPage.open(project.id)

        await expect(flagsPage.noFlagsMessage).toHaveText('No orange flags')
        await expect(flagsPage.table).toHaveCount(0)
        await expect(flagsPage.notWorkedOutMessage).toHaveCount(0)

        await projectSummaryPage.open(project.id)
        // BMD-1202 AC2: no flags row, not even one with a count of zero, and
        // every other row still shown — the whole list, so a stray row fails.
        expect(await projectSummaryPage.actionDescriptions()).toEqual([
          PROJECT_DETAILS_ACTION,
          DOWNLOAD_ACTION
        ])
        // Anchor on a link that is always there, so the absence below is read
        // from a rendered nav. navItem matches text too: hidden, not disabled.
        await expect(projectSummaryPage.navLink(AREA_HABITATS)).toBeVisible()
        await expect(projectSummaryPage.navItem(FLAGS)).toHaveCount(0)
        // With no Flags item, Area habitats follows Summary directly.
        expect(
          (await projectSummaryPage.navItemTexts()).slice(
            0,
            NO_FLAGS_NAV_HEAD.length
          )
        ).toEqual(NO_FLAGS_NAV_HEAD)
      })
    }
  )

  // ─── Guard redirect ─────────────────────────────────────────────────────────

  test.describe('Flags — guard redirect', { tag: '@regression' }, () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    // The page's own copy of the no-baseline guard, sending the user to the
    // summary, which in turn sends them to the upload-type page (BMD-1076).
    test('a project with no baseline is redirected via the summary to the upload-type page', async ({
      createProjectFlow,
      projectDashboardPage,
      flagsPage,
      page
    }) => {
      const { id } = await setupProject(
        createProjectFlow,
        projectDashboardPage,
        PROJECT_LABEL
      )

      await flagsPage.open(id)

      await expect(page).toHaveURL(noBaselineSummaryRedirectHref(id))
    })
  })

  // ─── Error state ────────────────────────────────────────────────────────────

  test.describe('Flags — error state', { tag: '@regression' }, () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    test('unknown project UUID returns the 404 error page', async ({
      flagsPage,
      page
    }) => {
      const response = await flagsPage.open(UNKNOWN_UUID_V4)

      expect(response.status()).toBe(HTTP_NOT_FOUND)
      await expect(page.getByRole('heading', { name: '404' })).toBeVisible()
      await expect(flagsPage.heading).toBeHidden()
    })
  })

  // ─── Cross-user visibility ──────────────────────────────────────────────────
  //
  // Covered in project-summary.spec.js, "Project summary — cross-user
  // visibility", which already pays for the second user's context.

  // ─── Route parameter validation ─────────────────────────────────────────────

  test.describe(
    'Flags — route parameter validation',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('non-UUID id path param returns 400', async ({ page }) => {
        const response = await page.goto('/projects/not-a-uuid/flags')

        expect(response.status()).toBe(HTTP_BAD_REQUEST)
      })
    }
  )

  // ─── Access control ─────────────────────────────────────────────────────────

  describeRoleEnforcement('Flags', 'flags', { projectId: V4_PROJECT_ID })
  describeUnauthenticatedAccess('Flags', 'flags', { smoke: false })
})
