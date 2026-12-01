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
import { UploadBaselineFileFlow } from '@flows/upload-baseline/upload-baseline-file.flow.js'
import { ProjectDashboardPage } from '@pages/project-dashboard.page.js'
import { ErrorFilePage } from '@pages/error-file.page.js'
import { AREA_HABITATS } from '@utils/unit-type-labels.js'
import {
  LEGACY_ONLY,
  SERVICE_TEMPLATE_ONLY,
  isServiceTemplateRun
} from '@utils/template-run.js'
import {
  AREA_HABITATS_MISSING_COLUMNS,
  AREA_HABITATS_WRONG_GEOMETRY_TYPE,
  AREA_SUM_MISMATCH,
  BOWTIE_PARCEL,
  CROSSED_PARCEL_ALONE,
  DEFAULT_SITE,
  DEFAULT_SITE_BASELINE,
  DISTINCTIVENESS_OUT_OF_SCOPE,
  DISTINCTIVENESS_OUT_OF_SCOPE_AND_COMMENT_INVALID,
  DUPLICATE_HABITAT_REF,
  HABITAT_REF_INVALID_CHARACTERS,
  HABITAT_REF_MISSING_EVERY_LAYER,
  IRREPLACEABLE_AREA_HABITAT,
  IRREPLACEABLE_AREA_HABITAT_BLANK,
  IRREPLACEABLE_AREA_HABITAT_AND_COMMENT_INVALID,
  IRREPLACEABLE_TREE,
  NO_AREA_HABITATS_TABLE,
  OVERLAPPING_PARCELS,
  PARCEL_OUTSIDE_REDLINE,
  PARCEL_TOO_SMALL,
  PUNCTUATED_NAME_BASELINE,
  REDLINE_MISSING,
  REDLINE_MULTIPLE,
  REDLINE_NOT_IN_ENGLAND,
  REDLINE_SELF_INTERSECTING,
  SMALL_SITE_BASELINE,
  VERTICAL_AREA_MISSING
} from '@utils/service-template-files.js'

// BMD-1043 (frontend PR#352) removed the project task list and the baseline
// habitat list. What the task list's statuses used to show is now read off the
// project summary — its unit-type sections render only once a baseline exists,
// and each section offers the post-intervention upload link only while no
// post-intervention document does — and the stored habitats off the unit-type
// baseline grids.
const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
const PROJECT_LABEL = 'Upload baseline flow test'

// CDP Uploader must be running; meta-refresh polling can take up to 120 s in the
// worst case (esp. the real uploader in e2e), so allow the full window.
const UPLOAD_TIMEOUT = 120_000
// Where a page the service cannot help with sends the user.
const METRIC_TOOL_URL =
  'https://www.gov.uk/government/publications/statutory-biodiversity-metric-tools-and-guides'
const UPLOADER_REJECTION_FILE = 'Uploader rejected - virus.gpkg'
const UPLOADER_REJECTION_SKIP_REASON =
  'Relies on the mock uploader rejecting filenames containing "virus" — CDP runs the real scanner'
const COMPLETE_BASELINE_FILE = 'Baseline - complete with area refs.gpkg'
const COMPLETE_POST_INTERVENTION_FILE = 'Post-intervention - complete.gpkg'
// A second valid baseline whose hedgerow refs differ from COMPLETE_BASELINE_FILE
// (HR1/HR2 vs H1/H2). Uploading one over the other is what makes a replacement
// distinguishable from a no-op — re-uploading the same fixture is not.
const ALTERNATE_BASELINE_FILE = 'Baseline - complete with hedgerow refs.gpkg'
const ALTERNATE_HEDGEROW_REFS = ['HR1', 'HR2']
const COMPLETE_BASELINE_HEDGEROW_REF = 'H1'
// Trips PARCEL_OVERLAPS alongside side errors from the shared base data, so it
// lands on the multi-error dropout layout.
const INVALID_BASELINE_FILE = 'Baseline - overlapping parcels.gpkg'
// BMD-958. A byte-identical copy of COMPLETE_BASELINE_FILE differing only in its
// name, so anything that goes wrong here is provably about the filename. The
// name is the strict case for the widened rule: it both STARTS with punctuation
// and contains round brackets.
const PUNCTUATED_BASELINE_FILE = '(Baseline) - complete with area refs.gpkg'
// BMD-1058. Copy from the BMD-1110 dropout spreadsheet (frontend PR #452).
const HABITAT_REF_MISSING_COPY =
  'Your file contains a habitat with no habitat reference'
const HABITAT_REF_INVALID_CHARACTERS_COPY =
  'This habitat reference contains characters that are not allowed'
// Two parcels share the ref DUP-1. Accepted since BMD-1058.
const DUPLICATE_REF_FILE = 'Baseline - duplicate habitat ref.gpkg'
const DUPLICATE_REF = 'DUP-1'
const NATURAL_ENGLAND_MISMATCH_COPY =
  'The layer names and column names do not match what is required by Natural England'
const SERVICE_TEMPLATE_MISMATCH_COPY =
  'The layer names and column names do not match the BNG Service template'
// The catch-all for a file whose layers or columns do not match, as the run's
// template words it: what a misrouted refusal would fall through to.
const CATCH_ALL_MISMATCH_COPY = isServiceTemplateRun()
  ? SERVICE_TEMPLATE_MISMATCH_COPY
  : NATURAL_ENGLAND_MISMATCH_COPY

// A valid baseline in the template this run tests.
const VALID_BASELINE_FILE = isServiceTemplateRun()
  ? SMALL_SITE_BASELINE
  : COMPLETE_BASELINE_FILE

// The describes tagged LEGACY_ONLY upload legacy-template files to show the
// legacy template's own file checks. The BNG Service template's are in
// describeServiceTemplateChecks below, one harness corpus file to a check;
// the corpus itself is held to its expected outcomes by npm run test:uploads
// in the harness.

// ─── E2E happy path ─────────────────────────────────────────────────────────

// BMD-870 re-pointed the baseline upload's success redirect from the habitat
// list to the project summary (`successRoute` on HABITAT_UPLOAD_TYPES.baseline).
async function uploadToProjectSummary(fixtures, fixture) {
  const { createProjectFlow, projectDashboardPage, uploadBaselineFileFlow } =
    fixtures
  const { id, name } = await setupProject(
    createProjectFlow,
    projectDashboardPage,
    PROJECT_LABEL
  )
  await uploadBaselineFileFlow.uploadFileAndWaitForSummary(id, fixture)
  return { id, name }
}

function describeHappyPath() {
  test.describe(
    'Upload baseline — happy path',
    { tag: ['@smoke', '@happy-path'] },
    () => {
      test('uploading a valid .gpkg file reaches the project summary with its baseline results', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        projectSummaryPage,
        areaBaselinePage,
        page
      }) => {
        const { id, name } = await uploadToProjectSummary(
          { createProjectFlow, projectDashboardPage, uploadBaselineFileFlow },
          VALID_BASELINE_FILE
        )

        // BMD-870: a successful baseline upload lands on the project summary.
        // The baseline is stored, so the unit-type sections render; no
        // post-intervention document exists yet, so each section still offers
        // that upload.
        await expect(projectSummaryPage.heading).toBeVisible()
        await expect(
          projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
        ).toBeVisible()

        await areaBaselinePage.open(id)
        await expect(areaBaselinePage.heading).toBeVisible()
        await expect(
          areaBaselinePage.table().getByRole('link').first()
        ).toBeVisible()

        // BMD-1043: every dashboard row links to the summary, whatever the
        // project's state. This is the only place that link is followed for a
        // project with a real uploaded baseline.
        await projectDashboardPage.open()
        await expect(projectDashboardPage.projectLink(name)).toHaveAttribute(
          'href',
          `/projects/${id}/project-summary`
        )

        // ...and following it lands on the summary. Asserted here rather than
        // in project-summary.spec.js, whose tests reach the page by URL: this
        // is the only journey that arrives the way the ticket describes, by
        // selecting a project with a baseline from the dashboard.
        await projectDashboardPage.projectLink(name).click()

        await expect(page).toHaveURL(
          new RegExp(`/projects/${id}/project-summary$`)
        )
        await expect(projectSummaryPage.heading).toBeVisible()
      })
    }
  )
}

