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
import {
  ErrorFilePage,
  SERVICE_PROBLEM_HEADING,
  problem
} from '@pages/error-file.page.js'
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
  DITCH_OUTSIDE_OVER_LIMIT,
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
// Trips PARCEL_OVERLAPS and AREA_SUM_MISMATCH, but its shared base data also
// holds out-of-scope (High) distinctiveness habitats, HG001 and R001. The
// drop-out page shows only an eligibility problem when there is one (BMD-1110),
// so the page is the service eligibility section alone.
const INVALID_BASELINE_FILE = 'Baseline - overlapping parcels.gpkg'
// BMD-958. A byte-identical copy of COMPLETE_BASELINE_FILE differing only in its
// name, so anything that goes wrong here is provably about the filename. The
// name is the strict case for the widened rule: it both STARTS with punctuation
// and contains round brackets.
const PUNCTUATED_BASELINE_FILE = '(Baseline) - complete with area refs.gpkg'
// Two parcels share the ref DUP-1. Accepted since BMD-1058.
const DUPLICATE_REF_FILE = 'Baseline - duplicate habitat ref.gpkg'
const DUPLICATE_REF = 'DUP-1'
// Where the drop-out page's Back link and "upload a new file" go.
const uploadHref = (id) => `/projects/${id}/upload-baseline-file`
// What the eligibility problems for INVALID_BASELINE_FILE and the other legacy
// files built on the same base data list: its out-of-scope habitats.
const BASE_DATA_OUT_OF_SCOPE = ['HG001', 'R001']
// The words of problems an eligibility problem hides, to show they are gone.
const PARCELS_OVERLAPPING = 'are overlapping'
const OUTSIDE_THE_RED_LINE = 'outside the red line boundary'
const SLIVER = 'a thin strip of land (a sliver)'
const RED_LINE_NOT_VALID = 'The red line boundary is not a valid shape.'
const COMMENT_INVALID =
  'Your file contains a comment which uses invalid characters.'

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
      test(
        'uploading a valid .gpkg file reaches the project summary with its baseline results',
        { tag: '@cross-browser' },
        async ({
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
        }
      )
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
      intro: 'one',
      problems: [
        problem('VERTICAL_HABITAT_AREA_NOT_POSITIVE', {
          ref: 'V004',
          items: []
        })
      ]
    }
  : {
      stored: ALTERNATE_BASELINE_FILE,
      storedHedgerows: ALTERNATE_HEDGEROW_REFS,
      refused: INVALID_BASELINE_FILE,
      refusedOnlyHedgerow: 'HG001',
      intro: null,
      problems: [
        problem('HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE', {
          items: BASE_DATA_OUT_OF_SCOPE
        })
      ]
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
        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: FAILED_REPLACEMENT.intro,
          problems: FAILED_REPLACEMENT.problems
        })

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
// VALIDATION_FAILED error, worded as a service problem ("There is a problem
// with the service", frontend PR#483, kept by BMD-1110 until UCD words it);
// before that it was the AC1 Natural England catch-all. A different user uploading a fully
// VALID file against someone else's project id therefore still reaches a
// misleading page rather than any access error, even though nothing is
// persisted. The page was verified against the running stack before BMD-1110,
// and its BMD-1110 wording and Back link against frontend PR #581 in this PR's
// CI run.
function describeCrossUserAccess() {
  test.describe(
    'Upload baseline — cross-user access',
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
      // The fixture trips PARCEL_OVERLAPS and AREA_SUM_MISMATCH, but also an
      // out-of-scope distinctiveness error from its shared base data. An
      // eligibility problem is shown alone (BMD-1110): nothing else in the
      // file matters until the service can calculate it, so there is no line
      // about uploading a new file.
      test('uploading a .gpkg file with content errors and out-of-scope habitats shows only the eligibility problem', async ({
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

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: null,
          problems: [
            problem('HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE', {
              items: BASE_DATA_OUT_OF_SCOPE
            })
          ]
        })
        await errorFilePage.expectMetricToolLink()
        await expect(errorFilePage.main).not.toContainText(PARCELS_OVERLAPPING)
      })
    }
  )
}

