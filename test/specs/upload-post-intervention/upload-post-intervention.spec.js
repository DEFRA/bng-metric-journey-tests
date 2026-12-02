import { test, expect } from '@fixtures'
import {
  STORAGE_STATE,
  NO_PROJECTS_STORAGE_STATE,
  skipInE2e,
  baseUrl,
  runMode
} from '@utils/env.js'
import { setupProject } from '@utils/project-helpers.js'
import { CreateProjectFlow } from '@flows/project-management/create-project.flow.js'
import { UploadPostInterventionFileFlow } from '@flows/upload-post-intervention/upload-post-intervention-file.flow.js'
import { ProjectDashboardPage } from '@pages/project-dashboard.page.js'
import { ErrorFilePage } from '@pages/error-file.page.js'
import { findPiRef, openPiTabFor } from '@utils/post-intervention-grid.js'
import { getLinearInterventionTypesProject } from '@utils/summary-projects.js'
import { getRunAllUnitTypesPostInterventionProject } from '@utils/run-projects.js'
import {
  AREA_HABITATS,
  HEDGEROWS,
  STATUS_INCOMPLETE,
  TILE_BASELINE
} from '@utils/unit-type-labels.js'
import {
  LEGACY_ONLY,
  SERVICE_TEMPLATE_ONLY,
  isServiceTemplateRun
} from '@utils/template-run.js'
import {
  ADVANCE_AND_DELAY_EVERY_LAYER,
  BASELINE_AREA_INCOMPLETE,
  BASELINE_INCOMPLETE_EVERY_LAYER,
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
  SMALL_SITE,
  SMALL_SITE_BASELINE,
  UNENHANCEABLE_AREA,
  UNENHANCEABLE_TREE,
  UNENHANCEABLE_VERY_LOW_HEDGEROW,
  UNENHANCEABLE_WATERCOURSE,
  WATERCOURSE_DEGRADED
} from '@utils/service-template-files.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
const PROJECT_LABEL = 'Upload post-intervention flow test'

// CDP Uploader must be running; meta-refresh polling can take up to 120 s in the
// worst case (esp. the real uploader in e2e), so allow the full window.
const UPLOAD_TIMEOUT = 120_000
const UPLOADER_REJECTION_FILE = 'Uploader rejected - virus.gpkg'
const UPLOADER_REJECTION_SKIP_REASON =
  'Relies on the mock uploader rejecting filenames containing "virus" — CDP runs the real scanner'
const COMPLETE_FILE = 'Post-intervention - complete.gpkg'
// BMD-850 AC6 replacement pair: HEDGEROWS_FILE adds a Hedgerows layer
// (HR1-HR3, all Retained) that COMPLETE_FILE does not have.
// HEDGEROW_BASELINE_FILE is the baseline carrying the matching refs.
const HEDGEROWS_FILE = 'Post-intervention - complete with hedgerows.gpkg'
const HEDGEROW_BASELINE_FILE = 'Baseline - complete with hedgerow refs.gpkg'
const REPLACED_HEDGEROW_REF = 'HR3'
const COMPLETE_FILE_AREA_REF = 'H1'
// REMOVED 2026-09-01: STRUCTURAL_ERROR_FILE / the 'structural validation
// errors' describe. The fixture was
// 'Post-intervention (missing data) - fails validation.gpkg', a rename of the
// harness file 'Post-intervention - missing proposed habitat data.gpkg'
// (identical md5) — and the rename introduced the PARENTHESES that were doing
// all the rejecting. The backend gates the filename on SAFE_FILENAME_RE before
// reading a byte of content, and '(' was not in the whitelist. BMD-958
// (backend PR#280) added '()' so names like 'survey (1).gpkg' work; the name
// then passed, the content was validated for the first time, and it turned out
// to be VALID — the upload was accepted and persisted. The test had never once
// exercised content validation.
//
// Its assertions are all covered by the 'content validation errors' cases
// below, whose three single-layout fixtures each produce exactly one unmapped
// error and the same catch-all copy. Its two unique assertions (the PR#175
// negatives) were folded into that runner's single-error branch.
const FORMAT_ERROR_FILE = 'Not a valid geopackage.gpkg'
const FORMAT_ERROR_MESSAGE = 'The selected file must be a GeoPackage (.gpkg)'
const ERROR_SUMMARY_TITLE = 'There is a problem'
const RLB_NO_GEOMETRY_FILE =
  'Post-intervention - no geometry column in RLB layer.gpkg'
const RLB_MULTIPLE_GEOMETRY_FILE =
  'Post-intervention - multiple geometry columns in RLB layer.gpkg'
const RLB_WRONG_GEOMETRY_FILE =
  'Post-intervention - wrong geometry in RLB layer.gpkg'
// BMD-1060 AC3 (harness import-timing permutation). Every Created/Enhanced
// feature on all four layers sets advance 2 AND delay 3; HG003 is an Enhanced
// hedgerow with explicit 0/0 timing, which is valid and still priced.
const CONFLICTING_TIMING_BASELINE_FILE =
  'invalid-timing-conflicting-created-enhanced-baseline.gpkg'
const CONFLICTING_TIMING_PI_FILE =
  'invalid-timing-conflicting-created-enhanced-post-intervention.gpkg'
// Unpriced Created features show 0.00: areas and hedgerows since BMD-1048
// (frontend PR #465), watercourses since BMD-1050 (frontend PR #502). Unpriced
// Enhanced areas and hedgerows show 0.00 since BMD-1046 (frontend PR #532),
// and so do Enhanced watercourses, now that they have an edit page.
const CONFLICTING_TIMING_ZERO_UNITS = [
  ['area', 'H001'],
  ['area', 'H002'],
  ['hedgerow', 'HG001'],
  ['hedgerow', 'HG002'],
  ['watercourse', 'R001'],
  ['watercourse', 'R002']
]
const ZERO_TIMING_HEDGEROW_REF = 'HG003'
const UNITS_2DP = /^\d+\.\d{2}$/
const DISTINCTIVENESS_FILE =
  'Post-intervention - habitat distinctiveness out of scope.gpkg'
const NATURAL_ENGLAND_MISMATCH_COPY =
  'The layer names and column names do not match what is required by Natural England'
const SERVICE_TEMPLATE_MISMATCH_COPY =
  'The layer names and column names do not match the BNG Service template'
// The catch-all for a file whose layers or columns do not match, as the run's
// template words it: what a misrouted refusal would fall through to.
const CATCH_ALL_MISMATCH_COPY = isServiceTemplateRun()
  ? SERVICE_TEMPLATE_MISMATCH_COPY
  : NATURAL_ENGLAND_MISMATCH_COPY
// BMD-1058. One habitat's Parcel Ref is SQL NULL. Copy from the BMD-1110
// dropout spreadsheet (frontend PR #452).
const MISSING_HABITAT_REF_FILE = 'Post-intervention - missing habitat ref.gpkg'
const HABITAT_REF_MISSING_COPY =
  'Your file contains a habitat with no habitat reference'