// ─── Filename character rule (BMD-958) ───────────────────────────────────────

function describeFilenameAcceptance() {
  test.describe(
    'Upload baseline — accepted filename characters (BMD-958)',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      // Sole end-to-end witness that the widened SAFE_FILENAME_RE actually
      // admits a file. The rule is unit-tested on both sides (backend
      // src/validation/project.test.js '#filename validation'; frontend
      // src/client/javascripts/file-validation-rules.test.js), but both check
      // the pattern against strings — neither proves an upload with such a name
      // survives the browser, the CDP Uploader and the backend metadata gate to
      // reach the project summary. The filename gate runs BEFORE a byte of
      // content is read, so a regression here rejects a perfectly valid file.
      //
      // This suite has been burned by that exact gap: see the REMOVED note in
      // upload-post-intervention.spec.js, where a renamed fixture was rejected
      // on its name for months while the test appeared to prove content
      // validation. Do not delete without an equivalent real-upload witness.
      test('a filename with leading punctuation and brackets is accepted and reaches the project summary', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        projectSummaryPage
      }) => {
        await uploadToProjectSummary(
          { createProjectFlow, projectDashboardPage, uploadBaselineFileFlow },
          PUNCTUATED_BASELINE_FILE
        )

        await expect(projectSummaryPage.heading).toBeVisible()
      })
    }
  )
}

// ─── Baseline replacement discards post-intervention data ────────────────────

// Backend BMD-850 (PR#219) made setProjectBaseline delete the postIntervention
// key in the same JSONB update that writes the new baseline, replacing the old
// re-enrichment behaviour. That is silent data loss from the user's point of
// view, and the project summary is where it surfaces — so it is worth pinning.
//
// The replacement uses a *different* baseline fixture on purpose. The backend
// counterpart (../bng-metric-backend/integration-tests/baseline-persistence.test.js,
// "AC4 replaces baseline and removes all existing PI document and geometry
// data") uploads the same file twice, so it can only assert the uploadId
// changed and the row counts match — nothing anywhere proved the *new file's*
// habitats are what end up on the page. The hedgerow refs below are that proof.

// The files the replacement uploads, in the run's template: a first baseline
// with a hedgerow the second lacks, a post-intervention file over it, and the
// second baseline.
const REPLACEMENT = isServiceTemplateRun()
  ? {
      first: DEFAULT_SITE_BASELINE,
      firstOnlyHedgerow: 'HG010',
      postIntervention: DEFAULT_SITE,
      second: SMALL_SITE_BASELINE,
      secondHedgerows: ['HG001', 'HG005']
    }
  : {
      first: COMPLETE_BASELINE_FILE,
      firstOnlyHedgerow: COMPLETE_BASELINE_HEDGEROW_REF,
      postIntervention: COMPLETE_POST_INTERVENTION_FILE,
      second: ALTERNATE_BASELINE_FILE,
      secondHedgerows: ALTERNATE_HEDGEROW_REFS
    }

function describeBaselineReplacement() {
  test.describe(
    'Upload baseline — replacing an existing baseline',
    { tag: '@regression' },
    () => {
      test('re-uploading a baseline replaces its habitats and discards the post-intervention data', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        uploadPostInterventionFileFlow,
        projectSummaryPage,
        hedgerowsBaselinePage
      }) => {
        // Three real uploads back this test.
        test.setTimeout(UPLOAD_TIMEOUT * 3)

        const { id } = await uploadToProjectSummary(
          { createProjectFlow, projectDashboardPage, uploadBaselineFileFlow },
          REPLACEMENT.first
        )

        // The first file's hedgerows are what is stored right now. Checked
        // before the post-intervention upload, because since BMD-1056/BMD-1066
        // that upload replaces the baseline with one derived from its own rows,
        // and the legacy post-intervention file has no hedgerows.
        await hedgerowsBaselinePage.open(id)
        await expect(
          hedgerowsBaselinePage.refLink(REPLACEMENT.firstOnlyHedgerow)
        ).toBeVisible()

        await uploadPostInterventionFileFlow.uploadFileAndWaitForSummary(
          id,
          REPLACEMENT.postIntervention
        )

        // Post-intervention data is stored before the replacement, so the
        // summary no longer offers its upload.
        await expect(
          projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
        ).toHaveCount(0)

        await uploadBaselineFileFlow.uploadFileAndWaitForSummary(
          id,
          REPLACEMENT.second
        )

        // The replacement dropped the post-intervention document, so the
        // summary offers that upload again, while the baseline results stay.
        await expect(
          projectSummaryPage.uploadPostInterventionLink(AREA_HABITATS)
        ).toBeVisible()

        // The stored baseline is the new file, not a merge of the two: the
        // replacement's refs are present and the original's are gone.
        await hedgerowsBaselinePage.open(id)
        for (const ref of REPLACEMENT.secondHedgerows) {
          await expect(hedgerowsBaselinePage.refLink(ref)).toBeVisible()
        }
        await expect(
          hedgerowsBaselinePage.refLink(REPLACEMENT.firstOnlyHedgerow)
        ).toHaveCount(0)
      })
    }
  )
}

// ─── Failed replacement preserves the stored baseline ────────────────────────

// BMD-850 AC10, second clause: "the project data is not updated (the data
// remains as it was before the failed upload)". Every other dropout test in
// this file starts from a project with no baseline, so none of them can show
// that an *existing* baseline survives a rejected re-upload — they would pass
// just as happily if a failed validation wiped the project first.
//
// Sole witness for that. The backend runs validation before setProjectBaseline
// (which deletes the postIntervention key in the same transaction), so a
// re-ordering there is silent, user-visible data loss on a bad file; no backend
// test asserts the non-write, and no frontend unit test can see it. Do not
// delete without an integration test that re-uploads an invalid GeoPackage into
// a populated project and asserts the stored document is untouched.
// The failed replacement's files, in the run's template: a stored baseline and
// its hedgerows, then a file the baseline upload refuses, a hedgerow only the
// refused file has (so a write of it would show), and how the page says so. A
// BNG Service template file is read for its Baseline tables here, so its fault
// is in one: a vertical area habitat with no Area.
const FAILED_REPLACEMENT = isServiceTemplateRun()
  ? {
      stored: SMALL_SITE_BASELINE,
      storedHedgerows: ['HG001', 'HG005'],
      refused: VERTICAL_AREA_MISSING,
      refusedOnlyHedgerow: 'HG010',
      rejectedHeading: 'This vertical area habitat V004 contains an error'
    }
  : {
      stored: ALTERNATE_BASELINE_FILE,
      storedHedgerows: ALTERNATE_HEDGEROW_REFS,
      refused: INVALID_BASELINE_FILE,
      refusedOnlyHedgerow: 'HG001'
    }