// ─── AREA_PARCELS_TOO_SMALL (BMD-882) ────────────────────────────────────────

// BMD-882 removed the derived SLIVERS_INSIDE_REDLINE check. Both sides of that
// change are pinned in the backend against a real PostGIS — a sub-tolerance gap
// is accepted ("accepts a small gap left between the parcels and the redline")
// and an oversize one is still caught ("detects area sum mismatch"), both in
// ../bng-metric-backend/integration-tests/geometry-validate-baseline-layers.test.js.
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
      // shortfall uncompensated, so AREA_SUM_MISMATCH co-fires, under the red
      // line boundary's own subheading.
      test('a parcel under 1 square metre is rejected, naming the parcel', async ({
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

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'several',
          problems: [
            problem('AREA_PARCELS_TOO_SMALL', { ref: 'H002', items: [] }),
            problem('AREA_SUM_MISMATCH', { items: [] })
          ]
        })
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
      // The fixture trips AREA_PARCELS_OUTSIDE_REDLINE and its slivers, but its
      // shared base data also holds out-of-scope habitats, and an eligibility
      // problem is shown alone (BMD-1110). So this legacy file no longer shows
      // the parcel or its slivers; the suppression itself is shown by the BNG
      // Service template's 'a parcel outside the redline boundary is listed
      // once, without its slivers', below.
      test('when out-of-scope habitats are present, neither the parcel outside the redline boundary nor its slivers is shown', async ({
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

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: null,
          problems: [
            problem('HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE', {
              items: BASE_DATA_OUT_OF_SCOPE
            })
          ]
        })
        await expect(errorFilePage.main).not.toContainText(OUTSIDE_THE_RED_LINE)
        await expect(errorFilePage.main).not.toContainText(SLIVER)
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
      test('uploading a file with High/Very High distinctiveness habitat shows the service eligibility problem', async ({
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

        // BMD-405 AC6a: HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE sends the user to
        // the metric tool. An eligibility problem has nothing to fix in the
        // file, so the page says nothing about uploading a new one. The file
        // has 33 such habitats, all listed below the sentence (the backend
        // sends up to 50), so the list is checked by its size and first one.
        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: null,
          problems: [problem('HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE')]
        })
        await expect(errorFilePage.listItems).toHaveCount(33)
        await expect(errorFilePage.listItem('H001')).toBeVisible()
        await expect(errorFilePage.more).toHaveCount(0)
        // BMD-405 AC6b: the statutory metric link opens in a new window
        await errorFilePage.expectMetricToolLink()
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
      // Each test uploads a fixture that violates one rule and asserts the
      // problems the drop-out page shows for it.
      async function expectRejection(
        {
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow,
          errorFilePage,
          page
        },
        fixture,
        expected
      ) {
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          },
          fixture
        )
        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          ...expected
        })
      }

      // This fixture's incorrect habitat geometry surfaces as a geometry-column
      // schema mismatch: its registered geometry type, and its geometry
      // column's type, two problems.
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
          {
            intro: 'several',
            problems: [
              problem('GPKG_BASELINE_GEOMETRY_TYPE_NAME', {
                ref: 'Habitats',
                items: []
              }),
              problem('GPKG_BASELINE_COLUMN_SQLITE_TYPE', {
                items: ['Habitats']
              })
            ]
          }
        )
      })

      // Two missing columns, one problem: the page names the layer once.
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
          {
            intro: 'one',
            problems: [
              problem('GPKG_BASELINE_MISSING_COLUMN', { items: ['Habitats'] })
            ]
          }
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
      // under the Habitat parcels subheading, listing each habitat by its fid
      // (it has no ref to name it by). Nothing from the file is saved.
      async function expectHabitatRefDropout(fixtures, fixture, expected) {
        const { errorFilePage, projectSummaryPage, page } = fixtures
        const id = await uploadToErrorFile(fixtures, fixture)

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: 'one',
          problems: [expected]
        })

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
          problem('HABITAT_REF_INVALID_CHARACTERS', { items: ['fid 1'] })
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
          problem('HABITAT_REF_MISSING', {
            several: true,
            items: ['fid 1', 'fid 2', 'fid 106', 'fid 94']
          })
        )
      })
    }
  )
}