// BMD-1086 AC7. The distinctiveness file with H2-1's Parcel Ref set to NULL
// (fixture-mutations.py), so HABITAT_REF_MISSING is one of two errors.
const DISTINCTIVENESS_AND_MISSING_REF_FILE =
  'Post-intervention - habitat distinctiveness out of scope and missing habitat ref.gpkg'
// BMD-1100 (harness PR#223). H2-1's comment holds U+FFFD, the replacement
// character a decoder writes for bad bytes, which the backend refuses as
// non-UTF-8. In the second file it is 1,152 characters long.
const COMMENT_INVALID_CHARACTERS_FILE =
  'Post-intervention - comment has invalid char.gpkg'
const COMMENT_INVALID_CHARACTERS_COPY =
  'The file contains a comment that uses non-UTF8 characters. Remove those characters and'
const COMMENT_TOO_LONG_FILE = 'Post-intervention - comment too long.gpkg'
const COMMENT_TOO_LONG_COPY =
  'Habitats, H2-1: Comment has 1,152 characters. The maximum is 999'
const DISTINCTIVENESS_OUT_OF_SCOPE_COPY =
  'One or more habitats have a distinctiveness that is out of scope'
// How the drop-out page lists a habitat that has no ref (`names.feature` in
// the frontend's error-text.yaml).
const UNREFERENCED_HABITAT_ROW = /fid \d+|feature #\d+/
// BMD-1066 (harness PR#161). The valid all-types post-intervention file with
// the Baseline type cleared on five Retained or Enhanced rows: H002 (blank),
// H004 (N/A), HG011 ((no selection)), R003 (Null), T002 (blank).
const MISSING_BASELINE_TYPE_FILE =
  'Post-intervention - blank and placeholder baseline types on every layer.gpkg'
const BASELINE_TYPE_MISSING_COPY =
  'Some retained or enhanced habitats have no baseline habitat type'
const BASELINE_HEDGEROW_REFS = ['HR1', 'HR2']

// BMD-1066's Lost/Created split, read from the PI half of
// `getLinearInterventionTypesProject` (`Post-intervention - created linear
// features.gpkg`). The project uploads `Baseline - created linear features.gpkg`
// first, and that file carries the Created refs below too, so their absence
// is what proves the derived baseline replaced it.
const SPLIT_LOST_HEDGEROW_REFS = ['HG001', 'HG002', 'HG003', 'HG011', 'HG014']
const SPLIT_CREATED_HEDGEROW_REFS = ['HG005', 'HG010', 'HG013', 'HG018']
const SPLIT_BASELINE_HEDGEROW_COUNT = 14
const SPLIT_BASELINE_WATERCOURSE_REFS = ['R001', 'R002']
const SPLIT_LOST_TREE_REFS = [
  'T001',
  'T006',
  'T009',
  'T010',
  'T015',
  'T016',
  'T019',
  'T022'
]
const SPLIT_CREATED_TREE_REF = 'T005'
const SPLIT_BASELINE_TREE_COUNT = 26
const TREE_REF = /^T\d+$/
// One Lost row per type, as its Baseline columns read in the PI file. Sizes
// are geometry-derived, so they are compared to the Length column loosely.
const SPLIT_LOST_HEDGEROW = {
  ref: 'HG002',
  habitatType: 'Native hedgerow with trees',
  condition: 'Good (3)',
  km: 0.145
}
const SPLIT_LOST_WATERCOURSE = {
  ref: 'R002',
  habitatType: 'Canals',
  condition: 'Good (3)',
  km: 0.083
}
// BNG-587: a Small tree's size is the band's fixed area.
const SPLIT_LOST_TREE = {
  ref: 'T001',
  size: '0.0041ha',
  condition: 'Fairly Good (2.5)'
}
const KM_PRECISION = 2
const METRIC_TOOL_URL =
  'https://www.gov.uk/government/publications/statutory-biodiversity-metric-tools-and-guides'
const ERROR_FILE_URL = '/error-file'

// The describes tagged LEGACY_ONLY upload legacy-template files to show the
// legacy template's own rules and file checks: Lost rows, its timing columns,
// its error text. Their BNG Service template counterparts upload the
// template's own files from the harness corpus: describeServiceTemplateImports
// holds the files the service refuses and those it accepts, and
// describeServiceTemplateChecks what only the template's files can get wrong.

// The files the happy path uploads, in the run's template: a baseline, then a
// post-intervention file over it, and an area habitat the second lists.
const HAPPY_PATH = isServiceTemplateRun()
  ? {
      baseline: SMALL_SITE_BASELINE,
      postIntervention: SMALL_SITE,
      area: 'H002'
    }
  : {
      baseline: HEDGEROW_BASELINE_FILE,
      postIntervention: COMPLETE_FILE,
      area: COMPLETE_FILE_AREA_REF
    }

// The replacement's two files, in the run's template: the first has a
// Retained hedgerow the second lacks, in both its stages; the second has an
// area habitat to show it was stored.
const REPLACEMENT = isServiceTemplateRun()
  ? {
      first: DEFAULT_SITE,
      firstOnlyHedgerow: 'HG010',
      second: SMALL_SITE,
      secondArea: 'H002'
    }
  : {
      first: HEDGEROWS_FILE,
      firstOnlyHedgerow: REPLACED_HEDGEROW_REF,
      second: COMPLETE_FILE,
      secondArea: COMPLETE_FILE_AREA_REF
    }

// A valid file in the run's template, for a test about who may upload it.
const VALID_FILE = isServiceTemplateRun() ? SMALL_SITE : COMPLETE_FILE
// BMD-1182 (harness PR#200). Each file trips one rule, through one offender.
// The area and hedgerow files also hold a valid Enhanced row (H002, HG003), so
// a table that listed every enhancement would fail on its row count.
const UNENHANCEABLE_AREA_FILE =
  'invalid-area-medium-good-enhanced-post-intervention.gpkg'
const UNENHANCEABLE_TREE_FILE =
  'invalid-tree-good-enhanced-post-intervention.gpkg'
const UNENHANCEABLE_WATERCOURSE_FILE =
  'invalid-watercourse-medium-good-enhanced-post-intervention.gpkg'
const UNENHANCEABLE_VERY_LOW_HEDGEROW_FILE =
  'invalid-hedgerow-very-low-enhanced-post-intervention.gpkg'
// 5.67 area units, against 641.73 for the refused file's matching baseline
// file, so a refused file that replaced the baseline should change the tile.
const UNENHANCEABLE_EXISTING_BASELINE_FILE =
  'Baseline - complete with area refs.gpkg'
// BMD-1195 (fixture-mutations.py). The all-met trading PI file with H002's
// Baseline Condition blank, so its derived baseline has one Incomplete area
// habitat. The second file blanks H002, HG001 and R001, one per layer.
const INCOMPLETE_BASELINE_AREA_FILE =
  'Post-intervention - incomplete baseline area habitat.gpkg'