function describeFailedReplacement() {
  test.describe(
    'Upload baseline — failed replacement',
    { tag: '@regression' },
    () => {
      test('a rejected re-upload leaves the existing baseline intact', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        hedgerowsBaselinePage,
        projectSummaryPage,
        errorFilePage,
        page
      }) => {
        // Two real uploads back this test.
        test.setTimeout(UPLOAD_TIMEOUT * 2)

        const { id } = await uploadToProjectSummary(
          { createProjectFlow, projectDashboardPage, uploadBaselineFileFlow },
          FAILED_REPLACEMENT.stored
        )

        // Attempt to replace it with a file that fails backend validation.
        await uploadBaselineFileFlow.uploadFile(id, FAILED_REPLACEMENT.refused)
        await page.waitForURL('/error-file', { timeout: UPLOAD_TIMEOUT })
        if (isServiceTemplateRun()) {
          // One problem, so its own page rather than the list.
          await expect(
            errorFilePage.singleErrorHeading(FAILED_REPLACEMENT.rejectedHeading)
          ).toBeVisible()
        } else {
          await expect(errorFilePage.errorSummary).toBeVisible()
          await expect(errorFilePage.baselineRejectedHeading).toBeVisible()
        }

        // The original upload is still the stored baseline, unchanged.
        await hedgerowsBaselinePage.open(id)
        for (const ref of FAILED_REPLACEMENT.storedHedgerows) {
          await expect(hedgerowsBaselinePage.refLink(ref)).toBeVisible()
        }
        // The refused file shares some refs with the stored one, so only a ref
        // it alone has shows it was not written.
        await expect(
          hedgerowsBaselinePage.refLink(FAILED_REPLACEMENT.refusedOnlyHedgerow)
        ).toHaveCount(0)

        // ...and the summary still renders its results rather than
        // redirecting to the upload-type page as a no-baseline project would.
        await projectSummaryPage.open(id)
        await expect(page).toHaveURL(`/projects/${id}/project-summary`)
        await expect(
          projectSummaryPage.sectionHeading(AREA_HABITATS)
        ).toBeVisible()
      })
    }
  )
}

// ─── No pending upload ───────────────────────────────────────────────────────

function describeNoPendingUpload() {
  test.describe(
    'Upload received — no pending upload',
    { tag: '@regression' },
    () => {
      test('visiting upload-received without a pending upload redirects to the upload form', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadReceivedPage,
        page
      }) => {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )

        // No upload has been initiated, so the session holds no pendingUploadId;
        // the handler must bounce the user back to the upload form.
        await uploadReceivedPage.open(id)

        await expect(page).toHaveURL(
          new RegExp(`/projects/${id}/upload-baseline-file`)
        )
      })
    }
  )
}

// ─── Cross-user access ────────────────────────────────────────────────────────

// The backend correctly denies the persist for a project the requesting user
// doesn't own (persist-baseline.js's visibleToUser(sub) check, 404 on write),
// but the frontend doesn't propagate that: the GET step silently falls back to
// a generic "Project" caption, and the POST /baseline/validate/{uploadId} 404
// is caught by validateHabitatUpload's generic 4xx handler and surfaces as a
// VALIDATION_FAILED error. Since frontend PR#483 (BMD-1204, 2026-11-10) that
// error is worded as a service problem ("Sorry, there is a problem with the
// service" / "Try again later."); before, it fell through to the AC1 Natural
// England catch-all. A different user uploading a fully VALID file against
// someone else's project id therefore still reaches a misleading page rather
// than any access error, even though nothing is persisted. Verified directly
// against the running stack (not inferred) before writing these assertions.
function describeCrossUserAccess() {
  test.describe(
    'Upload baseline — cross-user access',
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
            `/projects/${ownerProjectId}/upload-baseline-file`
          )
          // The GET step doesn't block on ownership — it renders the form
          // regardless (see comment above), so this is 200 not 404/403.
          expect(getResponse.status()).toBe(200)

          await new UploadBaselineFileFlow(otherPage).uploadFile(
            ownerProjectId,
            VALID_BASELINE_FILE
          )
          await otherPage.waitForURL('/error-file', {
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

// ─── Format error ────────────────────────────────────────────────────────────

function describeFormatError() {
  test.describe(
    'Upload baseline — format error',
    { tag: '@regression' },
    () => {
      test('uploading a non-GeoPackage file shows flash error on the upload form', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        uploadBaselineFilePage,
        page
      }) => {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )

        await uploadBaselineFileFlow.uploadFile(
          id,
          'Not a valid geopackage.gpkg'
        )

        await page.waitForURL(
          new RegExp(`/projects/${id}/upload-baseline-file`),
          { timeout: UPLOAD_TIMEOUT }
        )

        await expect(uploadBaselineFilePage.errorSummary).toBeVisible()
        await expect(uploadBaselineFilePage.errorSummary).toContainText(
          'The selected file must be a GeoPackage (.gpkg)'
        )
      })
    }
  )
}

// ─── Structural validation errors ────────────────────────────────────────────

function describeStructuralErrors() {
  test.describe(
    'Upload baseline — structural validation errors',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      // The fixture trips PARCEL_OVERLAPS alongside distinctiveness and
      // area-sum-mismatch errors, so the multi-error layout renders (the
      // BMD-405 single-error page needs exactly one error).
      test('uploading a .gpkg file with content errors shows error summary on the error-file page', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )

        await uploadBaselineFileFlow.uploadFile(id, INVALID_BASELINE_FILE)

        await page.waitForURL('/error-file', { timeout: UPLOAD_TIMEOUT })

        await expect(errorFilePage.errorSummary).toBeVisible()
        await expect(errorFilePage.errorSummary).toContainText(
          'There is a problem with your file'
        )
        await expect(errorFilePage.errorSummary).toContainText(
          'One or more area habitat parcels overlap with other parcels'
        )
        // This fixture's shared base data also trips an out-of-scope
        // distinctiveness error, so the multi-error layout's distinctiveness
        // block renders the allowed-bands note.
        await expect(errorFilePage.errorSummary).toContainText(
          'Allowed distinctiveness: Medium, Low and Very low.'
        )
        await expect(errorFilePage.baselineRejectedHeading).toBeVisible()
        await expect(errorFilePage.uploadDifferentFileLink).toBeVisible()
        await expect(errorFilePage.uploadDifferentFileLink).toHaveAttribute(
          'href',
          `/projects/${id}/upload-baseline-file`
        )
        await expect(errorFilePage.backToProjectLink).toBeVisible()
        await expect(errorFilePage.backToProjectLink).toHaveAttribute(
          'href',
          `/projects/${id}/project-summary`
        )
      })
    }
  )
}

// ─── AREA_PARCELS_TOO_SMALL (BMD-882) ────────────────────────────────────────

// BMD-882 removed the derived SLIVERS_INSIDE_REDLINE check. Both sides of that
// change are pinned in the backend against a real PostGIS — a sub-tolerance gap
// is accepted ("accepts a small gap left between the parcels and the redline")
// and an oversize one is still caught ("detects area sum mismatch"), both in
// ../bng-metric-backend/integration-tests/postgis-validate-baseline-layers.test.js.
// The browser-level pair that used to sit here added only a second assertion of
// the same two rules, so it was retired; the rendering of the replacement check
// is still covered by describeParcelTooSmall() below.

