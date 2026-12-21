import { test, expect } from '@fixtures'
import {
  STORAGE_STATE,
  NO_PROJECTS_STORAGE_STATE,
  skipInE2e,
  baseUrl,
  runMode
} from '@utils/env.js'
import { setupProject } from '@utils/project-helpers.js'
import { noBaselineSummaryRedirectHref } from '@utils/upload-file-navigation.js'
import { CreateProjectFlow } from '@flows/project-management/create-project.flow.js'
import { UploadPostInterventionFileFlow } from '@flows/upload-post-intervention/upload-post-intervention-file.flow.js'
import { ProjectDashboardPage } from '@pages/project-dashboard.page.js'
import {
  ErrorFilePage,
  SERVICE_PROBLEM_HEADING,
  problem
} from '@pages/error-file.page.js'
import { findPiRef, openPiTabFor } from '@utils/post-intervention-grid.js'
import { getDefaultSiteProject } from '@utils/run-projects.js'
import {
  expectStoredProjectUnchanged,
  readStoredUnits
} from '@utils/stored-project.js'
import {
  AREA_HABITATS,
  HEDGEROWS,
  STATUS_INCOMPLETE,
  TILE_BASELINE
} from '@utils/unit-type-labels.js'
import {
  ADVANCE_AND_DELAY_EVERY_LAYER,
  BASELINE_AREA_INCOMPLETE,
  BASELINE_INCOMPLETE_EVERY_LAYER,
  CANAL_OUTSIDE_OVER_LIMIT,
  COMMENT_INVALID_CHARACTERS,
  COMMENT_TOO_LONG,
  DEFAULT_SITE,
  DISTINCTIVENESS_POST_INTERVENTION_ONLY,
  HABITAT_REF_MISSING_AND_COMMENT_INVALID,
  HEDGEROW_DEGRADE_NO_ADVANCE,
  IRREPLACEABLE_AREA_HABITAT_POST_INTERVENTION_ONLY,
  PARENT_SHAPE_CHANGED,
  POST_INTERVENTION_HABITAT_REF_BLANK,
  REDLINE_MULTIPLE_GEOMETRY_COLUMNS,
  REDLINE_NO_GEOMETRY_COLUMN,
  REDLINE_WRONG_GEOMETRY_TYPE,
  REMEANDERED_WATERCOURSE_OUTSIDE,
  SMALL_SITE,
  SMALL_SITE_BASELINE,
  UNENHANCEABLE_AREA,
  UNENHANCEABLE_TREE,
  UNENHANCEABLE_VERY_LOW_HEDGEROW,
  UNENHANCEABLE_WATERCOURSE,
  WATERCOURSE_DEGRADED
} from '@utils/service-template-files.js'
import { FLAG11_TEXT } from '@utils/orange-flag-texts.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
const PROJECT_LABEL = 'Upload post-intervention flow test'

// CDP Uploader must be running; meta-refresh polling can take up to 120 s in the
// worst case (esp. the real uploader in e2e), so allow the full window.
const UPLOAD_TIMEOUT = 120_000
const UPLOADER_REJECTION_FILE = 'Uploader rejected - virus.gpkg'
const UPLOADER_REJECTION_SKIP_REASON =
  'Relies on the mock uploader rejecting filenames containing "virus" — CDP runs the real scanner'
const FORMAT_ERROR_FILE = 'Not a valid geopackage.gpkg'
// A post-intervention file in the legacy Natural England template, kept to show
// the service refuses one.
const LEGACY_POST_INTERVENTION_FILE = 'legacy-template/post-intervention.gpkg'
const FORMAT_ERROR_MESSAGE = 'The selected file must be a GeoPackage (.gpkg)'
const ERROR_SUMMARY_TITLE = 'There is a problem'
const UNITS_2DP = /^\d+\.\d{2}$/

const TREE_REF = /^T\d+$/
const KM_PRECISION = 2
const ERROR_FILE_URL = '/error-file'
// Where the drop-out page's Back link and "upload a new file" go.
const uploadHref = (id) => `/projects/${id}/upload-post-intervention-file`

// The file checks upload files from the harness corpus:
// describeServiceTemplateImports holds the files the service refuses and those
// it accepts, and describeServiceTemplateChecks what only the template's files
// can get wrong.

// The files the happy path uploads: a baseline, then a
// post-intervention file over it, and an area habitat the second lists.
const HAPPY_PATH = {
  baseline: SMALL_SITE_BASELINE,
  postIntervention: SMALL_SITE,
  area: 'H002'
}

// The replacement's two files: the first has a
// Retained hedgerow the second lacks, in both its stages; the second has an
// area habitat to show it was stored.
const REPLACEMENT = {
  first: DEFAULT_SITE,
  firstOnlyHedgerow: 'HG010',
  second: SMALL_SITE,
  secondArea: 'H002',
  // The one baseline watercourse in each file enhanced onto a longer route, so
  // the one with the Check lengths flag (BMD-1244).
  firstCheckLengths: 'Baseline R006',
  secondCheckLengths: 'Baseline R005'
}

// A valid file, for a test about who may upload it.
const VALID_FILE = SMALL_SITE

// ─── E2E happy path ─────────────────────────────────────────────────────────