const INCOMPLETE_BASELINE_AREA_REF = 'H002'
const INCOMPLETE_BASELINE_EVERY_LAYER_FILE =
  'Baseline - incomplete habitat on every layer.gpkg'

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
      test('uploading a valid .gpkg file reaches the project summary and lists its habitats', async ({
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

        // BMD-1056 AC6: the upload replaced the uploaded baseline with one
        // derived from COMPLETE_FILE, which has no Hedgerows layer. The
        // baseline file's HR1/HR2 are gone rather than kept alongside it. A
        // BNG Service template file brings its own baseline, hedgerows and all.
        if (!isServiceTemplateRun()) {
          await expect(projectSummaryPage.unitSection(HEDGEROWS)).toHaveCount(0)
        }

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
      })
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

        // The second file does not have that hedgerow in either stage (the
        // legacy one has no Hedgerows layer at all).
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

// ─── Lost/Created split for hedgerows, watercourses and trees (BMD-1066) ─────

function expectLinearRowMatchesFile(row, expected) {
  expect(row.habitatType).toBe(expected.habitatType)
  expect(row.condition).toBe(expected.condition)
  expect(Number.parseFloat(row.size)).toBeCloseTo(expected.km, KM_PRECISION)
}

// Sole browser witness that a post-intervention upload keeps Lost hedgerows,
// watercourses and trees in the baseline it derives (AC1-AC3), and the only
// journey test that pins a Created tree in a post-intervention grid (AC6).
// The derivation is `derivedBaselineLayers` -> `isBaselineRow(..., { strict:
// true })` in the backend's save-upload-for-project.js / baseline-rows.js.
// `baseline-rows.test.js` covers the rule on hand-built features, and
// integration `post-intervention-persistence.test.js` ("AC5 creates the
// baseline from Lost, Retained and Enhanced rows...") on a real file, but it
// checks refs and counts only: no row's values, and no tree by ref. Deleting
// this test leaves nothing that shows the derived rows reach the baseline
// pages. It becomes redundant once that integration test asserts a Lost row's
// fields per type and the post-intervention tree refs. The Retained/Enhanced/
// Created hedgerow and watercourse grids (AC4, AC5) are covered in their own
// post-intervention specs.
function describeLinearAndTreeSplit() {
  test.describe(
    'Upload post-intervention — Lost/Created split for hedgerows, watercourses and trees',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      test('Lost features stay in the derived baseline, Created ones reach only the post-intervention grids', async ({
        browser,
        hedgerowsBaselinePage,
        watercoursesBaselinePage,
        areaBaselinePage,
        areaPostInterventionPage
      }) => {
        // Two real uploads back this project when no earlier spec in the
        // worker has built it.
        test.setTimeout(UPLOAD_TIMEOUT * 2)
        const { id } = await getLinearInterventionTypesProject(browser)

        // AC1: hedgerows.
        await hedgerowsBaselinePage.open(id)
        const hedgerowRefs = await hedgerowsBaselinePage.columnValues('ref')
        expect(hedgerowRefs).toHaveLength(SPLIT_BASELINE_HEDGEROW_COUNT)
        expect(hedgerowRefs).toEqual(
          expect.arrayContaining(SPLIT_LOST_HEDGEROW_REFS)
        )
        for (const ref of SPLIT_CREATED_HEDGEROW_REFS) {
          expect(hedgerowRefs).not.toContain(ref)
        }
        const hedgerow = await hedgerowsBaselinePage.rowValues(
          SPLIT_LOST_HEDGEROW.ref
        )
        expectLinearRowMatchesFile(hedgerow, SPLIT_LOST_HEDGEROW)

        // AC2: watercourses. R003 is Created.
        await watercoursesBaselinePage.open(id)
        expect(await watercoursesBaselinePage.columnValues('ref')).toEqual(
          SPLIT_BASELINE_WATERCOURSE_REFS
        )
        const watercourse = await watercoursesBaselinePage.rowValues(
          SPLIT_LOST_WATERCOURSE.ref
        )
        expectLinearRowMatchesFile(watercourse, SPLIT_LOST_WATERCOURSE)

        // AC3: trees share the area baseline table with the habitat parcels.
        await areaBaselinePage.open(id)
        const treeRefs = (await areaBaselinePage.columnValues('ref')).filter(
          (ref) => TREE_REF.test(ref)
        )
        expect(treeRefs).toHaveLength(SPLIT_BASELINE_TREE_COUNT)
        expect(treeRefs).toEqual(expect.arrayContaining(SPLIT_LOST_TREE_REFS))
        expect(treeRefs).not.toContain(SPLIT_CREATED_TREE_REF)
        const tree = await areaBaselinePage.rowValues(SPLIT_LOST_TREE.ref)
        expect(tree.size).toBe(SPLIT_LOST_TREE.size)
        expect(tree.condition).toBe(SPLIT_LOST_TREE.condition)

        // AC6: the Created tree reaches the Created grid, and no Lost tree
        // reaches any grid.
        await areaPostInterventionPage.open(id)
        for (const label of ['Retained', 'Enhanced', 'Created']) {
          await areaPostInterventionPage.tab(label).click()
          const refs = await areaPostInterventionPage.columnValues(label, 'Ref')
          for (const ref of SPLIT_LOST_TREE_REFS) {
            expect(refs, `Lost ${ref} in the ${label} grid`).not.toContain(ref)
          }
          if (label === 'Created') {
            expect(refs).toContain(SPLIT_CREATED_TREE_REF)
          }
        }
      })
    }
  )
}

// ─── Failed replacement preserves the stored project ─────────────────────────

// BMD-1056 AC10: a post-intervention file with dropout errors leaves "the
// project data ... as it was before the failed upload". Every other
// post-intervention rejection in this file starts from an empty project, so
// none of them could tell a no-op from a wipe.
//
// Sole witness that a post-intervention upload rejected at this step writes
// neither document, and the only journey test that reaches
// BASELINE_TYPE_MISSING. The unenhanceable baseline area test covers the same
// outcome for a refusal later in the import. A PI upload replaces the baseline and the post-intervention document together
// (setProjectBaselineAndPostIntervention), so a validation step moved after
// that write would silently destroy the stored baseline. That is a different
// path from the baseline equivalent in upload-baseline.spec.js. The backend
// unit test (save-upload-for-project.test.js, "rejects a Retained or Enhanced
// row that has no baseline type") mocks persistence and hand-builds its rows;
// single-error-copy.test.js is handed a fabricated error. Do not delete
// without an integration test that uploads this fixture into a populated
// project and asserts both stored documents are untouched.
function describeFailedReplacement() {
  test.describe(
    'Upload post-intervention — failed replacement',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      test('a file with a missing baseline habitat type is rejected and leaves the existing baseline intact', async ({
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
          HEDGEROW_BASELINE_FILE
        )
        const baselineUnits = await projectSummaryPage.tileValue(
          AREA_HABITATS,
          TILE_BASELINE
        )

        await uploadPostInterventionFileFlow.uploadFile(
          id,
          MISSING_BASELINE_TYPE_FILE
        )
        await page.waitForURL(ERROR_FILE_URL, { timeout: UPLOAD_TIMEOUT })

        await expect(errorFilePage.geopackageErrorHeading).toBeVisible()
        await expect(page.getByText(BASELINE_TYPE_MISSING_COPY)).toBeVisible()
        await expect(errorFilePage.uploadNewFileLink).toHaveAttribute(
          'href',
          `/projects/${id}/upload-post-intervention-file`
        )

        // Nothing was written: the uploaded baseline is still stored, and no
        // post-intervention document exists, so the summary still offers that
        // upload.
        await projectSummaryPage.open(id)
        expect(
          await projectSummaryPage.tileValue(AREA_HABITATS, TILE_BASELINE)
        ).toBe(baselineUnits)
        await expect(
          projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
        ).toBeVisible()
        await hedgerowsBaselinePage.open(id)
        for (const ref of BASELINE_HEDGEROW_REFS) {
          await expect(hedgerowsBaselinePage.refLink(ref)).toBeVisible()
        }
      })
    }
  )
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