function describeParcelTooSmall() {
  test.describe(
    'Upload baseline — parcel below the minimum area',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      // The replacement for the removed derived-sliver check: a parcel supplied
      // in the file whose own footprint is under 1 m². The fixture leaves the
      // shortfall uncompensated, so AREA_SUM_MISMATCH co-fires and the grouped
      // multi-error layout renders — see the skipped single-error placeholder
      // in SINGLE_ERROR_PENDING_FIXTURE_CASES for the other layout.
      test('a parcel under 1 square metre is rejected, naming the parcel and its area', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          'Baseline - parcel too small.gpkg'
        )

        await expect(errorFilePage.errorSummary).toBeVisible()
        await expect(errorFilePage.errorSummary).toContainText(
          'One or more area habitat parcels are smaller than 1 square metre'
        )
        // The block lists the offending parcel with its measured area so the
        // user can find the polygon to redraw.
        await expect(
          page.getByText(/Feature Ref \w+ — ~0\.\d+ sq m/)
        ).toBeVisible()
        await expect(errorFilePage.baselineRejectedHeading).toBeVisible()
        await expect(errorFilePage.uploadDifferentFileLink).toHaveAttribute(
          'href',
          `/projects/${id}/upload-baseline-file`
        )
      })
    }
  )
}

// ─── SLIVERS_OUTSIDE_REDLINE suppression ─────────────────────────────────────

function describeSuppression() {
  test.describe(
    'Upload baseline — SLIVERS_OUTSIDE_REDLINE suppression',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      test('when AREA_PARCELS_OUTSIDE_REDLINE is present, SLIVERS_OUTSIDE_REDLINE is suppressed on the error-file page', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )

        await uploadBaselineFileFlow.uploadFile(
          id,
          'Baseline - parcel outside redline.gpkg'
        )

        await page.waitForURL('/error-file', { timeout: UPLOAD_TIMEOUT })

        await expect(errorFilePage.errorSummary).toBeVisible()
        await expect(errorFilePage.errorSummary).toContainText(
          'One or more area habitat polygons are not entirely within the redline boundary'
        )
        await expect(errorFilePage.errorSummary).not.toContainText(
          'Baseline file contains habitat parcel parts outside the redline boundary'
        )
        await expect(errorFilePage.uploadDifferentFileLink).toBeVisible()
        await expect(errorFilePage.uploadDifferentFileLink).toHaveAttribute(
          'href',
          `/projects/${id}/upload-baseline-file`
        )
      })
    }
  )
}

// ─── High distinctiveness validation error ────────────────────────────────────

function describeDistinctivenessError() {
  test.describe(
    'Upload baseline — high distinctiveness habitat',
    { tag: ['@smoke', LEGACY_ONLY] },
    () => {
      test('uploading a file with High/Very High distinctiveness habitat shows the distinctiveness single-error page', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )

        await uploadBaselineFileFlow.uploadFile(
          id,
          'Baseline - habitat distinctiveness out of scope.gpkg'
        )

        await page.waitForURL('/error-file', { timeout: UPLOAD_TIMEOUT })

        // BMD-405 AC6a: exactly one HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE error
        // renders the distinctiveness variant with a metric-tool link.
        await expect(errorFilePage.distinctivenessHeading).toBeVisible()
        await expect(errorFilePage.errorSummary).not.toBeVisible()
        await expect(errorFilePage.metricToolLink).toBeVisible()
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

// ─── Field and combination validation ─────────────────────────────────────────

async function uploadToErrorFile(fixtures, fixture) {
  const {
    createProjectFlow,
    projectDashboardPage,
    uploadBaselineFileFlow,
    page
  } = fixtures
  const { id } = await setupProject(
    createProjectFlow,
    projectDashboardPage,
    PROJECT_LABEL
  )
  await uploadBaselineFileFlow.uploadFile(id, fixture)
  await page.waitForURL('/error-file', { timeout: UPLOAD_TIMEOUT })
  return id
}

function describeFieldValidation() {
  test.describe(
    'Upload baseline — field and combination validation',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      // All three gates are built (backend validation) and route to /error-file.
      // Each test uploads a fixture that violates one rule and asserts the matching
      // rejection heading in the GOV.UK error summary.
      async function expectRejection(
        {
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow,
          errorFilePage,
          page
        },
        fixture,
        expectedText
      ) {
        const { id } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )
        await uploadBaselineFileFlow.uploadFile(id, fixture)
        await page.waitForURL('/error-file', { timeout: UPLOAD_TIMEOUT })
        await expect(errorFilePage.errorSummary).toBeVisible()
        await expect(errorFilePage.errorSummary).toContainText(expectedText)
        await expect(errorFilePage.uploadDifferentFileLink).toHaveAttribute(
          'href',
          `/projects/${id}/upload-baseline-file`
        )
      }

      // This fixture's incorrect habitat geometry surfaces as a geometry-column
      // schema mismatch.
      //
      // It used to report "Zero area habitat parcels" alongside the "baseline
      // mismatch": the readable area parcels came back empty, so the
      // parcel-count gate fired too. BMD-910 (backend PR#268, 2026-08-20)
      // rewrote the parse layer into a single-pass reader whose geometry
      // counting depends on the layer opening successfully, so a
      // geometry-column mismatch now short-circuits before that gate runs and
      // only the root-cause mismatch is reported. The file is still rejected —
      // what went away is the derived consequence, not the rejection. Same
      // change as the RLB wrong-geometry-type case in
      // test/specs/upload-post-intervention/upload-post-intervention.spec.js.
      test('rejects a habitats layer with incorrect geometry', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        await expectRejection(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            errorFilePage,
            page
          },
          'Baseline - habitats with incorrect geometry.gpkg',
          'Layer "Habitats" baseline mismatch'
        )
      })

      test('rejects a habitats layer with a missing column', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        await expectRejection(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            errorFilePage,
            page
          },
          'Baseline - missing columns in Habitats.gpkg',
          'baseline mismatch'
        )
      })

      // BMD-1058 AC4: habitats may share a ref. Backend PR#475 deleted the
      // DUPLICATE_HABITAT_REF check, so this fixture, which used to land on the
      // catch-all dropout page, now uploads. Both DUP-1 parcels are listed.
      test('accepts a file with duplicate habitat references', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        areaBaselinePage
      }) => {
        const { id } = await uploadToProjectSummary(
          { createProjectFlow, projectDashboardPage, uploadBaselineFileFlow },
          DUPLICATE_REF_FILE
        )

        await areaBaselinePage.open(id)
        await expect(areaBaselinePage.refLink(DUPLICATE_REF)).toHaveCount(2)
      })

      // BMD-1058 AC1/AC2: one collated error for every habitat it applies to,
      // on the single-error page, in its text layout: no inline upload link,
      // but the upload button stays. Nothing from the file is saved.
      async function expectHabitatRefDropout(fixtures, fixture, copy) {
        const { errorFilePage, projectSummaryPage, page } = fixtures
        const id = await uploadToErrorFile(fixtures, fixture)

        await expect(errorFilePage.projectProblemHeading).toBeVisible()
        await expect(errorFilePage.habitatParcelsHeading).toBeVisible()
        await expect(errorFilePage.errorSummary).not.toBeVisible()
        await expect(page.getByText(copy)).toHaveCount(1)
        await expect(errorFilePage.uploadNewFileLink).not.toBeVisible()
        await expect(errorFilePage.uploadDifferentFileLink).toHaveAttribute(
          'href',
          `/projects/${id}/upload-baseline-file`
        )
        await expect(errorFilePage.backToProjectLink).toBeVisible()

        // Nothing was saved, so the summary still redirects the project to the
        // upload-type page (BMD-1076).
        await projectSummaryPage.open(id)
        await expect(page).toHaveURL(noBaselineSummaryRedirectHref(id))
      }

      // The only check that a real upload reaches HABITAT_REF_INVALID_CHARACTERS
      // and its page. Backend habitat-ref-check.test.js:124 reads a real
      // GeoPackage, but calls the check directly, not through the upload route.
      // No integration fixture carries the code. Do not delete without one.
      test('rejects a file whose habitat ref is not valid UTF-8', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        projectSummaryPage,
        page
      }) => {
        await expectHabitatRefDropout(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            errorFilePage,
            projectSummaryPage,
            page
          },
          'Baseline - habitat ref invalid UTF-8 bytes.gpkg',
          HABITAT_REF_INVALID_CHARACTERS_COPY
        )
      })

      // The only check that a real upload reaches HABITAT_REF_MISSING. Two
      // habitats (NULL and empty), a hedgerow (spaces) and a watercourse (NULL)
      // have no ref, and the page shows ONE error for all four. The collation
      // is covered by backend habitat-ref-check.test.js:68 against made-up
      // layers only. Do not delete without an integration fixture for the code.
      test('rejects a file with missing habitat refs on every layer as one error', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        projectSummaryPage,
        page
      }) => {
        await expectHabitatRefDropout(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            errorFilePage,
            projectSummaryPage,
            page
          },
          'Baseline - missing habitat refs on every layer.gpkg',
          HABITAT_REF_MISSING_COPY
        )
      })
    }
  )
}