function describeHappyPath() {
  test.describe(
    'Upload post-intervention — happy path',
    { tag: ['@smoke', '@happy-path'] },
    () => {
      // BMD-1043 (frontend PR#352): a successful upload lands on the project
      // summary, and the project task list and post-intervention habitat list
      // are gone. The upload is made over a baseline because without one the
      // summary redirects to the upload-type page (BMD-1076) and the
      // post-intervention pages redirect — nothing would show the upload was
      // stored.
      test(
        'uploading a valid .gpkg file reaches the project summary and lists its habitats',
        { tag: '@cross-browser' },
        async ({
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow,
          uploadPostInterventionFileFlow,
          projectSummaryPage,
          page
        }) => {
          // Two real uploads back this test.
          test.setTimeout(UPLOAD_TIMEOUT * 2)

          const { id } = await setupProject(
            createProjectFlow,
            projectDashboardPage,
            PROJECT_LABEL
          )
          await uploadBaselineFileFlow.uploadFileAndWaitForSummary(
            id,
            HAPPY_PATH.baseline
          )
          await expect(
            projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
          ).toBeVisible()
          await expect(projectSummaryPage.unitSection(HEDGEROWS)).toBeVisible()

          await uploadPostInterventionFileFlow.uploadFileAndWaitForSummary(
            id,
            HAPPY_PATH.postIntervention
          )

          // The post-intervention document is stored: the summary stops offering
          // its upload, and the file's parcels are listed on the area habitats
          // post-intervention page.
          await expect(projectSummaryPage.heading).toBeVisible()
          await expect(
            projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
          ).toHaveCount(0)
          const { unitPage, label } = await openPiTabFor(
            page,
            id,
            'area',
            HAPPY_PATH.area
          )
          await expect(unitPage.refLink(label, HAPPY_PATH.area)).toBeVisible()
        }
      )
    }
  )
}

// ─── Replacing an existing post-intervention upload ──────────────────────────

// BMD-850 AC6: a second post-intervention upload replaces the stored document
// wholesale — features in the old file and absent from the new one disappear,
// along with their units. Since BMD-1056/BMD-1066 (backend PR #478) it also
// replaces the baseline, derived again from the new file's non-Created rows.
//
// Sole browser witness for that. The backend counterpart
// (../bng-metric-backend/integration-tests/post-intervention-persistence.test.js,
// "AC6 replaces PI while leaving baseline unchanged") uploads the same fixture
// twice, so it can only assert the uploadId changed and the row counts match;
// it can neither show which file's features ended up stored nor that the pages
// re-render from them. The two fixtures below differ by a whole layer, which
// is what makes a replace distinguishable from a merge or a no-op.
//
// Also the sole witness that a replacement file replaces the saved orange flags
// (BMD-1244 AC5, BMD-822 AC14), here Check lengths (FLAG11). The backend's
// baseline-check-lengths-flag.test.js clears it from a fabricated document; no
// backend integration test reads FLAG11 from an imported file. Deleting the
// flag checks leaves nothing to show a stale flag surviving a re-upload.
function describePostInterventionReplacement() {
  test.describe(
    'Upload post-intervention — replacing an existing upload',
    { tag: '@regression' },
    () => {
      test('re-uploading replaces the post-intervention habitats and re-derives the baseline from the new file', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        hedgerowsBaselinePage,
        flagsPage,
        page
      }) => {
        // Two real uploads back this test. No baseline upload: the
        // post-intervention file derives its own (BMD-1056/BMD-1066).
        test.setTimeout(UPLOAD_TIMEOUT * 2)

        const { id, name } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )

        await uploadPostInterventionFileFlow.uploadFileAndWaitForSummary(
          id,
          REPLACEMENT.first
        )
        expect(
          await findPiRef(page, id, 'hedgerow', REPLACEMENT.firstOnlyHedgerow)
        ).not.toBeNull()
        // It is Retained, so the baseline carries it too.
        await hedgerowsBaselinePage.open(id)
        await expect(
          hedgerowsBaselinePage.refLink(REPLACEMENT.firstOnlyHedgerow)
        ).toBeVisible()

        await flagsPage.open(id)
        expect(await flagsPage.rowsWithFlag(FLAG11_TEXT)).toEqual([
          REPLACEMENT.firstCheckLengths
        ])

        // The second file does not have that hedgerow in either stage.
        await uploadPostInterventionFileFlow.uploadFileAndWaitForSummary(
          id,
          REPLACEMENT.second
        )

        // The new file's area habitats render...
        expect(
          await findPiRef(page, id, 'area', REPLACEMENT.secondArea)
        ).not.toBeNull()
        // ...and the previous file's hedgerow is gone rather than merged in,
        // from the post-intervention document and the baseline alike.
        expect(
          await findPiRef(page, id, 'hedgerow', REPLACEMENT.firstOnlyHedgerow)
        ).toBeNull()
        await hedgerowsBaselinePage.open(id)
        await expect(hedgerowsBaselinePage.heading).toBeVisible()
        await expect(
          hedgerowsBaselinePage.refLink(REPLACEMENT.firstOnlyHedgerow)
        ).toHaveCount(0)

        // BMD-1244 AC5: Check lengths comes from the new file alone.
        await flagsPage.open(id)
        expect(await flagsPage.rowsWithFlag(FLAG11_TEXT)).toEqual([
          REPLACEMENT.secondCheckLengths
        ])

        // BMD-1043 made every dashboard row link to the summary. Asserted here
        // for a project carrying both documents from real uploads; the
        // summary's own rendering for such a project is covered in
        // test/specs/project-management/project-summary.spec.js.
        await projectDashboardPage.open()
        await expect(projectDashboardPage.projectLink(name)).toHaveAttribute(
          'href',
          `/projects/${id}/project-summary`
        )
      })
    }
  )
}