// ─── Structural validation errors ────────────────────────────────────────────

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

// ─── Content validation errors (structure + data quality) ────────────────────

function describeContentValidationErrors() {
  // Each fixture exercises a distinct post-intervention validation failure
  // that surfaces on the shared error-file dropout page. Expected copy is
  // confirmed by uploading and inspecting the rendered page: fixtures that
  // surface exactly one backend error render the BMD-405 single-error layout
  // (`layout: 'single'` — no error summary), or its plain text form with the
  // upload button kept (`layout: 'text'`, frontend PR #452); fixtures with
  // several errors keep the grouped multi-error layout (`layout: 'multi'`).
  //
  // DO NOT DELETE any of these as "covered by the backend". Checked in full
  // during the integration-overlap workshop (workshop/integration-overlap-ledger.md,
  // chunk 3): every one is the *only* test in any suite — journey, frontend
  // unit, backend unit, backend integration — that proves its error code is
  // ever emitted for a real GeoPackage. Per-case notes below.
  const cases = [
    {
      // Sole witness for GPKG_RLB_NO_GEOMETRY_COLUMN. Raised in the parse layer
      // (backend src/validation/geopackage/geopackage-internals-validate-features.js).
      // No backend unit test and no integration fixture reference the code; the
      // PostGIS suite works on synthetic geometry and never reads a .gpkg.
      name: 'a Red Line Boundary layer with no geometry column',
      file: RLB_NO_GEOMETRY_FILE,
      layout: 'single',
      expected: NATURAL_ENGLAND_MISMATCH_COPY
    },
    {
      // Sole witness for the multiple-geometry-column branch of the same parse
      // layer check — same coverage position as above.
      name: 'a Red Line Boundary layer with multiple geometry columns',
      file: RLB_MULTIPLE_GEOMETRY_FILE,
      layout: 'single',
      expected: NATURAL_ENGLAND_MISMATCH_COPY
    },
    {
      // Sole witness for the wrong-geometry-type branch.
      //
      // Was `layout: 'multi'` expecting "Zero red line boundaries in
      // GeoPackage (expecting one)" alongside the type mismatch. BMD-910
      // (backend PR#268, 2026-08-20) rewrote the parse layer into a
      // single-pass reader whose geometry counting depends on the layer
      // opening successfully — so once gpkg_geometry_columns registers the
      // wrong type, the polygon-count gate never runs and only the root-cause
      // mismatch is reported. The file is still rejected; what changed is that
      // the derived "zero boundaries" consequence no longer piles on, which
      // drops the page from the multi-error layout to the single-error one.
      name: 'a Red Line Boundary layer with the wrong geometry type',
      file: RLB_WRONG_GEOMETRY_FILE,
      layout: 'single',
      expected: NATURAL_ENGLAND_MISMATCH_COPY
    },
    {
      // BMD-1058 AC2. The post-intervention case of HABITAT_REF_MISSING: the
      // check is the same as for a baseline, so this proves the code reaches
      // the post-intervention page and its upload button. The invalid-characters
      // code runs through the same check and page, so it is not repeated.
      name: 'a habitat with no reference',
      file: MISSING_HABITAT_REF_FILE,
      layout: 'text',
      expected: HABITAT_REF_MISSING_COPY
    },
    {
      // BMD-1100 AC5/AC7. Sole witness that a real upload's
      // COMMENT_INVALID_CHARACTERS reaches the error page with its copy.
      // Backend comment-import.test.js:143 proves the code is emitted and
      // nothing saved, but never renders; frontend single-error-copy.test.js
      // and controller.test.js hand the page a made-up error. Do not delete
      // without a frontend test fed by a real backend response.
      name: 'a comment that is not valid UTF-8',
      file: COMMENT_INVALID_CHARACTERS_FILE,
      layout: 'single',
      expected: COMMENT_INVALID_CHARACTERS_COPY
    },
    {
      // BMD-1100 AC6/AC7. Sole journey witness for TEXT_TOO_LONG on any
      // column (BMD-1175): its list item, filled from the error's details with
      // an en-GB thousands separator. Backend comment-import.test.js:122 proves
      // a too-long comment emits the code; frontend controller.test.js words a
      // made-up one. Deleting this leaves no check that the backend's details
      // and the frontend's wording still agree.
      name: 'a comment longer than 999 characters',
      file: COMMENT_TOO_LONG_FILE,
      layout: 'multi',
      expected: COMMENT_TOO_LONG_COPY
    }
  ]

  test.describe(
    'Upload post-intervention — content validation errors',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      for (const { name, file, layout, expected } of cases) {
        test(`uploading ${name} is rejected on the error-file page`, async ({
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

          if (layout === 'single') {
            await expect(errorFilePage.geopackageErrorHeading).toBeVisible()
            await expect(errorFilePage.errorSummary).not.toBeVisible()
            // The inline upload link must target the POST-INTERVENTION route,
            // not the baseline one — this is the validationUploadType routing.
            await expect(errorFilePage.uploadNewFileLink).toHaveAttribute(
              'href',
              `/projects/${id}/upload-post-intervention-file`
            )
            // QA fix (frontend PR#175): the single-error layout no longer
            // shows the "Upload a different file" button or the "Back to
            // project" link. Folded in here on 2026-09-01 from the deleted
            // 'structural validation errors' describe — see the note by
            // STRUCTURAL_ERROR_FILE's removal below.
            await expect(
              errorFilePage.uploadDifferentFileLink
            ).not.toBeVisible()
            await expect(errorFilePage.backToProjectLink).not.toBeVisible()
          } else if (layout === 'text') {
            await expect(errorFilePage.projectProblemHeading).toBeVisible()
            await expect(errorFilePage.habitatParcelsHeading).toBeVisible()
            await expect(errorFilePage.errorSummary).not.toBeVisible()
            await expect(errorFilePage.uploadNewFileLink).not.toBeVisible()
            await expect(errorFilePage.uploadDifferentFileLink).toHaveAttribute(
              'href',
              `/projects/${id}/upload-post-intervention-file`
            )
            await expect(errorFilePage.backToProjectLink).toBeVisible()
          } else {
            await expect(
              errorFilePage.postInterventionRejectedHeading
            ).toBeVisible()
            await expect(errorFilePage.errorSummary).toBeVisible()
          }
          await expect(page.getByText(expected).first()).toBeVisible()
        })
      }

      // BMD-1086 AC7: a missing ref among several errors is a heading with no
      // habitats listed under it. Sole witness for HABITAT_REF_MISSING in the
      // multi-error list: frontend controller.test.js hands the controller a
      // fabricated error, and the single-error cases above never reach the
      // list. The copy is the same with the service-template flag on or off,
      // so this legacy file stands in for both. Do not delete without another
      // real upload that reports HABITAT_REF_MISSING beside a second error.
      test('a habitat with no reference among other errors is a heading with no habitats listed', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          DISTINCTIVENESS_AND_MISSING_REF_FILE
        )

        const main = page.getByRole('main')
        await expect(
          errorFilePage.postInterventionRejectedHeading
        ).toBeVisible()
        await expect(errorFilePage.errorSummary).toBeVisible()
        await expect(
          errorFilePage.singleErrorHeading(HABITAT_REF_MISSING_COPY)
        ).toBeVisible()
        // The other error still lists its habitat, so the list is rendering;
        // only the missing ref has nothing to list it by.
        await expect(
          errorFilePage.singleErrorHeading(DISTINCTIVENESS_OUT_OF_SCOPE_COPY)
        ).toBeVisible()
        await expect(main).toContainText('H1 — Grassland - Lowland meadows')
        await expect(main).not.toContainText(UNREFERENCED_HABITAT_ROW)
      })
    }
  )
}