// ─── Geometric validation gates (multi-error layout) ──────────────────────────

// The gate fixture trips its named geometric check, but also carries side
// errors from the shared base data (out-of-scope distinctiveness,
// area-sum-mismatch), so the grouped multi-error layout renders. The test
// asserts the gate's block heading inside the GOV.UK error summary.
//
// Only the redline-level gate is exercised here. The per-rule detection for
// the parcel, hedgerow, watercourse, tree and outside-England gates lives in
// ../bng-metric-backend/integration-tests/postgis-validate-baseline-layers.test.js,
// and the summary strings themselves are built by the backend
// (src/validation/geopackage/postgis/error-builders.js, unit-tested in
// error-builders.test.js) and rendered verbatim by the frontend — so a browser
// test per gate re-asserted the same two things. describeStructuralErrors()
// above covers the parcel-level side of the same layout.
const GEOMETRIC_GATE_CASES = [
  {
    title: 'rejects a self-intersecting redline boundary',
    fixture: 'Baseline - self intersecting redline.gpkg',
    summaryText: 'Redline boundary geometry is invalid'
  }
]

function describeGeometricGateErrors() {
  test.describe(
    'Upload baseline — geometric validation errors',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      for (const { title, fixture, summaryText } of GEOMETRIC_GATE_CASES) {
        test(
          title,
          async ({
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            errorFilePage,
            page
          }) => {
            const id = await uploadToErrorFile(
              {
                createProjectFlow,
                projectDashboardPage,
                uploadBaselineFileFlow,
                page
              },
              fixture
            )

            await expect(errorFilePage.errorSummary).toBeVisible()
            await expect(errorFilePage.errorSummary).toContainText(summaryText)
            await expect(errorFilePage.baselineRejectedHeading).toBeVisible()
            await expect(errorFilePage.uploadDifferentFileLink).toHaveAttribute(
              'href',
              `/projects/${id}/upload-baseline-file`
            )
          }
        )
      }
    }
  )
}

// ─── Single validation error dropout pages (BMD-405) ──────────────────────────

const GEOPACKAGE_ERROR_H1 = 'Your Geopackage (.gpkg) file contains an error'
const REDLINE_OUTSIDE_ENGLAND_COPY = 'Redline boundary is outside England'

// Each fixture below trips exactly one backend validation error (verified by
// uploading and inspecting the rendered page), so the error-file page renders
// the BMD-405 single-error layout. `heading` is the expected H1 (string =
// substring match, regex for ref-personalised headings); `body` is the copy
// asserted in the paragraph.
//
// One case per rendered variant, not one per error code. The code → copy map
// itself is a pure function, unit-tested exhaustively over all 20 codes in
// ../bng-metric-frontend/src/server/error-file/single-error-copy.test.js;
// these uploads exist to prove that resolver is wired into the page and that a
// real GeoPackage reaches it. Adding a fixture per code re-ran the upload to
// re-assert a string the unit test already owns.
const SINGLE_ERROR_CASES = [
  {
    // Standard variant. BMD-405 AC13: this case also asserts the inline
    // "upload a new file" link navigates (not just carries the href), folding
    // what was a dedicated nav test into this upload rather than running its own.
    title:
      'missing redline boundary shows the "redline boundary is missing" page',
    fixture: 'Baseline - no rlb polygons.gpkg',
    heading: GEOPACKAGE_ERROR_H1,
    body: 'The redline boundary is missing. Draw the red line boundary and',
    assertNavigation: true
  },
  {
    // Catch-all variant, and one of two single-error fixtures whose defect is
    // structural rather than topological — it exercises the GeoPackage parse
    // path, which the backend's synthetic-geometry PostGIS tests never touch.
    title: 'wrong column names shows the Natural England catch-all page',
    fixture: 'Baseline - wrong column names in Habitats.gpkg',
    heading: GEOPACKAGE_ERROR_H1,
    body: `${NATURAL_ENGLAND_MISMATCH_COPY}. Rename the layers and columns and`
  },
  {
    // KEEP — the legacy template's only journey proof that the service refuses
    // a GeoPackage carrying more than one red line boundary polygon. Its BNG
    // Service template counterpart is 'a file with two red line boundaries
    // shows the "multiple red line boundaries" page', below.
    // GPKG_RLB_TOO_MANY_POLYGONS is raised in the parse layer
    // (src/validation/geopackage/geopackage-internals-validate-features.js).
    // The backend's unit test (validate-and-read-gpkg.test.js) builds its
    // file in code, and the integration suite has no fixture with more than
    // one boundary: it ships baseline-no-rlb.gpkg for the *missing* case only.
    // The frontend unit test covers the copy for this code but is handed a
    // hand-written error object, so it cannot prove the code is ever emitted.
    // Do not delete without adding a >1-polygon RLB fixture to
    // ../bng-metric-backend/integration-tests/fixtures/ first.
    title:
      'multiple redline boundaries shows the "multiple red line boundaries" page',
    fixture: 'Baseline - three rlb polygons.gpkg',
    heading: GEOPACKAGE_ERROR_H1,
    body: 'This file contains multiple red line boundaries. Draw the red line boundary again and'
  },
  {
    // Personalised variant — the H1 interpolates the offending feature ref.
    // Generated by mutating the known-valid "Baseline - complete with area
    // refs.gpkg" so it trips exactly one backend error.
    title:
      'self-intersecting parcel alone shows the personalised "parcel contains an error" page',
    fixture: 'Baseline - only bowtie parcel.gpkg',
    heading: /This parcel .+ contains an error/,
    body: 'This parcel is overlapping itself. Draw the parcel again and'
  }
]