// ─── Geometric validation gates ───────────────────────────────────────────────

// The gate fixture trips its named geometric check, but also carries side
// errors from the shared base data: out-of-scope distinctiveness and
// area-sum-mismatch. Since BMD-1110 an eligibility problem is shown alone, so
// the page shows the out-of-scope habitats and not the gate's own problem. The
// BNG Service template's 'a self-intersecting redline boundary is refused',
// below, shows REDLINE_INVALID_GEOMETRY's words on the page.
//
// Only the redline-level gate is exercised here. The per-rule detection for
// the parcel, hedgerow, watercourse, tree and outside-England gates lives in
// ../bng-metric-backend/integration-tests/geometry-validate-baseline-layers.test.js.
const GEOMETRIC_GATE_CASES = [
  {
    title:
      'a self-intersecting redline boundary with out-of-scope habitats shows only the eligibility problem',
    fixture: 'Baseline - self intersecting redline.gpkg',
    hidden: RED_LINE_NOT_VALID
  }
]

function describeGeometricGateErrors() {
  test.describe(
    'Upload baseline — geometric validation errors',
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      for (const { title, fixture, hidden } of GEOMETRIC_GATE_CASES) {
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

            await errorFilePage.expectDropout({
              backHref: uploadHref(id),
              intro: null,
              problems: [
                problem('HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE', {
                  items: BASE_DATA_OUT_OF_SCOPE
                })
              ]
            })
            await expect(errorFilePage.main).not.toContainText(hidden)
          }
        )
      }
    }
  )
}

// ─── One validation error (BMD-405, BMD-1110) ─────────────────────────────────

// Each fixture below trips exactly one backend validation error (verified by
// uploading and inspecting the rendered page), so the drop-out page shows one
// problem under its subheading, and says to fix "the error below".
//
// One case per kind of wording, not one per error code. The code → words map
// itself is unit-tested in ../bng-metric-frontend/src/server/error-file/
// (controller.test.js, template.test.js); these uploads exist to prove the
// page is wired to it and that a real GeoPackage reaches it.
const SINGLE_ERROR_CASES = [
  {
    // BMD-405 AC13: this case also asserts the inline "upload a new file"
    // link navigates (not just carries the href), folding what was a
    // dedicated nav test into this upload rather than running its own.
    title:
      'missing redline boundary shows the "red line boundary is missing" problem',
    fixture: 'Baseline - no rlb polygons.gpkg',
    expected: problem('GPKG_RLB_NO_POLYGON', { items: [] }),
    assertNavigation: true
  },
  {
    // One of two single-error fixtures whose defect is structural rather than
    // topological — it exercises the GeoPackage parse path, which the
    // backend's synthetic-geometry PostGIS tests never touch. The page names
    // the layer.
    title:
      'wrong column names shows the template column problem, naming the layer',
    fixture: 'Baseline - wrong column names in Habitats.gpkg',
    expected: problem('GPKG_BASELINE_MISSING_COLUMN', { items: ['Habitats'] })
  },
  {
    // KEEP — the legacy template's only journey proof that the service refuses
    // a GeoPackage carrying more than one red line boundary polygon. Its BNG
    // Service template counterpart is 'a file with two red line boundaries
    // shows the "more than one red line boundary" problem', below.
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
      'multiple redline boundaries shows the "more than one red line boundary" problem',
    fixture: 'Baseline - three rlb polygons.gpkg',
    expected: problem('GPKG_RLB_TOO_MANY_POLYGONS', { items: [] })
  },
  {
    // Personalised: the sentence names the offending parcel. Generated by
    // mutating the known-valid "Baseline - complete with area refs.gpkg" so
    // it trips exactly one backend error.
    title: 'self-intersecting parcel alone shows the problem naming the parcel',
    fixture: 'Baseline - only bowtie parcel.gpkg',
    expected: problem('AREA_PARCELS_INVALID_GEOMETRY', {
      ref: 'H2',
      items: []
    })
  }
]