// ─── Conflicting advance and delay timing ────────────────────────────────────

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

function describeConflictingTiming() {
  test.describe(
    'Upload post-intervention — conflicting advance and delay timing',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      // BMD-1060 AC3 + BMD-1070, backend PR #498. A Created/Enhanced feature
      // that sets both advance and delay above 0 is no longer rejected (the
      // BMD-883 ADVANCE_AND_DELAY_BOTH_SET check is gone): the upload is
      // accepted and both values are saved as null. Without timing the
      // feature cannot be priced, so it is saved with null units and status
      // Incomplete. Its Units cell shows 0.00 on a Created area, hedgerow or
      // watercourse (BMD-1048 PO ruling, frontend PRs #465 and #502) and on an
      // Enhanced area or hedgerow (BMD-1046, frontend PR #532), and on an
      // Enhanced watercourse, now that it has an edit page, display only.
      //
      // Sole journey witness that a real GeoPackage with conflicting timing is
      // accepted and left unpriced on every linear and area layer. The rule is
      // covered by backend integration-tests/import-combinations.test.js
      // (it.each over timing combinations, asserting null + Incomplete), but
      // nothing else renders the result. HG003 (explicit 0/0) is the control:
      // it proves a zero is not mistaken for a conflict and cleared.
      test('a file whose Created and Enhanced features set both advance and delay is accepted and those features are left unpriced', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        uploadPostInterventionFileFlow,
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
          CONFLICTING_TIMING_BASELINE_FILE
        )
        await uploadPostInterventionFileFlow.uploadFileAndWaitForSummary(
          id,
          CONFLICTING_TIMING_PI_FILE
        )

        for (const [type, ref] of CONFLICTING_TIMING_ZERO_UNITS) {
          await expect(
            await piUnitsCell(page, id, type, ref),
            `${type} ${ref}`
          ).toHaveText('0.00')
        }
        await expect(
          await piUnitsCell(page, id, 'hedgerow', ZERO_TIMING_HEDGEROW_REF)
        ).toHaveText(UNITS_2DP)
      })
    }
  )
}

// ─── High distinctiveness validation error ───────────────────────────────────

function describeDistinctivenessError() {
  test.describe(
    'Upload post-intervention — high distinctiveness habitat',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      // The distinctiveness scope gate reads the *Proposed* habitat columns for
      // a post-intervention file (checkHabitatDistinctiveness is passed the
      // postIntervention variant) — wire it to the Baseline columns by mistake
      // and every baseline test still passes, so this needs its own coverage.
      // The fixture is built by test/example-files/fixture-mutations.py:
      // one parcel's proposed pair is retargeted at "Grassland - Lowland
      // meadows" (V.High), leaving exactly one visible error.
      //
      // DO NOT DELETE as "the baseline test already covers distinctiveness".
      // That was proposed during the integration-overlap workshop and withdrawn
      // once the chain was traced (see workshop/integration-overlap-ledger.md,
      // chunk 3) — checkHabitatDistinctiveness is shared but *parameterised*,
      // and the backend has no test at all that the post-intervention route
      // passes variant: 'postIntervention'. Set that call site to 'baseline'
      // and every backend and frontend test still passes; only this upload
      // fails. A shared module is not shared coverage.
      test('uploading a file whose proposed habitat is High/Very High distinctiveness shows the distinctiveness single-error page', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          DISTINCTIVENESS_FILE
        )

        // BMD-405 AC6a: exactly one HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE error
        // renders the distinctiveness variant with a metric-tool link.
        await expect(errorFilePage.distinctivenessHeading).toBeVisible()
        await expect(errorFilePage.errorSummary).not.toBeVisible()
        await expect(errorFilePage.metricToolLink).toHaveAttribute(
          'href',
          METRIC_TOOL_URL
        )
        // BMD-405 AC6b: the statutory metric link opens in a new window
        await expect(errorFilePage.metricToolLink).toHaveAttribute(
          'target',
          '_blank'
        )
        // QA fix (frontend PR#175): the single-error layout no longer shows
        // the "Upload a different file" button or "Back to project" link.
        await expect(errorFilePage.uploadDifferentFileLink).not.toBeVisible()
        await expect(errorFilePage.backToProjectLink).not.toBeVisible()
      })
    }
  )
}

// ─── Unenhanceable baseline ──────────────────────────────────────────────────

async function assertUnenhanceableDropout(errorFilePage) {
  await expect(errorFilePage.projectProblemHeading).toBeVisible()
  await expect(errorFilePage.serviceEligibilityHeading).toBeVisible()
  await expect(errorFilePage.unenhanceableHelpText).toBeVisible()
  await expect(errorFilePage.metricToolLink).toHaveAttribute(
    'href',
    METRIC_TOOL_URL
  )
  // Unlike the other metric-tool pages, this link opens in the same tab and
  // says nothing about a new one.
  await expect(errorFilePage.metricToolLink).toHaveText(
    'metric tool (spreadsheet)'
  )
  await expect(errorFilePage.metricToolLink).not.toHaveAttribute(
    'target',
    '_blank'
  )
}