function singleErrorTest({ title, fixture, heading, body, assertNavigation }) {
  test(
    title,
    async ({
      createProjectFlow,
      projectDashboardPage,
      uploadBaselineFileFlow,
      errorFilePage,
      page
    }) => {
      const id = await uploadToErrorFile(
        {
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow,
          page
        },
        fixture
      )

      // The single-error layout renders no GOV.UK error summary.
      await expect(errorFilePage.errorSummary).not.toBeVisible()
      await expect(page.getByText(body)).toBeVisible()
      await expect(errorFilePage.singleErrorHeading(heading)).toBeVisible()
      await expect(errorFilePage.uploadNewFileLink).toHaveAttribute(
        'href',
        `/projects/${id}/upload-baseline-file`
      )
      // QA fix (frontend PR#175): the single-error layout no longer shows
      // the "Upload a different file" button or "Back to project" link.
      await expect(errorFilePage.uploadDifferentFileLink).not.toBeVisible()
      await expect(errorFilePage.backToProjectLink).not.toBeVisible()

      // BMD-405 AC13: the inline link navigates, not just carries the href.
      if (assertNavigation) {
        await errorFilePage.uploadNewFileLink.click()
        await expect(page).toHaveURL(
          new RegExp(`/projects/${id}/upload-baseline-file`)
        )
      }
    }
  )
}

function describeSingleErrorDropout() {
  test.describe(
    'Upload baseline — single validation error dropout (BMD-405)',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      for (const singleErrorCase of SINGLE_ERROR_CASES) {
        singleErrorTest(singleErrorCase)
      }

      // REDLINE_OUTSIDE_ENGLAND had no finalised single-error copy (BMD-592),
      // so it alone showed a placeholder page. Frontend PR#483 (BMD-1204)
      // removed the placeholder: an error without single-error copy now
      // renders in the list layout even when it is the only one.
      test('redline outside England alone shows the list layout', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          'Baseline - only redline not in england.gpkg'
        )

        await expect(errorFilePage.errorSummary).toContainText(
          'There is a problem with your file'
        )
        await expect(errorFilePage.errorSummary).toContainText(
          REDLINE_OUTSIDE_ENGLAND_COPY
        )
        await expect(errorFilePage.baselineRejectedHeading).toBeVisible()
        await expect(
          page.getByRole('heading', { name: REDLINE_OUTSIDE_ENGLAND_COPY })
        ).toBeVisible()
        await expect(errorFilePage.uploadDifferentFileLink).toBeVisible()
      })
    }
  )
}

// ─── Uploader-level rejection (reachability unconfirmed) ──────────────────────