function expectLinearRowMatchesFile(row, expected) {
  expect(row.habitatType).toBe(expected.habitatType)
  expect(row.condition).toBe(expected.condition)
  expect(Number.parseFloat(row.size)).toBeCloseTo(expected.km, KM_PRECISION)
}

// ─── No pending upload ───────────────────────────────────────────────────────

function describeNoPendingUpload() {
  test.describe(
    'Post-intervention upload received — no pending upload',
    { tag: '@regression' },
    () => {
      test('visiting the received page without a pending upload redirects to the upload form', async ({
        createProjectFlow,
        projectDashboardPage,
        page
      }) => {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )

        // No upload has been initiated, so the session holds no
        // postInterventionPendingUploadId; the handler must bounce the user
        // back to the upload form.
        await page.goto(`/projects/${id}/post-intervention-upload-received`)

        await expect(page).toHaveURL(
          new RegExp(`/projects/${id}/upload-post-intervention-file`)
        )
      })
    }
  )
}

// ─── Format error ────────────────────────────────────────────────────────────

function describeFormatError() {
  test.describe(
    'Upload post-intervention — format error',
    { tag: '@regression' },
    () => {
      // One upload covers both the error-summary render and the link's
      // focus-move: the format error is a one-time session flash, so a fresh
      // navigation would lose it — the two assertions must share a page session.
      test('uploading a non-GeoPackage file shows the error summary, and its link moves focus to the file-selection button', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        uploadPostInterventionFilePage,
        page
      }) => {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )

        await uploadPostInterventionFileFlow.uploadFile(id, FORMAT_ERROR_FILE)

        await page.waitForURL(
          new RegExp(`/projects/${id}/upload-post-intervention-file`),
          { timeout: UPLOAD_TIMEOUT }
        )

        const summary = uploadPostInterventionFilePage.errorSummary
        await expect(summary).toBeVisible()
        await expect(
          summary.getByRole('heading', { name: ERROR_SUMMARY_TITLE })
        ).toBeVisible()
        const errorLink = summary.getByRole('link', {
          name: FORMAT_ERROR_MESSAGE
        })
        await expect(errorLink).toBeVisible()

        await errorLink.click()

        await expect(
          uploadPostInterventionFilePage.chooseFileButton
        ).toBeFocused()
      })
    }
  )
}

// ─── Refused uploads ─────────────────────────────────────────────────────────

async function uploadToErrorFile(fixtures, fixture) {
  const {
    createProjectFlow,
    projectDashboardPage,
    uploadPostInterventionFileFlow,
    page
  } = fixtures
  const { id } = await setupProject(
    createProjectFlow,
    projectDashboardPage,
    PROJECT_LABEL
  )
  await uploadPostInterventionFileFlow.uploadFile(id, fixture)
  await page.waitForURL(ERROR_FILE_URL, { timeout: UPLOAD_TIMEOUT })
  return id
}

// The `column` cell of `ref` in whichever intervention tab holds it.
async function piCell(page, projectId, type, ref, column) {
  const { unitPage, label } = await openPiTabFor(page, projectId, type, ref)
  const index = await unitPage.columnIndex(label, column)
  return unitPage
    .featureRows(label)
    .filter({ has: page.getByRole('link', { name: ref, exact: true }) })
    .locator('td')
    .nth(index)
}

// The Units cell of `ref` in whichever intervention tab holds it.
function piUnitsCell(page, projectId, type, ref) {
  return piCell(page, projectId, type, ref, 'Units')
}

// BASELINE_NOT_ENHANCEABLE is an eligibility problem: shown alone, naming the
// habitat, with the metric tool link (in a new tab, as every one is since
// BMD-1110) and no line about uploading a new file.
async function assertUnenhanceableDropout(errorFilePage, id, habitat) {
  await errorFilePage.expectDropout({
    backHref: uploadHref(id),
    intro: null,
    problems: [problem('BASELINE_NOT_ENHANCEABLE', { items: [habitat] })]
  })
  await errorFilePage.expectMetricToolLink()
}

// ─── Cross-user access ───────────────────────────────────────────────────────

// The GET on the upload form does not check project ownership — it renders for
// any authenticated completer, because the projectId is only a path segment
// used to build the upload session. Ownership is enforced at validation time:
// the backend scopes the project to the caller's org context, so the save can't
// find it and the frontend surfaces a misleading error page: a
// VALIDATION_FAILED error, worded as a service problem, as on the baseline
// upload ("There is a problem with the service", frontend PR#483, kept by
// BMD-1110 until UCD words it); before that it was the Natural England
// catch-all. The page was
// verified against the running stack before BMD-1110, and its BMD-1110
// wording and Back link against frontend PR #581 in this PR's CI run.
function describeCrossUserAccess() {
  test.describe(
    'Upload post-intervention — cross-user access',
    { tag: '@regression' },
    () => {
      test.skip(
        skipInE2e(NO_PROJECTS_STORAGE_STATE),
        'Requires a second stub-auth profile — not available in e2e mode'
      )

      // FIXME(BMD-1233): since backend #786 and frontend #615 (2026-12-11)
      // the second user's GET of the upload page answers 502, not 200, so
      // this fails at its first status check. Parked until BMD-1233 is picked
      // up: re-derive the cross-user behaviour then, and restore as test().
      test.fixme('uploading a valid file against another user’s project id reaches the misleading service-problem page, and nothing is persisted', async ({
        browser
      }) => {
        const ownerContext = await browser.newContext({
          storageState: STORAGE_STATE,
          baseURL: baseUrl
        })
        const ownerPage = await ownerContext.newPage()
        const { id: ownerProjectId } = await setupProject(
          new CreateProjectFlow(ownerPage),
          new ProjectDashboardPage(ownerPage),
          PROJECT_LABEL
        )
        await ownerContext.close()

        const otherContext = await browser.newContext({
          storageState: NO_PROJECTS_STORAGE_STATE,
          baseURL: baseUrl
        })
        try {
          const otherPage = await otherContext.newPage()
          const otherErrorFilePage = new ErrorFilePage(otherPage)

          const getResponse = await otherPage.goto(
            `/projects/${ownerProjectId}/upload-post-intervention-file`
          )
          // The GET step doesn't block on ownership — it renders the form
          // regardless (see comment above), so this is 200 not 404/403.
          expect(getResponse.status()).toBe(200)

          await new UploadPostInterventionFileFlow(otherPage).uploadFile(
            ownerProjectId,
            VALID_FILE
          )
          await otherPage.waitForURL(ERROR_FILE_URL, {
            timeout: UPLOAD_TIMEOUT
          })

          await otherErrorFilePage.expectDropout({
            backHref: uploadHref(ownerProjectId),
            heading: SERVICE_PROBLEM_HEADING,
            intro: null,
            problems: [problem('VALIDATION_FAILED', { items: [] })]
          })
        } finally {
          await otherContext.close()
        }
      })
    }
  )
}