function singleErrorTest({ title, fixture, expected, assertNavigation }) {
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

      await errorFilePage.expectDropout({
        backHref: uploadHref(id),
        intro: 'one',
        problems: [expected]
      })

      // BMD-405 AC13: the inline link navigates, not just carries the href.
      if (assertNavigation) {
        await errorFilePage.uploadNewFileLink.click()
        await expect(page).toHaveURL(new RegExp(uploadHref(id)))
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

      // REDLINE_OUTSIDE_ENGLAND is an eligibility problem: the service cannot
      // calculate a site outside England, so the page sends the user to the
      // metric tool and says nothing about uploading a new file.
      test('redline outside England alone shows the service eligibility problem', async ({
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
          'Baseline - only redline not in england.gpkg'
        )

        await errorFilePage.expectDropout({
          backHref: uploadHref(id),
          intro: null,
          problems: [problem('REDLINE_OUTSIDE_ENGLAND', { items: [] })]
        })
        await errorFilePage.expectMetricToolLink()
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
        const id = await uploadToErrorFile(
          {
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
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

// ─── Upload timeout ───────────────────────────────────────────────────────────
// The 120s "file check timed out" message is covered in
// test/specs/resilience/file-check-messages.spec.js, where a stub uploader keeps
// reporting the upload as still scanning.

// ─── BNG Service template file checks ───────────────────────────────────────

// The BNG Service template's counterparts of the legacy file checks above,
// one corpus file to a check. Each problem's wording is the frontend's
// (src/server/common/error-text/error-text.yaml) and each habitat it names is
// the backend's, as the drop-out page shows them. Most spatial faults also
// leave the parcels short of the red line boundary, so AREA_SUM_MISMATCH comes
// with them, under the red line boundary's subheading.

// The upload refused with each problem the page shows: the Back link and the
// line about uploading a new file both go back to the baseline upload.
async function expectProblems(errorFilePage, id, problems) {
  await errorFilePage.expectDropout({
    backHref: uploadHref(id),
    intro: problems.length > 1 ? 'several' : 'one',
    problems
  })
}

// An eligibility problem, shown alone with no line about uploading a new
// file, and a link to the metric tool, in a new tab.
async function expectEligibility(errorFilePage, id, eligibility) {
  await errorFilePage.expectDropout({
    backHref: uploadHref(id),
    intro: null,
    problems: [eligibility]
  })
  await errorFilePage.expectMetricToolLink()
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

      // The same problem as the legacy template's, one error for every
      // habitat it applies to, listed by fid, and nothing from the file is
      // saved. The invalid reference is on one area habitat; the missing ones
      // are on an area habitat, a hedgerow and a watercourse.
      for (const { title, file, expected } of [
        {
          title: 'a habitat reference that is not valid UTF-8',
          file: HABITAT_REF_INVALID_CHARACTERS,
          expected: problem('HABITAT_REF_INVALID_CHARACTERS', {
            items: ['fid 1']
          })
        },
        {
          title: 'a file missing habitat references on every layer',
          file: HABITAT_REF_MISSING_EVERY_LAYER,
          expected: problem('HABITAT_REF_MISSING', {
            several: true,
            items: ['fid 1', 'fid 4', 'fid 2']
          })
        }
      ]) {
        test(`${title} is refused, and nothing is saved`, async ({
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

          await expectProblems(errorFilePage, id, [expected])

          await projectSummaryPage.open(id)
          await expect(page).toHaveURL(noBaselineSummaryRedirectHref(id))
        })
      }

      // The table's two missing columns are one problem, naming the table.
      test('an Area Habitats Baseline table with missing columns is refused, naming the table', async ({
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

        await expectProblems(errorFilePage, id, [
          problem('GPKG_BASELINE_MISSING_COLUMN', {
            items: ['Area Habitats Baseline']
          })
        ])
      })

      // Its geometry type and its geometry column's type are two problems.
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

        await expectProblems(errorFilePage, id, [
          problem('GPKG_BASELINE_GEOMETRY_TYPE_NAME', {
            ref: 'Area Habitats Baseline',
            items: []
          }),
          problem('GPKG_BASELINE_COLUMN_SQLITE_TYPE', {
            items: ['Area Habitats Baseline']
          })
        ])
      })

      test('a file with no Area Habitats Baseline table is refused, naming the missing layer', async ({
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

        await expectProblems(errorFilePage, id, [
          problem('GPKG_MISSING_LAYER', { items: ['Area Habitats Baseline'] })
        ])
      })

      // The boundary crosses itself, so H001 falls partly outside it and the
      // parcels no longer cover it. H001's slivers are not shown beside it.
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

        await expectProblems(errorFilePage, id, [
          problem('REDLINE_INVALID_GEOMETRY', { items: [] }),
          problem('AREA_SUM_MISMATCH', { items: [] }),
          problem('AREA_PARCELS_OUTSIDE_REDLINE', { ref: 'H001', items: [] })
        ])
      })

      // Its only problem, linking back to the upload.
      test('a file with no red line boundary shows the "red line boundary is missing" problem', async ({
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

        await expectProblems(errorFilePage, id, [
          problem('NO_REDLINE', { items: [] })
        ])
        await errorFilePage.uploadNewFileLink.click()
        await expect(page).toHaveURL(new RegExp(uploadHref(id)))
      })

      // Its only problem: the template's checks refuse a second boundary
      // before any shape is read, as the legacy template's do (BMD-1172), so
      // the parcels falling short of its area are never reported. The
      // legacy test it matches is the only other journey proof of this
      // refusal.
      test('a file with two red line boundaries shows the "more than one red line boundary" problem', async ({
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

        await expectProblems(errorFilePage, id, [
          problem('GPKG_RLB_TOO_MANY_POLYGONS', { items: [] })
        ])
        await errorFilePage.uploadNewFileLink.click()
        await expect(page).toHaveURL(new RegExp(uploadHref(id)))
      })

      // The Back link is followed here, not only read: BMD-1110 AC8 says it
      // returns the user to the upload page. Every other drop-out test checks
      // its href.
      test('habitat parcels that do not cover the redline boundary are refused, and Back returns to the upload', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        uploadBaselineFilePage,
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

        await expectProblems(errorFilePage, id, [
          problem('AREA_SUM_MISMATCH', { items: [] })
        ])
        await errorFilePage.backLink.click()
        await expect(page).toHaveURL(new RegExp(`${uploadHref(id)}$`))
        await expect(uploadBaselineFilePage.heading).toBeVisible()
      })

      // The parcels also fall short of the boundary, but an eligibility
      // problem is shown alone.
      test('a redline boundary outside England is refused on its own, as a service eligibility problem', async ({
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

        await expectEligibility(
          errorFilePage,
          id,
          problem('REDLINE_OUTSIDE_ENGLAND', { items: [] })
        )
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

        await expectProblems(errorFilePage, id, [
          problem('AREA_PARCELS_INVALID_GEOMETRY', { ref: 'H002', items: [] }),
          problem('AREA_SUM_MISMATCH', { items: [] })
        ])
      })

      // The same fault with nothing else wrong: H002's outline crosses itself
      // in place, so the parcels still tile the red line boundary, and the
      // page shows the one problem naming the parcel.
      test('a self-intersecting parcel alone shows the one problem, naming it', async ({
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

        await expectProblems(errorFilePage, id, [
          problem('AREA_PARCELS_INVALID_GEOMETRY', { ref: 'H002', items: [] })
        ])
        await errorFilePage.uploadNewFileLink.click()
        await expect(page).toHaveURL(new RegExp(uploadHref(id)))
      })

      // A pair is two parcels, so worded for several, the pair as a bullet.
      test('overlapping parcels are refused, naming both, with the way back', async ({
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

        await expectProblems(errorFilePage, id, [
          problem('PARCEL_OVERLAPS', { ref: 'H002 and H003', items: [] }),
          problem('AREA_SUM_MISMATCH', { items: [] })
        ])
      })

      test('a parcel under 1 square metre is refused, naming the parcel', async ({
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

        await expectProblems(errorFilePage, id, [
          problem('AREA_PARCELS_TOO_SMALL', { ref: 'H002', items: [] }),
          problem('AREA_SUM_MISMATCH', { items: [] })
        ])
      })

      test('a parcel outside the redline boundary is named once, without its slivers', async ({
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

        await expectProblems(errorFilePage, id, [
          problem('AREA_PARCELS_OUTSIDE_REDLINE', { ref: 'H002', items: [] }),
          problem('AREA_SUM_MISMATCH', { items: [] })
        ])
        await expect(errorFilePage.main).not.toContainText(SLIVER)
      })

      // Sole journey witness for WATERCOURSES_OUTSIDE_REDLINE at the baseline
      // upload (BMD-1109). A ditch may lie 5 m outside the red line boundary,
      // and R002 ends 5.1 m outside it, with nothing else wrong. Backend
      // integration-tests/geometry-validate-baseline-layers.test.js and the
      // harness's upload check hold each watercourse type and distance; the
      // frontend's error-file/controller.test.js words the page from a made-up
      // error. Deleting this leaves nothing that shows these words from a
      // real file's refusal at the baseline upload.
      test('a ditch further outside the redline boundary than a ditch may lie is refused, naming it', async ({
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
          DITCH_OUTSIDE_OVER_LIMIT
        )

        await expectProblems(errorFilePage, id, [
          problem('WATERCOURSES_OUTSIDE_REDLINE', { ref: 'R002', items: [] })
        ])
      })

      // Two habitats, H001 and H002, are out of scope, listed below the
      // sentence that sends the user to the metric tool.
      test('a file with High/Very High distinctiveness habitats shows the service eligibility problem, listing them', async ({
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
          DISTINCTIVENESS_OUT_OF_SCOPE
        )

        await expectEligibility(
          errorFilePage,
          id,
          problem('HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE', {
            items: ['H001', 'H002']
          })
        )
      })

      // The same habitats with a second problem, a comment that is not valid
      // UTF-8: an eligibility problem is shown alone, so the comment is not.
      test('High/Very High distinctiveness habitats among other problems are shown alone', async ({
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

        await expectEligibility(
          errorFilePage,
          id,
          problem('HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE', {
            items: ['H001', 'H002']
          })
        )
        await expect(errorFilePage.main).not.toContainText(COMMENT_INVALID)
      })

      // The service does not accept irreplaceable habitats: a habitat marked
      // Yes, or a tree or woodland not marked No, is refused as a service
      // eligibility problem, which sends the user to the metric tool.
      for (const [what, fixture, habitat] of [
        ['an irreplaceable tree', IRREPLACEABLE_TREE, 'T025'],
        ['an irreplaceable area habitat', IRREPLACEABLE_AREA_HABITAT, 'H050'],
        [
          'a woodland whose Irreplaceable Habitat is blank',
          IRREPLACEABLE_AREA_HABITAT_BLANK,
          'H002'
        ]
      ]) {
        test(`${what} is refused as a service eligibility problem, naming it`, async ({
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

          await expectEligibility(
            errorFilePage,
            id,
            problem('IRREPLACEABLE_HABITAT', { items: [habitat] })
          )
        })
      }

      // The same woodland with a second problem, a comment that is not valid
      // UTF-8: an eligibility problem is shown alone, so the comment is not.
      test('an irreplaceable area habitat among other problems is shown alone, naming the habitat', async ({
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

        await expectEligibility(
          errorFilePage,
          id,
          problem('IRREPLACEABLE_HABITAT', { items: ['H002'] })
        )
        await expect(errorFilePage.main).not.toContainText(COMMENT_INVALID)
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