function describeUploaderRejection() {
  test.describe(
    'Upload baseline — CDP Uploader rejection',
    { tag: '@regression' },
    () => {
      // The upload-received controller has a distinct `rejected` branch (clears
      // session, stores an empty error array, redirects to /error-file with the
      // generic "We couldn't accept your file" message) for files the CDP
      // Uploader itself rejects — a different code path from a `ready` status
      // followed by our backend's own GPKG/content validation. The mock uploader
      // in the stack rejects any filename matching `.*virus.*`; the file's
      // content never reaches the backend.
      test.skip(runMode === 'e2e', UPLOADER_REJECTION_SKIP_REASON)

      test('a file rejected by the CDP Uploader shows the generic error-file message', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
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

// ─── Upload timeout ───────────────────────────────────────────────────────────
// The 120s "file check timed out" message is covered in
// test/specs/resilience/file-check-messages.spec.js, where a stub uploader keeps
// reporting the upload as still scanning.

// ─── BNG Service template file checks ───────────────────────────────────────

// The BNG Service template's counterparts of the legacy file checks above,
// one corpus file to a check. Each refusal's wording is the frontend's
// (src/server/common/error-text/error-text.yaml) and each habitat it lists is
// the backend's, as the drop-out page shows them. Most spatial faults also
// leave the parcels short of the red line boundary, so AREA_SUM_MISMATCH comes
// with them and the page lists both rather than showing one problem's page.
const ST_SUMMARY_TITLE = 'There is a problem with your file'
const ST_CATCH_ALL_BODY = `${SERVICE_TEMPLATE_MISMATCH_COPY}. Rename the layers and columns and`
const ST_AREA_HABITATS_MISMATCH =
  'Layer "Area Habitats Baseline" does not match the BNG Service template'
const ST_REDLINE_MISSING_BODY =
  'The redline boundary is missing. Draw the red line boundary and'
const ST_REDLINE_MULTIPLE_BODY =
  'This file contains multiple red line boundaries. Draw the red line boundary again and'
const ST_AREA_SUM_MISMATCH =
  'Sum of area habitat polygons (11600.00 sq m) does not equal redline boundary area (160000.00 sq m)'
const ST_CROSSED_PARCEL_HEADING = 'This parcel H002 contains an error'
const ST_CROSSED_PARCEL_BODY =
  'This parcel is overlapping itself. Draw the parcel again and'
const ST_DISTINCTIVENESS_HEADING =
  'One or more habitats have a distinctiveness that is out of scope for the BNG Beta service'
const ST_COMMENT_INVALID_HEADING =
  'One or more comments contain characters that are not valid UTF-8'
const ST_OUT_OF_SCOPE_HABITATS = [
  'Feature Ref H001 — Grassland - Lowland meadows (Very high)',
  'Feature Ref H002 — Grassland - Traditional orchards (High)'
]
// H004's baseline row.
const ST_COMMENT_INVALID_ROW = 'fid 4'
const ST_ALLOWED_DISTINCTIVENESS =
  'Allowed distinctiveness: Medium, Low and Very low.'
const ST_IRREPLACEABLE_HEADING =
  'The service does not accept irreplaceable habitats, such as ancient and veteran trees. These habitats have Irreplaceable Habitat "Yes", or are a tree, woodland or other habitat that can be irreplaceable and do not have "No"'
const ST_IRREPLACEABLE_ROW =
  'Area Habitats Baseline H002 — Other woodland; broadleaved'
// H001's baseline row.
const ST_IRREPLACEABLE_COMMENT_INVALID_ROW = 'fid 1'

// A refusal listed with others: the problems list, with the way back.
async function expectProblemsList(errorFilePage, id, headings) {
  await expect(errorFilePage.errorSummary).toContainText(ST_SUMMARY_TITLE)
  for (const heading of headings) {
    await expect(errorFilePage.errorSummary).toContainText(heading)
  }
  await expect(errorFilePage.baselineRejectedHeading).toBeVisible()
  await expect(errorFilePage.uploadDifferentFileLink).toHaveAttribute(
    'href',
    `/projects/${id}/upload-baseline-file`
  )
}

// The problems list's heading for a parcel outside the redline boundary, and
// the one for the slivers it leaves, which the page leaves out beside it.
const OUTSIDE_REDLINE_HEADING =
  'One or more area habitat polygons are not entirely within the redline boundary'
const SLIVERS_HEADING =
  'Baseline file contains habitat parcel parts outside the redline boundary'

// The bullet the problems list names a habitat or a fault by.
function listItem(page, text) {
  return page.getByRole('listitem').filter({ hasText: text })
}

function describeServiceTemplateChecks() {
  test.describe(
    'Upload baseline — BNG Service template file checks',
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
    () => {
      // A byte-for-byte copy of the small site's baseline-stage file under
      // another name, so a refusal here is about the name alone.
      test('a filename with leading punctuation and brackets is accepted and reaches the project summary', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        projectSummaryPage
      }) => {
        await uploadToProjectSummary(
          { createProjectFlow, projectDashboardPage, uploadBaselineFileFlow },
          PUNCTUATED_NAME_BASELINE
        )

        await expect(projectSummaryPage.heading).toBeVisible()
      })

      test('a file whose area habitats share a reference is accepted, listing both', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        areaBaselinePage
      }) => {
        const { id } = await uploadToProjectSummary(
          { createProjectFlow, projectDashboardPage, uploadBaselineFileFlow },
          DUPLICATE_HABITAT_REF
        )

        await areaBaselinePage.open(id)
        await expect(areaBaselinePage.refLink(DUPLICATE_REF)).toHaveCount(2)
      })

      // The page is the same text page as the legacy template's, one error
      // for every habitat it applies to, and nothing from the file is saved.
      // The invalid reference is on one area habitat; the missing ones are on
      // an area habitat, a hedgerow and a watercourse.
      for (const { title, file, copy } of [
        {
          title: 'a habitat reference that is not valid UTF-8',
          file: HABITAT_REF_INVALID_CHARACTERS,
          copy: HABITAT_REF_INVALID_CHARACTERS_COPY
        },
        {
          title: 'a file missing habitat references on every layer',
          file: HABITAT_REF_MISSING_EVERY_LAYER,
          copy: HABITAT_REF_MISSING_COPY
        }
      ]) {
        test(`${title} is refused on its own page, and nothing is saved`, async ({
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow,
          errorFilePage,
          projectSummaryPage,
          page
        }) => {
          const id = await uploadToErrorFile(
            {
              createProjectFlow,
              projectDashboardPage,
              uploadBaselineFileFlow,
              page
            },
            file
          )

          await expect(errorFilePage.projectProblemHeading).toBeVisible()
          await expect(errorFilePage.habitatParcelsHeading).toBeVisible()
          await expect(errorFilePage.errorSummary).not.toBeVisible()
          await expect(page.getByText(copy)).toHaveCount(1)
          await expect(errorFilePage.uploadDifferentFileLink).toHaveAttribute(
            'href',
            `/projects/${id}/upload-baseline-file`
          )

          await projectSummaryPage.open(id)
          await expect(page).toHaveURL(noBaselineSummaryRedirectHref(id))
        })
      }

      // The table's two missing columns are a problem each, under the same
      // heading.
      test('an Area Habitats Baseline table with missing columns is refused, naming each column', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          AREA_HABITATS_MISSING_COLUMNS
        )

        await expectProblemsList(errorFilePage, id, [ST_AREA_HABITATS_MISMATCH])
        await expect(
          listItem(page, 'missing column "Baseline Condition"')
        ).toBeVisible()
        await expect(listItem(page, 'missing column "Area"')).toBeVisible()
      })

      test('an Area Habitats Baseline table with the wrong geometry type is refused', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          AREA_HABITATS_WRONG_GEOMETRY_TYPE
        )

        await expectProblemsList(errorFilePage, id, [ST_AREA_HABITATS_MISMATCH])
        await expect(
          listItem(
            page,
            'expected geometry type "POLYGON" in gpkg_geometry_columns but found "LINESTRING"'
          )
        ).toBeVisible()
      })

      // The template's own catch-all, as the legacy template's is Natural
      // England's: the file's only problem is in its layers.
      test('a file with no Area Habitats Baseline table shows the BNG Service template catch-all page', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          NO_AREA_HABITATS_TABLE
        )

        await expect(errorFilePage.geopackageErrorHeading).toBeVisible()
        await expect(errorFilePage.errorSummary).not.toBeVisible()
        await expect(page.getByText(ST_CATCH_ALL_BODY)).toBeVisible()
        await expect(errorFilePage.uploadNewFileLink).toHaveAttribute(
          'href',
          `/projects/${id}/upload-baseline-file`
        )
        await expect(errorFilePage.uploadDifferentFileLink).not.toBeVisible()
        await expect(errorFilePage.backToProjectLink).not.toBeVisible()
      })

      test('a self-intersecting redline boundary is refused', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          REDLINE_SELF_INTERSECTING
        )

        await expectProblemsList(errorFilePage, id, [
          'Redline boundary geometry is invalid'
        ])
      })

      // Its only problem, so the red line boundary's own page, linking back.
      test('a file with no red line boundary shows the "redline boundary is missing" page', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          REDLINE_MISSING
        )

        await expect(errorFilePage.geopackageErrorHeading).toBeVisible()
        await expect(errorFilePage.errorSummary).not.toBeVisible()
        await expect(page.getByText(ST_REDLINE_MISSING_BODY)).toBeVisible()
        await expect(errorFilePage.uploadDifferentFileLink).not.toBeVisible()
        await errorFilePage.uploadNewFileLink.click()
        await expect(page).toHaveURL(
          new RegExp(`/projects/${id}/upload-baseline-file`)
        )
      })

      // Its only problem: the template's checks refuse a second boundary
      // before any shape is read, as the legacy template's do (BMD-1172), so
      // the parcels falling short of its area are never reported. The
      // legacy test it matches is the only other journey proof of this
      // refusal.
      test('a file with two red line boundaries shows the "multiple red line boundaries" page', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          REDLINE_MULTIPLE
        )

        await expect(errorFilePage.geopackageErrorHeading).toBeVisible()
        await expect(errorFilePage.errorSummary).not.toBeVisible()
        await expect(page.getByText(ST_REDLINE_MULTIPLE_BODY)).toBeVisible()
        await expect(errorFilePage.uploadDifferentFileLink).not.toBeVisible()
        await errorFilePage.uploadNewFileLink.click()
        await expect(page).toHaveURL(
          new RegExp(`/projects/${id}/upload-baseline-file`)
        )
      })

      test('habitat parcels that do not cover the redline boundary are refused, giving both areas', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          AREA_SUM_MISMATCH
        )

        await expectProblemsList(errorFilePage, id, [ST_AREA_SUM_MISMATCH])
      })

      test('a redline boundary outside England is refused in the problems list', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          REDLINE_NOT_IN_ENGLAND
        )

        await expectProblemsList(errorFilePage, id, [
          REDLINE_OUTSIDE_ENGLAND_COPY
        ])
        await expect(
          page.getByRole('heading', { name: REDLINE_OUTSIDE_ENGLAND_COPY })
        ).toBeVisible()
      })

      test('a self-intersecting parcel is refused, naming it', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          BOWTIE_PARCEL
        )

        await expectProblemsList(errorFilePage, id, [
          'One or more area habitat polygons have invalid geometry'
        ])
        await expect(
          listItem(page, 'Feature Ref H002 (Self-intersection)')
        ).toBeVisible()
      })

      // The same fault with nothing else wrong: H002's outline crosses itself
      // in place, so the parcels still tile the red line boundary, and the
      // page is the one that names the parcel.
      test('a self-intersecting parcel alone shows the page that names it', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          CROSSED_PARCEL_ALONE
        )

        await expect(errorFilePage.errorSummary).not.toBeVisible()
        await expect(
          errorFilePage.singleErrorHeading(ST_CROSSED_PARCEL_HEADING)
        ).toBeVisible()
        await expect(page.getByText(ST_CROSSED_PARCEL_BODY)).toBeVisible()
        await expect(errorFilePage.uploadDifferentFileLink).not.toBeVisible()
        await expect(errorFilePage.backToProjectLink).not.toBeVisible()
        await errorFilePage.uploadNewFileLink.click()
        await expect(page).toHaveURL(
          new RegExp(`/projects/${id}/upload-baseline-file`)
        )
      })

      test('overlapping parcels are refused in the problems list, naming both, with the ways back', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          OVERLAPPING_PARCELS
        )

        await expectProblemsList(errorFilePage, id, [
          'One or more area habitat parcels overlap with other parcels'
        ])
        await expect(
          listItem(page, 'Feature Ref H002 ↔ Feature Ref H003')
        ).toBeVisible()
        await expect(errorFilePage.backToProjectLink).toHaveAttribute(
          'href',
          `/projects/${id}/project-summary`
        )
      })

      test('a parcel under 1 square metre is refused, naming the parcel and its area', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          PARCEL_TOO_SMALL
        )

        await expectProblemsList(errorFilePage, id, [
          'One or more area habitat parcels are smaller than 1 square metre'
        ])
        await expect(
          listItem(page, 'Feature Ref H002 — ~0.81 sq m')
        ).toBeVisible()
      })

      test('a parcel outside the redline boundary is listed once, without its slivers', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          PARCEL_OUTSIDE_REDLINE
        )

        await expectProblemsList(errorFilePage, id, [OUTSIDE_REDLINE_HEADING])
        // Each problem is in the summary and has a heading above its rows.
        const main = page.getByRole('main')
        await expect(
          errorFilePage.errorSummary.getByText(OUTSIDE_REDLINE_HEADING)
        ).toHaveCount(1)
        await expect(
          main.getByRole('heading', { level: 2, name: OUTSIDE_REDLINE_HEADING })
        ).toHaveCount(1)
        await expect(listItem(page, 'Feature Ref H002')).toHaveCount(1)
        // A sliver's row also reads "~… sq m near …", with no feature ref:
        // H002's row is the only one with an area and a place.
        await expect(listItem(page, 'sq m near')).toHaveCount(1)
        await expect(main.getByText(SLIVERS_HEADING)).toHaveCount(0)
      })

      // Two habitats, H001 and H002, are out of scope, and the page has no
      // separate wording for several, so it is the distinctiveness page.
      test('a file with High/Very High distinctiveness habitats shows the distinctiveness single-error page', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          DISTINCTIVENESS_OUT_OF_SCOPE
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

      // The same habitats with a second problem, a comment that is not valid
      // UTF-8: the problems list, where the out-of-scope habitats are listed
      // under the distinctiveness bands the service allows.
      test('High/Very High distinctiveness habitats among other problems are listed with the distinctiveness allowed', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          DISTINCTIVENESS_OUT_OF_SCOPE_AND_COMMENT_INVALID
        )

        await expectProblemsList(errorFilePage, id, [
          ST_DISTINCTIVENESS_HEADING,
          ST_COMMENT_INVALID_HEADING
        ])
        await expect(errorFilePage.errorSummary).toContainText(
          ST_ALLOWED_DISTINCTIVENESS
        )
        // The note also heads the out-of-scope habitats: straight after their
        // heading, with the list of them straight after it.
        const distinctivenessHeading = page.getByRole('heading', {
          level: 2,
          name: ST_DISTINCTIVENESS_HEADING
        })
        await expect(
          distinctivenessHeading.locator('xpath=following-sibling::*[1]')
        ).toHaveText(ST_ALLOWED_DISTINCTIVENESS)
        const outOfScopeList = distinctivenessHeading.locator(
          'xpath=following-sibling::*[2]'
        )
        for (const habitat of ST_OUT_OF_SCOPE_HABITATS) {
          await expect(
            outOfScopeList.getByRole('listitem').filter({ hasText: habitat })
          ).toBeVisible()
        }
        await expect(listItem(page, ST_COMMENT_INVALID_ROW)).toBeVisible()
        await expect(errorFilePage.backToProjectLink).toHaveAttribute(
          'href',
          `/projects/${id}/project-summary`
        )
      })

      // The service does not accept irreplaceable habitats: a habitat marked
      // Yes, or a tree or woodland not marked No, alone, is refused on the
      // service eligibility page, which sends the user to the metric tool.
      for (const [what, fixture] of [
        ['an irreplaceable tree', IRREPLACEABLE_TREE],
        ['an irreplaceable area habitat', IRREPLACEABLE_AREA_HABITAT],
        [
          'a woodland whose Irreplaceable Habitat is blank',
          IRREPLACEABLE_AREA_HABITAT_BLANK
        ]
      ]) {
        test(`${what} is refused on the service eligibility page`, async ({
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow,
          errorFilePage,
          page
        }) => {
          await uploadToErrorFile(
            {
              createProjectFlow,
              projectDashboardPage,
              uploadBaselineFileFlow,
              page
            },
            fixture
          )

          await expect(errorFilePage.errorSummary).not.toBeVisible()
          await expect(errorFilePage.genericHeading).toBeVisible()
          await expect(errorFilePage.serviceEligibilityHeading).toBeVisible()
          await expect(errorFilePage.irreplaceableHelpText).toBeVisible()
          await expect(errorFilePage.metricToolLink).toHaveAttribute(
            'href',
            METRIC_TOOL_URL
          )
          // As on the other service eligibility page, the link opens in the
          // same tab.
          await expect(errorFilePage.metricToolLink).not.toHaveAttribute(
            'target',
            '_blank'
          )
          await expect(errorFilePage.uploadDifferentFileLink).not.toBeVisible()
        })
      }

      // The same woodland with a second problem, a comment that is not valid
      // UTF-8: the problems list, where the irreplaceable habitat is named
      // under a heading of its own rather than on the service eligibility page.
      test('an irreplaceable area habitat among other problems is listed, naming the habitat', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        errorFilePage,
        page
      }) => {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          IRREPLACEABLE_AREA_HABITAT_AND_COMMENT_INVALID
        )

        await expectProblemsList(errorFilePage, id, [
          ST_IRREPLACEABLE_HEADING,
          ST_COMMENT_INVALID_HEADING
        ])
        await expect(errorFilePage.serviceEligibilityHeading).not.toBeVisible()
        await expect(listItem(page, ST_IRREPLACEABLE_ROW)).toBeVisible()
        await expect(
          listItem(page, ST_IRREPLACEABLE_COMMENT_INVALID_ROW)
        ).toBeVisible()
        await expect(errorFilePage.backToProjectLink).toHaveAttribute(
          'href',
          `/projects/${id}/project-summary`
        )
      })
    }
  )
}

// ─── Suite ───────────────────────────────────────────────────────────────────

test.describe('upload-baseline', { tag: '@upload-baseline' }, () => {
  // Serial mode: all flow tests mutate the same shared Redis session
  // (pendingUploadId). Running them in parallel causes session contamination.
  test.describe.configure({ mode: 'serial' })
  test.use({ storageState: STORAGE_STATE })
  test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

  describeHappyPath()
  describeFilenameAcceptance()
  describeBaselineReplacement()
  describeFailedReplacement()
  describeNoPendingUpload()
  describeCrossUserAccess()
  describeFormatError()
  describeStructuralErrors()
  describeParcelTooSmall()
  describeSuppression()
  describeDistinctivenessError()
  describeFieldValidation()
  describeGeometricGateErrors()
  describeSingleErrorDropout()
  describeUploaderRejection()
  describeServiceTemplateChecks()
})