// ─── Uploader-level rejection (reachability unconfirmed) ─────────────────────

function describeUploaderRejection() {
  test.describe(
    'Upload post-intervention — CDP Uploader rejection',
    { tag: '@regression' },
    () => {
      // The upload-received controller has a distinct `rejected` branch (clears
      // the session keys, stores an empty postInterventionValidationErrors
      // array, redirects to /error-file with the generic "We couldn't accept
      // your file" message) for files the CDP Uploader itself rejects — a
      // different code path from a `ready` status followed by our backend's own
      // GPKG/content validation. The mock uploader in the stack rejects any
      // filename matching `.*virus.*`; the file's content never reaches the
      // backend.
      test.skip(runMode === 'e2e', UPLOADER_REJECTION_SKIP_REASON)

      test('a file rejected by the CDP Uploader shows the generic error-file message', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          UPLOADER_REJECTION_FILE
        )

        await expect(errorFilePage.fileProblemHeading).toBeVisible()
        await expect(errorFilePage.noErrorsBody).toBeVisible()
        // The rejection keeps the project, so Back goes to its upload page.
        await expect(errorFilePage.backLink).toHaveAttribute(
          'href',
          uploadHref(id)
        )
        await expect(errorFilePage.sectionHeadings).toHaveCount(0)
      })
    }
  )
}

// ─── Upload timeout (impractical without a fast-forward hook) ────────────────

function describeUploadTimeout() {
  test.describe(
    'Upload post-intervention — upload check timeout',
    { tag: '@regression' },
    () => {
      // Elapsed > MAX_WAIT_SECONDS (120s, hardcoded in
      // habitat-upload-received-controller.js) clears the session, sets the
      // "The file check timed out. Please try again." flash on
      // postInterventionUploadError, and redirects to the upload form. A real
      // 2-minute wait isn't viable in this suite. To enable:
      //   1. make MAX_WAIT_SECONDS env-overridable in the frontend (test-only)
      //   2. drive a `pending` status for longer than the shortened window and
      //      assert the flash + redirect, then remove this test.skip
      test.skip('an upload stuck pending for over 120s shows the timeout flash on the upload form', async () => {})
    }
  )
}

// ─── BNG Service template file checks ───────────────────────────────────────

// What only a BNG Service template file can get wrong at this upload: it holds
// both stages, and each post-intervention habitat is linked to the baseline
// habitat it was copied from. Each code's words are the frontend's
// (src/server/common/error-text/error-text.yaml), and each habitat it names is
// the backend's, as the drop-out page shows them.
// A hedgerow only the small site has, so a project still holding it was not
// touched by an upload refused after it.
const SMALL_SITE_ONLY_HEDGEROW = 'HG005a'
// A baseline hedgerow of the small site.
const SMALL_SITE_HEDGEROW = 'HG005'
const ENCROACHED_WATERCOURSE = 'R003'