// Sole witness for BASELINE_NOT_ENHANCEABLE, and for TREE_NOT_ENHANCEABLE (a
// tree in Good condition, refused with its own code since BMD-1172), from a
// real GeoPackage. The backend's refuse-unenhanceable-baselines tests
// hand-build their documents and no integration test mentions the codes. Break
// a layer's extraction and they keep passing, but that layer's file stops being
// refused and this page never shows. BASELINE_NOT_ENHANCEABLE's page names no
// habitat (frontend PR #447), so its tests prove the file is refused, not which
// habitat caused it; the tree test also asserts the tree its list names. Do not
// delete without an integration test that uploads these fixtures.
//
// One test per extraction path, not per rule: AC2 and AC5 share the hedgerow
// path and this page with the Very Low test, and the backend's tests run their
// rules with real bng-library data. The Very Low rule is the only permanent one.
// When the MVS rules are removed, the area, tree and watercourse tests go with
// them and this one keeps the page covered.
function describeUnenhanceableBaseline() {
  const cases = [
    {
      name: 'a Medium distinctiveness watercourse in Good condition',
      file: UNENHANCEABLE_WATERCOURSE_FILE
    },
    {
      name: 'a Very Low distinctiveness hedgerow',
      file: UNENHANCEABLE_VERY_LOW_HEDGEROW_FILE
    }
  ]

  test.describe(
    'Upload post-intervention — unenhanceable baseline',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      // Refused at a later step than BASELINE_TYPE_MISSING, so the failed
      // replacement test above would not notice this check moving after the
      // write that replaces both documents. The backend's "saves neither
      // document" unit test mocks persistence.
      test('a file enhancing a Medium area habitat in Good condition is refused and leaves the existing baseline intact', async ({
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
          UNENHANCEABLE_EXISTING_BASELINE_FILE
        )
        const baselineUnits = await projectSummaryPage.tileValue(
          AREA_HABITATS,
          TILE_BASELINE
        )

        await uploadPostInterventionFileFlow.uploadFile(
          id,
          UNENHANCEABLE_AREA_FILE
        )
        await page.waitForURL(ERROR_FILE_URL, { timeout: UPLOAD_TIMEOUT })

        await assertUnenhanceableDropout(errorFilePage)

        await projectSummaryPage.open(id)
        expect(
          await projectSummaryPage.tileValue(AREA_HABITATS, TILE_BASELINE)
        ).toBe(baselineUnits)
        await expect(
          projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
        ).toBeVisible()
      })

      for (const { name, file } of cases) {
        test(`a file enhancing ${name} is refused`, async ({
          createProjectFlow,
          projectDashboardPage,
          uploadPostInterventionFileFlow,
          errorFilePage,
          page
        }) => {
          await uploadToErrorFile(
            {
              createProjectFlow,
              projectDashboardPage,
              uploadPostInterventionFileFlow,
              page
            },
            file
          )

          await assertUnenhanceableDropout(errorFilePage)
        })
      }

      // A tree in Good condition has its own code and copy: the problems
      // list names it and says to record it as Retained, or lost and Created
      // lower, rather than sending the user to the metric tool.
      test('a file enhancing an individual tree in Good condition is refused, naming the tree', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          UNENHANCEABLE_TREE_FILE
        )

        await expect(
          errorFilePage.postInterventionRejectedHeading
        ).toBeVisible()
        await expect(errorFilePage.treeNotEnhanceableHeading).toBeVisible()
        await expect(
          page.getByText('Habitat Ref T001 — Individual trees - Rural tree', {
            exact: true
          })
        ).toBeVisible()
        await expect(errorFilePage.serviceEligibilityHeading).not.toBeVisible()
      })
    }
  )
}

// ─── Incomplete baseline ─────────────────────────────────────────────────────

// Sole witness for BASELINE_HABITATS_INCOMPLETE reaching the error page from a
// real upload (BMD-1195). Backend import-upload-file.test.js:254 refuses real
// files on every layer and import-combinations.test.js:62 proves the saved
// project is unchanged, but neither renders. Frontend error-file
// controller.test.js:527-597 words made-up errors. Deleting these leaves no
// check that the backend's `layer` and `feature_ref` still fill the
// frontend's wording. Hedgerow and watercourse refusals share this check and
// page, so they are not repeated (see the flow doc).
function describeIncompleteBaseline() {
  test.describe(
    'Upload post-intervention — incomplete baseline',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      test('a file whose baseline has an incomplete area habitat is refused, naming it, and leaves the existing project intact', async ({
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
        // 5.67 area units, unlike the refused file's derived baseline, so a
        // refused file that replaced the baseline would change the tile.
        await uploadBaselineFileFlow.uploadFileAndWaitForSummary(
          id,
          UNENHANCEABLE_EXISTING_BASELINE_FILE
        )
        const baselineUnits = await projectSummaryPage.tileValue(
          AREA_HABITATS,
          TILE_BASELINE
        )

        await uploadPostInterventionFileFlow.uploadFile(
          id,
          INCOMPLETE_BASELINE_AREA_FILE
        )
        await page.waitForURL(ERROR_FILE_URL, { timeout: UPLOAD_TIMEOUT })

        await expect(errorFilePage.genericHeading).toBeVisible()
        await expect(errorFilePage.layerHeadings).toHaveText([
          'Habitat parcels'
        ])
        await expect(
          errorFilePage.incompleteBaselineHabitatText(
            INCOMPLETE_BASELINE_AREA_REF
          )
        ).toBeVisible()
        await expect(errorFilePage.errorSummary).not.toBeVisible()

        await errorFilePage.backToProjectLink.click()
        await expect(projectSummaryPage.heading).toBeVisible()
        expect(
          await projectSummaryPage.tileValue(AREA_HABITATS, TILE_BASELINE)
        ).toBe(baselineUnits)
        await expect(
          projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
        ).toBeVisible()
      })

      test('a file whose baseline has incomplete habitats on several layers is refused without naming one', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          INCOMPLETE_BASELINE_EVERY_LAYER_FILE
        )

        await expect(errorFilePage.genericHeading).toBeVisible()
        await expect(errorFilePage.incompleteBaselineHabitatsText).toBeVisible()
        await expect(errorFilePage.layerHeadings).toHaveCount(0)
      })
    }
  )
}

// ─── Cross-user access ───────────────────────────────────────────────────────

