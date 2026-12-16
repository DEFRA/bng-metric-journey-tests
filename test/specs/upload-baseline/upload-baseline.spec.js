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
import {
  expectStoredProjectUnchanged,
  readStoredUnits
} from '@utils/stored-project.js'
import { AREA_HABITATS } from '@utils/unit-type-labels.js'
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
  SMALL_SITE,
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
const DUPLICATE_REF = 'DUP-1'
// A baseline in the legacy Natural England template, kept to show the service
// refuses one.
const LEGACY_BASELINE_FILE = 'legacy-template/baseline.gpkg'
// A baseline hedgerow of the small site, and one of the parts it is split into
// post intervention.
const SMALL_SITE_HEDGEROW = 'HG005'
const SMALL_SITE_SPLIT_HEDGEROW = 'HG005a'
// Where the drop-out page's Back link and "upload a new file" go.
const uploadHref = (id) => `/projects/${id}/upload-baseline-file`
const SLIVER = 'a thin strip of land (a sliver)'
const COMMENT_INVALID =
  'Your file contains a comment which uses invalid characters.'

// A valid baseline.
const VALID_BASELINE_FILE = SMALL_SITE_BASELINE

// The file checks are in describeServiceTemplateChecks below, one harness
// corpus file to a check;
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

// The files the replacement uploads: a first baseline
// with a hedgerow the second lacks, a post-intervention file over it, and the
// second baseline.
const REPLACEMENT = {
  first: DEFAULT_SITE_BASELINE,
  firstOnlyHedgerow: 'HG010',
  postIntervention: DEFAULT_SITE,
  second: SMALL_SITE_BASELINE,
  secondHedgerows: ['HG001', 'HG005']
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
        // that upload replaces the baseline with the file's own.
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
// The failed replacement's files: a stored baseline and
// its hedgerows, then a file the baseline upload refuses, a hedgerow only the
// refused file has (so a write of it would show), and how the page says so. A
// BNG Service template file is read for its Baseline tables here, so its fault
// is in one: a vertical area habitat with no Area.
const FAILED_REPLACEMENT = {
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

// ─── Refused uploads ─────────────────────────────────────────────────────────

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

// The file checks, one corpus file to a check. Each problem's wording is the frontend's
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
    { tag: '@regression' },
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

      // The service takes only the BNG Service template. A file in the legacy
      // Natural England template is refused before anything in it is read,
      // and the page says how to convert it.
      test('a file in the legacy template is refused, saying to convert it, and nothing is saved', async ({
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
          LEGACY_BASELINE_FILE
        )

        await expectProblems(errorFilePage, id, [
          problem('LEGACY_TEMPLATE_NOT_ACCEPTED', { items: [] })
        ])

        await projectSummaryPage.open(id)
        await expect(page).toHaveURL(noBaselineSummaryRedirectHref(id))
      })

      // The same refusal over a project that already holds both documents,
      // which a baseline upload would replace. A refusal that cleared or
      // replaced them would still end on this page, so only the stored project
      // shows that nothing changed.
      test('a file in the legacy template is refused over a stored project, which keeps both its documents', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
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
        // The post-intervention upload stores both documents from one file.
        await uploadPostInterventionFileFlow.uploadFileAndWaitForSummary(
          id,
          SMALL_SITE
        )
        const before = await readStoredUnits(projectSummaryPage, id)

        await uploadBaselineFileFlow.uploadFile(id, LEGACY_BASELINE_FILE)
        await page.waitForURL('/error-file', { timeout: UPLOAD_TIMEOUT })
        await expectProblems(errorFilePage, id, [
          problem('LEGACY_TEMPLATE_NOT_ACCEPTED', { items: [] })
        ])

        await expectStoredProjectUnchanged(
          { page, projectSummaryPage, hedgerowsBaselinePage },
          id,
          {
            before,
            baselineRef: SMALL_SITE_HEDGEROW,
            piRef: SMALL_SITE_SPLIT_HEDGEROW
          }
        )
      })

      // One error for every habitat it applies to, listed by fid, and nothing from the file is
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
      // before any shape is read, so the parcels falling short of its area
      // are never reported.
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
  describeBaselineReplacement()
  describeFailedReplacement()
  describeNoPendingUpload()
  describeCrossUserAccess()
  describeFormatError()
  describeUploaderRejection()
  describeServiceTemplateChecks()
})