function describeServiceTemplateChecks() {
  test.describe(
    'Upload post-intervention — BNG Service template file checks',
    { tag: '@regression' },
    () => {
      // POST_INTERVENTION_TABLES_EMPTY. Saving it would replace the stored
      // post-intervention document with an empty one.
      test('a baseline-stage file, with no post-intervention habitats, is refused on the error-file page', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          SMALL_SITE_BASELINE
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [problem('POST_INTERVENTION_TABLES_EMPTY', { items: [] })]
        })
      })

      // The service takes only the BNG Service template. A file in the legacy
      // Natural England template is refused before anything in it is read,
      // and the page says how to convert it.
      test('a file in the legacy template is refused, saying to convert it, and nothing is saved', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        projectSummaryPage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          LEGACY_POST_INTERVENTION_FILE
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [problem('LEGACY_TEMPLATE_NOT_ACCEPTED', { items: [] })]
        })

        await projectSummaryPage.open(id)
        await expect(page).toHaveURL(noBaselineSummaryRedirectHref(id))
      })

      // The same refusal over a project that already holds both documents. A
      // refusal that cleared or replaced them would still end on this page, so
      // only the stored project shows that nothing changed.
      test('a file in the legacy template is refused over a stored project, which keeps both its documents', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        projectSummaryPage,
        hedgerowsBaselinePage,
        page
      }) => {
        // Two real uploads back this test.
        test.setTimeout(UPLOAD_TIMEOUT * 2)

        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )
        await uploadPostInterventionFileFlow.uploadFileAndWaitForSummary(
          id,
          SMALL_SITE
        )
        const before = await readStoredUnits(projectSummaryPage, id)

        await uploadPostInterventionFileFlow.uploadFile(
          id,
          LEGACY_POST_INTERVENTION_FILE
        )
        await page.waitForURL(ERROR_FILE_URL, { timeout: UPLOAD_TIMEOUT })
        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [problem('LEGACY_TEMPLATE_NOT_ACCEPTED', { items: [] })]
        })

        await expectStoredProjectUnchanged(
          { page, projectSummaryPage, hedgerowsBaselinePage },
          id,
          {
            before,
            baselineRef: SMALL_SITE_HEDGEROW,
            piRef: SMALL_SITE_ONLY_HEDGEROW
          }
        )
      })

      // STAGED_BASELINE_DRIFTED. A Retained habitat's parent_geom is its
      // parent's shape moved 5 m, as if the baseline changed after the copy.
      // Uploaded over a stored project, as the lineage checks run before the
      // write that replaces both documents.
      test('a file whose baseline habitat changed shape after it was copied is refused, naming it, and leaves the stored project as it was', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        // Two real uploads back this test.
        test.setTimeout(UPLOAD_TIMEOUT * 2)

        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )
        await uploadPostInterventionFileFlow.uploadFileAndWaitForSummary(
          id,
          SMALL_SITE
        )

        await uploadPostInterventionFileFlow.uploadFile(
          id,
          PARENT_SHAPE_CHANGED
        )
        await page.waitForURL(ERROR_FILE_URL, { timeout: UPLOAD_TIMEOUT })

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [
            problem('STAGED_BASELINE_DRIFTED', { ref: 'H001', items: [] })
          ]
        })

        expect(
          await findPiRef(page, id, 'hedgerow', SMALL_SITE_ONLY_HEDGEROW)
        ).not.toBeNull()
      })

      // STAGED_HABITAT_DEGRADE_NOT_VALID. HG017 is Created again in its own
      // type, in a lower condition, with no years created in advance; the
      // Metric guide asks for 30 plus.
      test('a hedgerow that gets worse without 30+ years created in advance is refused, naming it', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          HEDGEROW_DEGRADE_NO_ADVANCE
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [
            problem('STAGED_HABITAT_DEGRADE_NOT_VALID', {
              ref: 'HG017',
              items: []
            })
          ]
        })
      })

      // WATERCOURSES_OUTSIDE_REDLINE at the post-intervention upload
      // (BMD-1109): R006's new route goes 15 m outside the red line boundary,
      // further than any watercourse type may lie, while its baseline line is
      // inside. It is the only journey test where the post-intervention check
      // alone refuses a watercourse, held to the distance its proposed type
      // allows, so the page names R006 once. The canal test below is refused at
      // both stages instead, and so does not stand in for this one.
      test('a re-meandered watercourse whose new route goes too far outside the redline boundary is refused, naming it', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          REMEANDERED_WATERCOURSE_OUTSIDE
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [
            problem('WATERCOURSES_OUTSIDE_REDLINE', { ref: 'R006', items: [] })
          ]
        })
      })

      // Sole journey witness for the WATERCOURSES_OUTSIDE_REDLINE wording for
      // several watercourses (BMD-1109). Canal R006 ends 10.1 m outside the red
      // line boundary at both stages, so the upload's baseline and
      // post-intervention checks each refuse it, and the page lists it once
      // per stage. The frontend's error-file/controller.test.js words this
      // from a made-up error, and the harness holds no file with two different
      // watercourses over their limit. Deleting this leaves nothing that shows
      // these words from a real file's refusal.
      test('a canal too far outside the redline boundary at both stages is refused, listed once for each', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          CANAL_OUTSIDE_OVER_LIMIT
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [
            problem('WATERCOURSES_OUTSIDE_REDLINE', {
              several: true,
              items: ['R006 (baseline)', 'R006 (post-intervention)']
            })
          ]
        })
      })

      // R003 is Created again in its baseline condition with only its
      // encroachment worse, 10 years in advance: the guide's steps for a
      // watercourse whose encroachment gets worse.
      test('a watercourse whose encroachment alone gets worse, 10 years in advance, is accepted and listed', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        page
      }) => {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )
        await uploadPostInterventionFileFlow.uploadFileAndWaitForSummary(
          id,
          WATERCOURSE_DEGRADED
        )

        const { unitPage, label } = await openPiTabFor(
          page,
          id,
          'watercourse',
          ENCROACHED_WATERCOURSE
        )
        await expect(
          unitPage.refLink(label, ENCROACHED_WATERCOURSE)
        ).toBeVisible()
      })
    }
  )
}

// ─── BNG Service template refusals and imports ─────────────────────────────

// One corpus file to a check, each uploaded at the baseline + post-intervention
// upload. Such an upload checks the file's Baseline tables as well as its
// Post-Intervention ones, so a fault in a habitat both stages hold is reported
// once for each, which the page shows once.
// Created, then Enhanced, on each layer.
const ST_CONFLICTING_TIMING_REFS = [
  ['area', 'H005'],
  ['area', 'H001'],
  ['hedgerow', 'HG009'],
  ['hedgerow', 'HG002'],
  ['watercourse', 'R003'],
  ['watercourse', 'R006']
]
const ST_PRICED_AREA_REF = 'H006'
const ST_INCOMPLETE_AREA_REF = 'H002'
// The small site's hedgerows, which a refused file must leave in place.
const ST_STORED_HEDGEROW_REFS = ['HG001', 'HG005']