// The GET on the upload form does not check project ownership — it renders for
// any authenticated completer, because the projectId is only a path segment
// used to build the upload session. Ownership is enforced at validation time:
// the backend scopes the project to the caller's org context, so the save can't
// find it and the frontend surfaces a misleading error page. Since frontend
// PR#483 (BMD-1204, 2026-11-10) that page is the service problem ("Sorry, there
// is a problem with the service"), as on the baseline upload; before, it was
// the Natural England catch-all. Verified directly against the running stack
// (not inferred) before writing these assertions.
function describeCrossUserAccess() {
  test.describe(
    'Upload post-intervention — cross-user access',
    { tag: '@regression' },
    () => {
      test.skip(
        skipInE2e(NO_PROJECTS_STORAGE_STATE),
        'Requires a second stub-auth profile — not available in e2e mode'
      )

      test('uploading a valid file against another user’s project id reaches the misleading service-problem page, and nothing is persisted', async ({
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

          await expect(otherErrorFilePage.serviceProblemHeading).toBeVisible()
          await expect(
            otherPage.getByText(CATCH_ALL_MISMATCH_COPY)
          ).toHaveCount(0)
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
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          UPLOADER_REJECTION_FILE
        )

        await expect(errorFilePage.genericHeading).toBeVisible()
        await expect(
          page.getByText("We couldn't accept your file. Please try again.")
        ).toBeVisible()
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
// habitat it was copied from. Each code's text is the frontend's
// (src/server/common/error-text/error-text.yaml), and each habitat it lists is
// the backend's, as the drop-out page shows them.
const TABLES_EMPTY_HEADING =
  'The Post-Intervention tables in this file are all empty, so it has no post-intervention habitats to upload. Upload it as a baseline, or add the post-intervention habitats and upload it again.'
const PARENT_SHAPE_CHANGED_HEADING =
  'One or more baseline habitats do not have the shape their post-intervention habitats were copied from'
const PARENT_SHAPE_CHANGED_HABITAT =
  'Area Habitats Baseline H001 — Other lowland acid grassland, copied to H001'
const DEGRADE_NOT_VALID_HEADING =
  'One or more habitats are Created in the habitat type of the baseline habitat they are linked to, but not in a lower condition or not created 30+ years in advance'
const DEGRADE_NOT_VALID_HABITAT =
  'Hedgerows Post-Intervention HG017 — Ecologically valuable line of trees - associated with bank or ditch, copied from HG017'
// A hedgerow only the small site has, so a project still holding it was not
// touched by an upload refused after it.
const SMALL_SITE_ONLY_HEDGEROW = 'HG005a'
const ENCROACHED_WATERCOURSE = 'R003'

function describeServiceTemplateChecks() {
  test.describe(
    'Upload post-intervention — BNG Service template file checks',
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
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
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          SMALL_SITE_BASELINE
        )

        await expect(
          errorFilePage.postInterventionRejectedHeading
        ).toBeVisible()
        await expect(
          errorFilePage.singleErrorHeading(TABLES_EMPTY_HEADING)
        ).toBeVisible()
      })

      // STAGED_BASELINE_DRIFTED. A Retained habitat's parent_geom is its
      // parent's shape moved 5 m, as if the baseline changed after the copy.
      // Uploaded over a stored project, as the lineage checks run before the
      // write that replaces both documents.
      test('a file whose baseline habitat changed shape after it was copied is refused, listing it, and leaves the stored project as it was', async ({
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

        await expect(
          errorFilePage.postInterventionRejectedHeading
        ).toBeVisible()
        await expect(
          errorFilePage.singleErrorHeading(PARENT_SHAPE_CHANGED_HEADING)
        ).toBeVisible()
        await expect(
          page.getByRole('listitem').filter({
            hasText: PARENT_SHAPE_CHANGED_HABITAT
          })
        ).toBeVisible()

        expect(
          await findPiRef(page, id, 'hedgerow', SMALL_SITE_ONLY_HEDGEROW)
        ).not.toBeNull()
      })

      // STAGED_HABITAT_DEGRADE_NOT_VALID. HG017 is Created again in its own
      // type, in a lower condition, with no years created in advance; the
      // Metric guide asks for 30 plus.
      test('a hedgerow that gets worse without 30+ years created in advance is refused, listing it', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          HEDGEROW_DEGRADE_NO_ADVANCE
        )

        await expect(
          errorFilePage.postInterventionRejectedHeading
        ).toBeVisible()
        await expect(
          errorFilePage.singleErrorHeading(DEGRADE_NOT_VALID_HEADING)
        ).toBeVisible()
        await expect(
          page.getByRole('listitem').filter({
            hasText: DEGRADE_NOT_VALID_HABITAT
          })
        ).toBeVisible()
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

// The BNG Service template's counterparts of the legacy describes above, one
// corpus file to a check, each uploaded at the baseline + post-intervention
// upload. Such an upload checks the file's Baseline tables as well as its
// Post-Intervention ones, so a fault in a habitat both stages hold is reported
// once for each.
const ST_CATCH_ALL_BODY = `${SERVICE_TEMPLATE_MISMATCH_COPY}. Rename the layers and columns and`
const ST_REDLINE_MISMATCH =
  'Layer "Red Line Boundary" does not match the BNG Service template'
const ST_REDLINE_WRONG_GEOMETRY_TYPE =
  'expected geometry type "POLYGON" in gpkg_geometry_columns but found "POINT"'
const ST_UNENHANCEABLE_TREE = 'Habitat Ref T008 — Individual trees - Rural tree'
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
const ST_COMMENT_INVALID_HEADING =
  'One or more comments contain characters that are not valid UTF-8'
const ST_COMMENT_ROW = 'fid 6'
// Two error summary lines and the comment's bullet.
const ST_REF_AND_COMMENT_BULLETS = 3
const ST_COMMENT_TOO_LONG_ROW =
  'Area Habitats Post-Intervention, H005: Comment has 1,151 characters. The maximum is 999'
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
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
    () => {
      // The file's only problem is in its Red Line Boundary table, so the
      // page is the template's catch-all, linking back to this upload.
      for (const { name, file } of [
        {
          name: 'a Red Line Boundary table with no geometry column',
          file: REDLINE_NO_GEOMETRY_COLUMN
        },
        {
          name: 'a Red Line Boundary table with two geometry columns',
          file: REDLINE_MULTIPLE_GEOMETRY_COLUMNS
        }
      ]) {
        test(`${name} is refused on the BNG Service template catch-all page`, async ({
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

          await expect(errorFilePage.geopackageErrorHeading).toBeVisible()
          await expect(errorFilePage.errorSummary).not.toBeVisible()
          await expect(page.getByText(ST_CATCH_ALL_BODY)).toBeVisible()
          await expect(errorFilePage.uploadNewFileLink).toHaveAttribute(
            'href',
            `/projects/${id}/upload-post-intervention-file`
          )
          await expect(errorFilePage.uploadDifferentFileLink).not.toBeVisible()
          await expect(errorFilePage.backToProjectLink).not.toBeVisible()
        })
      }

      // Its geometry type and its geometry column's type are two problems.
      test('a Red Line Boundary table with the wrong geometry type is refused in the problems list', async ({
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

        await expect(
          errorFilePage.postInterventionRejectedHeading
        ).toBeVisible()
        await expect(errorFilePage.errorSummary).toContainText(
          ST_REDLINE_MISMATCH
        )
        await expect(
          page.getByRole('listitem').filter({
            hasText: ST_REDLINE_WRONG_GEOMETRY_TYPE
          })
        ).toBeVisible()
        await expect(errorFilePage.uploadDifferentFileLink).toHaveAttribute(
          'href',
          `/projects/${id}/upload-post-intervention-file`
        )
      })

      // The blank Habitat Ref is on a post-intervention row only, so this
      // proves the Post-Intervention tables' refs are checked.
      test('a post-intervention habitat with no reference is refused on its own page', async ({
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

        await expect(errorFilePage.projectProblemHeading).toBeVisible()
        await expect(errorFilePage.habitatParcelsHeading).toBeVisible()
        await expect(errorFilePage.errorSummary).not.toBeVisible()
        await expect(page.getByText(HABITAT_REF_MISSING_COPY)).toHaveCount(1)
        await expect(errorFilePage.uploadDifferentFileLink).toHaveAttribute(
          'href',
          `/projects/${id}/upload-post-intervention-file`
        )
        await expect(errorFilePage.backToProjectLink).toBeVisible()
      })

      // H005 is Created as Lowland meadows (Very High) in its
      // post-intervention row only, so only a check of the Post-Intervention
      // tables' proposed habitats finds it.
      test('a file whose proposed habitat alone is High/Very High distinctiveness shows the distinctiveness single-error page', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          DISTINCTIVENESS_POST_INTERVENTION_ONLY
        )

        await expect(errorFilePage.distinctivenessHeading).toBeVisible()
        await expect(errorFilePage.errorSummary).not.toBeVisible()
        await expect(errorFilePage.metricToolLink).toHaveAttribute(
          'href',
          METRIC_TOOL_URL
        )
        await expect(errorFilePage.metricToolLink).toHaveAttribute(
          'target',
          '_blank'
        )
        await expect(errorFilePage.uploadDifferentFileLink).not.toBeVisible()
        await expect(errorFilePage.backToProjectLink).not.toBeVisible()
      })

      // BMD-1099: H002 is marked irreplaceable in its post-intervention row
      // only, so the backend's IRREPLACEABLE_HABITAT error carries
      // stage 'post-intervention' alone.
      //
      // Sole witness for that error rendering as the service eligibility page.
      // The backend rule is covered (import-upload-file.test.js › "refuses a
      // woodland at post-intervention…"), but the frontend's
      // error-file/controller.test.js only feeds the code at both stages, from
      // a mocked backend. Do not delete without adding a post-intervention-only
      // IRREPLACEABLE_HABITAT case there first.
      test('an area habitat irreplaceable at post-intervention only is refused on the service eligibility page', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          IRREPLACEABLE_AREA_HABITAT_POST_INTERVENTION_ONLY
        )

        await expect(errorFilePage.errorSummary).not.toBeVisible()
        await expect(errorFilePage.genericHeading).toBeVisible()
        await expect(errorFilePage.serviceEligibilityHeading).toBeVisible()
        await expect(errorFilePage.irreplaceableHelpText).toBeVisible()
        await expect(errorFilePage.metricToolLink).toHaveAttribute(
          'href',
          METRIC_TOOL_URL
        )
        await expect(errorFilePage.metricToolLink).not.toHaveAttribute(
          'target',
          '_blank'
        )
        await expect(errorFilePage.uploadDifferentFileLink).not.toBeVisible()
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

        await assertUnenhanceableDropout(errorFilePage)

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

      for (const { name, file } of [
        {
          name: 'a Medium distinctiveness watercourse in Good condition',
          file: UNENHANCEABLE_WATERCOURSE
        },
        {
          name: 'a Very Low distinctiveness hedgerow',
          file: UNENHANCEABLE_VERY_LOW_HEDGEROW
        }
      ]) {
        test(`a file enhancing ${name} is refused on the service eligibility page`, async ({
          createProjectFlow,
          projectDashboardPage,
          uploadPostInterventionFileFlow,
          errorFilePage,
          page
        }) => {
          await uploadToErrorFile(
            {
              createProjectFlow,
              projectDashboardPage,
              uploadPostInterventionFileFlow,
              page
            },
            file
          )

          await assertUnenhanceableDropout(errorFilePage)
        })
      }

      test('a file enhancing a tree in Good condition is refused, naming the tree', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          UNENHANCEABLE_TREE
        )

        await expect(
          errorFilePage.postInterventionRejectedHeading
        ).toBeVisible()
        await expect(errorFilePage.treeNotEnhanceableHeading).toBeVisible()
        await expect(
          page.getByText(ST_UNENHANCEABLE_TREE, { exact: true })
        ).toBeVisible()
        await expect(errorFilePage.serviceEligibilityHeading).not.toBeVisible()
      })

      // The habitat with no ref is reported for each stage, which the page
      // shows once, as a heading with nothing under it; the comment is listed
      // by its fid. So the page's bullets are its two summary lines and the
      // comment's one.
      test('a habitat with no reference among other errors is a heading with no habitats listed', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          HABITAT_REF_MISSING_AND_COMMENT_INVALID
        )

        const main = page.getByRole('main')
        await expect(
          errorFilePage.postInterventionRejectedHeading
        ).toBeVisible()
        await expect(
          errorFilePage.singleErrorHeading(HABITAT_REF_MISSING_COPY)
        ).toHaveCount(1)
        await expect(
          errorFilePage.singleErrorHeading(ST_COMMENT_INVALID_HEADING)
        ).toBeVisible()
        await expect(main.getByRole('listitem')).toHaveCount(
          ST_REF_AND_COMMENT_BULLETS
        )
        await expect(
          main.getByRole('listitem').filter({ hasText: ST_COMMENT_ROW })
        ).toBeVisible()
      })

      test('a comment longer than 999 characters is refused, giving its length', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          COMMENT_TOO_LONG
        )

        await expect(
          errorFilePage.postInterventionRejectedHeading
        ).toBeVisible()
        await expect(errorFilePage.errorSummary).toBeVisible()
        await expect(page.getByText(ST_COMMENT_TOO_LONG_ROW)).toBeVisible()
      })

      test('a comment that is not valid UTF-8 is refused on its own page', async ({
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

        await expect(errorFilePage.geopackageErrorHeading).toBeVisible()
        await expect(errorFilePage.errorSummary).not.toBeVisible()
        await expect(
          page.getByText(COMMENT_INVALID_CHARACTERS_COPY)
        ).toBeVisible()
        await expect(errorFilePage.uploadNewFileLink).toHaveAttribute(
          'href',
          `/projects/${id}/upload-post-intervention-file`
        )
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

        await expect(errorFilePage.genericHeading).toBeVisible()
        await expect(errorFilePage.layerHeadings).toHaveText([
          'Habitat parcels'
        ])
        await expect(
          errorFilePage.incompleteBaselineHabitatText(ST_INCOMPLETE_AREA_REF)
        ).toBeVisible()
        await expect(errorFilePage.errorSummary).not.toBeVisible()

        await errorFilePage.backToProjectLink.click()
        await expect(projectSummaryPage.heading).toBeVisible()
        expect(
          await projectSummaryPage.tileValue(AREA_HABITATS, TILE_BASELINE)
        ).toBe(baselineUnits)
        await expect(
          projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
        ).toBeVisible()
      })

      // H002, HG001 and R007, one on each layer.
      test('a file whose baseline has incomplete habitats on several layers is refused without naming one', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadPostInterventionFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadPostInterventionFileFlow,
            page
          },
          BASELINE_INCOMPLETE_EVERY_LAYER
        )

        await expect(errorFilePage.genericHeading).toBeVisible()
        await expect(errorFilePage.incompleteBaselineHabitatsText).toBeVisible()
        await expect(errorFilePage.layerHeadings).toHaveCount(0)
      })
    }
  )

  test.describe(
    'Upload post-intervention — BNG Service template imports',
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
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
        const { id } = await getRunAllUnitTypesPostInterventionProject(browser)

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
    describeLinearAndTreeSplit()
    describeFailedReplacement()
    describeNoPendingUpload()
    describeFormatError()
    describeContentValidationErrors()
    describeConflictingTiming()
    describeDistinctivenessError()
    describeUnenhanceableBaseline()
    describeIncompleteBaseline()
    describeCrossUserAccess()
    describeUploaderRejection()
    describeUploadTimeout()
    describeServiceTemplateChecks()
    describeServiceTemplateImports()
  }
)