// The default site's Lost and Created features. Lost: a baseline row with no
// post-intervention row. Created with no parent: a post-intervention row only.
const ST_LOST_HEDGEROW_REFS = ['HG004', 'HG006', 'HG007', 'HG011']
const ST_CREATED_HEDGEROW_REFS = ['HG008', 'HG009', 'HG014', 'HG015', 'HG016']
const ST_BASELINE_HEDGEROW_COUNT = 13
const ST_LOST_HEDGEROW = {
  ref: 'HG011',
  habitatType: 'Ecologically valuable line of trees',
  condition: 'Moderate (2)',
  km: 0.408
}
const ST_BASELINE_WATERCOURSE_REFS = [
  'R001',
  'R002',
  'R004',
  'R005',
  'R006',
  'R007'
]
const ST_LOST_WATERCOURSE = {
  ref: 'R002',
  habitatType: 'Ditches',
  condition: 'Fairly Good (2.5)',
  km: 0.504
}
const ST_CREATED_WATERCOURSE_REF = 'R003'
const ST_LOST_TREE_REFS = [
  'T002',
  'T003',
  'T007',
  'T009',
  'T016',
  'T018',
  'T022',
  'T023'
]
const ST_BASELINE_TREE_COUNT = 24
const ST_CREATED_TREE_REF = 'T005'
// A Small tree's size is the band's fixed area.
const ST_LOST_TREE = {
  ref: 'T018',
  size: '0.0041ha',
  condition: 'Good (3)'
}

function describeServiceTemplateImports() {
  test.describe(
    'Upload post-intervention — BNG Service template refusals',
    { tag: '@regression' },
    () => {
      // The file's only problem is in its Red Line Boundary table, so the
      // page shows that one problem, linking back to this upload.
      for (const { name, file, expected } of [
        {
          name: 'a Red Line Boundary table with no geometry column',
          file: REDLINE_NO_GEOMETRY_COLUMN,
          expected: problem('GPKG_RLB_NO_GEOMETRY_COLUMN', { items: [] })
        },
        {
          name: 'a Red Line Boundary table with two geometry columns',
          file: REDLINE_MULTIPLE_GEOMETRY_COLUMNS,
          expected: problem('GPKG_BASELINE_MULTIPLE_GEOMETRY_COLUMNS', {
            ref: 'Red Line Boundary',
            items: []
          })
        }
      ]) {
        test(`${name} is refused, the page showing that one problem`, async ({
          createProjectFlow,
          projectDashboardPage,
          uploadPostInterventionFileFlow,
          errorFilePage,
          page
        }) => {
          const id = await uploadToErrorFile(
            {
              createProjectFlow,
              projectDashboardPage,
              uploadPostInterventionFileFlow,
              page
            },
            file
          )

          await errorFilePage.expectDropout({
            backHref: uploadHref(id),
            intro: 'one',
            problems: [expected]
          })
        })
      }

      // Its geometry type and its geometry column's type are two problems.
      test('a Red Line Boundary table with the wrong geometry type is refused, showing both problems', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          REDLINE_WRONG_GEOMETRY_TYPE
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'several',
          problems: [
            problem('GPKG_BASELINE_GEOMETRY_TYPE_NAME', {
              ref: 'Red Line Boundary',
              items: []
            }),
            problem('GPKG_BASELINE_COLUMN_SQLITE_TYPE', {
              items: ['Red Line Boundary']
            })
          ]
        })
      })

      // The blank Habitat Ref is on a post-intervention row only, so this
      // proves the Post-Intervention tables' refs are checked.
      test('a post-intervention habitat with no reference is refused, listing it by its fid', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          POST_INTERVENTION_HABITAT_REF_BLANK
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [problem('HABITAT_REF_MISSING', { items: ['fid 44'] })]
        })
      })

      // H005 is Created as Lowland meadows (Very High) in its
      // post-intervention row only, so only a check of the Post-Intervention
      // tables' proposed habitats finds it.
      test('a file whose proposed habitat alone is High/Very High distinctiveness shows the service eligibility problem, naming it', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          DISTINCTIVENESS_POST_INTERVENTION_ONLY
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: null,
          problems: [
            problem('HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE', {
              items: ['H005']
            })
          ]
        })
        await errorFilePage.expectMetricToolLink()
      })

      // BMD-1099: H002 is marked irreplaceable in its post-intervention row
      // only, so the backend's IRREPLACEABLE_HABITAT error carries
      // stage 'post-intervention' alone.
      //
      // Sole witness for that error rendering as the service eligibility problem.
      // The backend rule is covered (import-upload-file.test.js › "refuses a
      // woodland at post-intervention…"), but the frontend's
      // error-file/controller.test.js only feeds the code at both stages, from
      // a mocked backend. Do not delete without adding a post-intervention-only
      // IRREPLACEABLE_HABITAT case there first.
      test('an area habitat irreplaceable at post-intervention only shows the service eligibility problem, naming it', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          IRREPLACEABLE_AREA_HABITAT_POST_INTERVENTION_ONLY
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: null,
          problems: [problem('IRREPLACEABLE_HABITAT', { items: ['H002'] })]
        })
        await errorFilePage.expectMetricToolLink()
      })

      // Refused after the lineage checks, so the stored project is checked
      // again here.
      test('a file enhancing a Medium area habitat in Good condition is refused and leaves the stored baseline as it was', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        uploadPostInterventionFileFlow,
        projectSummaryPage,
        hedgerowsBaselinePage,
        errorFilePage,
        page
      }) => {
        // Two real uploads back this test.
        test.setTimeout(UPLOAD_TIMEOUT * 2)

        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )
        await uploadBaselineFileFlow.uploadFileAndWaitForSummary(
          id,
          SMALL_SITE_BASELINE
        )
        const baselineUnits = await projectSummaryPage.tileValue(
          AREA_HABITATS,
          TILE_BASELINE
        )

        await uploadPostInterventionFileFlow.uploadFile(id, UNENHANCEABLE_AREA)
        await page.waitForURL(ERROR_FILE_URL, { timeout: UPLOAD_TIMEOUT })

        await assertUnenhanceableDropout(errorFilePage, id, 'H001')

        await projectSummaryPage.open(id)
        expect(
          await projectSummaryPage.tileValue(AREA_HABITATS, TILE_BASELINE)
        ).toBe(baselineUnits)
        await expect(
          projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
        ).toBeVisible()
        await hedgerowsBaselinePage.open(id)
        for (const ref of ST_STORED_HEDGEROW_REFS) {
          await expect(hedgerowsBaselinePage.refLink(ref)).toBeVisible()
        }
      })

      for (const { name, file, habitat } of [
        {
          name: 'a Medium distinctiveness watercourse in Good condition',
          file: UNENHANCEABLE_WATERCOURSE,
          habitat: 'R001'
        },
        {
          name: 'a Very Low distinctiveness hedgerow',
          file: UNENHANCEABLE_VERY_LOW_HEDGEROW,
          habitat: 'HG001'
        }
      ]) {
        test(`a file enhancing ${name} is refused as a service eligibility problem, naming it`, async ({
          createProjectFlow,
          projectDashboardPage,
          uploadPostInterventionFileFlow,
          errorFilePage,
          page
        }) => {
          const id = await uploadToErrorFile(
            {
              createProjectFlow,
              projectDashboardPage,
              uploadPostInterventionFileFlow,
              page
            },
            file
          )

          await assertUnenhanceableDropout(errorFilePage, id, habitat)
        })
      }

      test('a file enhancing a tree in Good condition is refused, naming the tree', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          UNENHANCEABLE_TREE
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [problem('TREE_NOT_ENHANCEABLE', { items: ['T008'] })]
        })
      })

      // The Baseline and Post-Intervention tables each have a habitat with no
      // ref at fid 1, so the page lists both by their fid, each with its
      // stage; the comment is listed by its fid too, in a section of its own.
      test('habitats with no reference among other errors are listed by their fid and stage', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          HABITAT_REF_MISSING_AND_COMMENT_INVALID
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'several',
          problems: [
            problem('HABITAT_REF_MISSING', {
              several: true,
              items: ['fid 1 (baseline)', 'fid 1 (post-intervention)']
            }),
            problem('COMMENT_INVALID_CHARACTERS', { items: ['fid 6'] })
          ]
        })
      })

      test('a comment longer than 999 characters is refused, naming its habitat', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          COMMENT_TOO_LONG
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [problem('TEXT_TOO_LONG', { items: ['H005'] })]
        })
      })

      test('a comment that is not valid UTF-8 is refused, listing it by its fid', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          COMMENT_INVALID_CHARACTERS
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [
            problem('COMMENT_INVALID_CHARACTERS', { items: ['fid 6'] })
          ]
        })
      })

      // H002 has no Baseline Condition, so its baseline row is Incomplete,
      // and a post-intervention upload, after which the baseline cannot be
      // edited, refuses it. Uploaded over a stored baseline, which it leaves.
      test('a file whose baseline has an incomplete area habitat is refused, naming it, and leaves the stored project as it was', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        uploadPostInterventionFileFlow,
        projectSummaryPage,
        errorFilePage,
        page
      }) => {
        // Two real uploads back this test.
        test.setTimeout(UPLOAD_TIMEOUT * 2)

        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )
        await uploadBaselineFileFlow.uploadFileAndWaitForSummary(
          id,
          SMALL_SITE_BASELINE
        )
        const baselineUnits = await projectSummaryPage.tileValue(
          AREA_HABITATS,
          TILE_BASELINE
        )

        await uploadPostInterventionFileFlow.uploadFile(
          id,
          BASELINE_AREA_INCOMPLETE
        )
        await page.waitForURL(ERROR_FILE_URL, { timeout: UPLOAD_TIMEOUT })

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [
            problem('BASELINE_HABITATS_INCOMPLETE', {
              ref: ST_INCOMPLETE_AREA_REF,
              items: []
            })
          ]
        })

        await projectSummaryPage.open(id)
        await expect(projectSummaryPage.heading).toBeVisible()
        expect(
          await projectSummaryPage.tileValue(AREA_HABITATS, TILE_BASELINE)
        ).toBe(baselineUnits)
        await expect(
          projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
        ).toBeVisible()
      })

      // H002, HG001 and R007, one on each layer, listed under the words for
      // several.
      test('a file whose baseline has incomplete habitats on several layers is refused, listing each', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          BASELINE_INCOMPLETE_EVERY_LAYER
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [
            problem('BASELINE_HABITATS_INCOMPLETE', {
              several: true,
              items: ['H002', 'HG001', 'R007']
            })
          ]
        })
      })
    }
  )

  test.describe(
    'Upload post-intervention — BNG Service template imports',
    { tag: '@regression' },
    () => {
      // Advance 2 and delay 3 on a Created and an Enhanced feature of each
      // layer: accepted, both cleared, and left unpriced and Incomplete, which
      // each grid shows as 0.00. Their edit forms show no years either way.
      // H006, Enhanced with neither, is the control: priced.
      test('a file whose Created and Enhanced features set both advance and delay is accepted and those features are left unpriced', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        // An upload, then each feature's grid row and edit form.
        test.setTimeout(UPLOAD_TIMEOUT * 2)
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )
        await uploadPostInterventionFileFlow.uploadFileAndWaitForSummary(
          id,
          ADVANCE_AND_DELAY_EVERY_LAYER
        )

        for (const [type, ref] of ST_CONFLICTING_TIMING_REFS) {
          const feature = `${type} ${ref}`
          await expect(
            await piUnitsCell(page, id, type, ref),
            feature
          ).toHaveText('0.00')
          await expect(
            await piCell(page, id, type, ref, 'Status'),
            feature
          ).toHaveText(STATUS_INCOMPLETE)
          const { unitPage, label } = await openPiTabFor(page, id, type, ref)
          await unitPage.refLink(label, ref).click()
          await expect(details.advanceYearsSelect, feature).toHaveValue('')
          await expect(details.delayYearsSelect, feature).toHaveValue('')
        }
        // The control is priced, not merely shown to two places: zero would
        // also match the format.
        const priced = await piUnitsCell(page, id, 'area', ST_PRICED_AREA_REF)
        await expect(priced).toHaveText(UNITS_2DP)
        expect(Number(await priced.textContent())).toBeGreaterThan(0)
      })

      // The upload saves the file's own Baseline tables as the baseline, Lost
      // features among them, and its Post-Intervention tables as the
      // post-intervention document, Created features among them. Read off the
      // shared default-site project, which no test edits. That a Lost
      // hedgerow or watercourse is on no post-intervention tab is the
      // post-intervention grids' specs'; a Lost tree's is this test's.
      test('Lost features are in the baseline the file brings, and Created ones only in the post-intervention grids', async ({
        browser,
        hedgerowsBaselinePage,
        watercoursesBaselinePage,
        areaBaselinePage,
        areaPostInterventionPage
      }) => {
        // One real upload backs this project when no earlier spec in the
        // worker has built it.
        test.setTimeout(UPLOAD_TIMEOUT)
        const { id } = await getDefaultSiteProject(browser)

        await hedgerowsBaselinePage.open(id)
        const hedgerowRefs = await hedgerowsBaselinePage.columnValues('ref')
        expect(hedgerowRefs).toHaveLength(ST_BASELINE_HEDGEROW_COUNT)
        expect(hedgerowRefs).toEqual(
          expect.arrayContaining(ST_LOST_HEDGEROW_REFS)
        )
        for (const ref of ST_CREATED_HEDGEROW_REFS) {
          expect(hedgerowRefs).not.toContain(ref)
        }
        expectLinearRowMatchesFile(
          await hedgerowsBaselinePage.rowValues(ST_LOST_HEDGEROW.ref),
          ST_LOST_HEDGEROW
        )

        await watercoursesBaselinePage.open(id)
        const watercourseRefs =
          await watercoursesBaselinePage.columnValues('ref')
        expect([...watercourseRefs].sort()).toEqual(
          ST_BASELINE_WATERCOURSE_REFS
        )
        expect(watercourseRefs).toContain(ST_LOST_WATERCOURSE.ref)
        expect(watercourseRefs).not.toContain(ST_CREATED_WATERCOURSE_REF)
        expectLinearRowMatchesFile(
          await watercoursesBaselinePage.rowValues(ST_LOST_WATERCOURSE.ref),
          ST_LOST_WATERCOURSE
        )

        await areaBaselinePage.open(id)
        const treeRefs = (await areaBaselinePage.columnValues('ref')).filter(
          (ref) => TREE_REF.test(ref)
        )
        expect(treeRefs).toHaveLength(ST_BASELINE_TREE_COUNT)
        expect(treeRefs).toEqual(expect.arrayContaining(ST_LOST_TREE_REFS))
        expect(treeRefs).not.toContain(ST_CREATED_TREE_REF)
        const tree = await areaBaselinePage.rowValues(ST_LOST_TREE.ref)
        expect(tree.size).toBe(ST_LOST_TREE.size)
        expect(tree.condition).toBe(ST_LOST_TREE.condition)

        // The Created tree reaches the Created grid, and no Lost tree reaches
        // any grid.
        await areaPostInterventionPage.open(id)
        for (const label of ['Retained', 'Enhanced', 'Created']) {
          await areaPostInterventionPage.tab(label).click()
          const refs = await areaPostInterventionPage.columnValues(label, 'Ref')
          for (const ref of ST_LOST_TREE_REFS) {
            expect(refs, `Lost ${ref} in the ${label} grid`).not.toContain(ref)
          }
          if (label === 'Created') {
            expect(refs).toContain(ST_CREATED_TREE_REF)
          }
        }
      })
    }
  )
}

// ─── Suite ───────────────────────────────────────────────────────────────────

test.describe(
  'upload-post-intervention',
  { tag: '@upload-post-intervention' },
  () => {
    // Serial mode: all flow tests mutate the same shared Redis session
    // (postInterventionPendingUploadId). Running them in parallel causes
    // session contamination.
    test.describe.configure({ mode: 'serial' })
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    describeHappyPath()
    describePostInterventionReplacement()
    describeNoPendingUpload()
    describeFormatError()
    describeCrossUserAccess()
    describeUploaderRejection()
    describeUploadTimeout()
    describeServiceTemplateChecks()
    describeServiceTemplateImports()
  }
)
