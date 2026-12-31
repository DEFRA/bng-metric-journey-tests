import { test, expect } from '@fixtures'
import {
  STORAGE_STATE,
  NO_ROLE_STORAGE_STATE,
  NO_PROJECTS_STORAGE_STATE,
  skipInE2e,
  baseUrl
} from '@utils/env.js'
import { setupProject } from '@utils/project-helpers.js'
import { createProjectCache } from '@utils/shared-project.js'
import { CreateProjectFlow } from '@flows/project-management/create-project.flow.js'
import { UploadBaselineFileFlow } from '@flows/upload-baseline/upload-baseline-file.flow.js'
import { UploadPostInterventionFileFlow } from '@flows/upload-post-intervention/upload-post-intervention-file.flow.js'
import { ProjectDashboardPage } from '@pages/project-dashboard.page.js'
import {
  findPiRef,
  openPiTabFor,
  piPage,
  piPageUrl
} from '@utils/post-intervention-grid.js'
import { UNITS_TWO_DP_PATTERN } from '@pages/post-intervention-habitat-details.page.js'
import { TREE_SIZE_OPTION_TEXTS } from '@pages/baseline-habitat-details.page.js'
import {
  UNITS_DIFFERENCE_TOLERANCE,
  hectares,
  score,
  unitsTolerance
} from '@utils/grid-values.js'
import { buildPostInterventionOnlyProject } from '@utils/summary-projects.js'
import {
  AREA_CREATED_INCOMPLETE,
  AREA_ENHANCED_INCOMPLETE,
  AREA_TRADING_DEFICIT,
  CREATED_HEDGEROW_INCOMPLETE,
  DEFAULT_SITE,
  EVERY_ORANGE_FLAG,
  HEDGEROW_ENHANCEMENT_NOT_POSSIBLE,
  LONG_AND_PADDED_REFS,
  TRADING_ALL_MET,
  TREE_CREATED_NO_HABITAT_TYPE,
  TREE_SIZES,
  WATERCOURSE_ENCROACHMENT_REDUCED,
  WATERCOURSE_ENHANCED_CULVERT,
  WATERCOURSE_ENHANCEMENT_UNIT_LOSS
} from '@utils/service-template-files.js'
import { gridRefName } from '@utils/habitat-ref-display.js'
import {
  WATERCOURSE_UNIT_LOSS_ACTION,
  WATERCOURSE_UNIT_LOSS_ERROR,
  watercourseUnitLossActionLink
} from '@utils/habitat-error-texts.js'
import {
  FLAG1_TEXT,
  FLAG2_TEXT,
  FLAG3_TEXT,
  FLAG5_TEXT,
  FLAG6_TEXT,
  FLAG7_TEXT,
  FLAG8_TEXT,
  FLAG9_TEXT,
  FLAG10_TEXT,
  FLAG11_TEXT
} from '@utils/orange-flag-texts.js'
import { readTileUnits } from '@utils/tile-value.js'
import {
  STATUS_COMPLETE,
  STATUS_INCOMPLETE,
  TILE_TRADING_RULES
} from '@utils/unit-type-labels.js'
import { STATUS_MET, STATUS_NOT_MET } from '@utils/unit-type-tiles.js'
import {
  getCreatedAdvanceDifficultyProject,
  getDefaultSiteProject,
  getTradingAllMetProject,
  getTreeEnhancedSwitchedSettingProject,
  getWatercourseProposedEncroachmentBlankProject
} from '@utils/run-projects.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
const HTTP_BAD_REQUEST = 400
const HTTP_NOT_FOUND = 404
const HTTP_NOT_IMPLEMENTED = 501
const STUB_UUID = '00000000-0000-0000-0000-000000000000'
const VALID_UUID_V4 = 'aaaaaaaa-bbbb-4ccc-bddd-eeeeeeeeeeee'
// Test-timeout cap for this file: the first test to need a shared project
// pays its build (create + up to two uploads), which overruns the default
// 60s timeout.
const SHARED_BUILD_TEST_TIMEOUT = 180_000
const PROJECT_LABEL = 'PI habitat details test'
const RETAINED = 'Retained'
const CREATED = 'Created'
const ENHANCED = 'Enhanced'
const DETAILS_URL_PATTERN = /\/post-intervention-habitat-details/
const BASELINE_DETAILS_URL_PATTERN = /\/baseline-habitat-details/

const NATIVE_HEDGEROW_WITH_TREES = 'Native hedgerow with trees'
const STRATEGIC_SIGNIFICANCE_OPTIONS = [
  'Choose strategic significance',
  'High (1.15)',
  'Low (1)'
]
// BMD-1153. Saved on H2-7, which imports no comment.
const CREATED_AREA_COMMENT = 'Pond replaced by grassland.\n\nSee drawing LP-04.'
const TILE_ROUNDING = 0.011
const POST_INTERVENTION_TILE = 'On-site post-intervention'
const GRASSLAND_TYPES = [
  'Choose habitat type',
  'Bracken',
  'Modified grassland',
  'Other lowland acid grassland',
  'Other neutral grassland',
  'Upland acid grassland'
]
const AREA_CREATION_CONDITIONS = [
  'Choose target condition',
  'Good (3)',
  'Fairly Good (2.5)',
  'Moderate (2)',
  'Fairly Poor (1.5)',
  'Poor (1)'
]
const TIMING_YEARS = [
  ...Array.from({ length: 31 }, (_, year) => String(year)),
  '30+'
]
const INVALID_REF_SUMMARY = 'You have entered an invalid habitat reference.'
const INVALID_REF_INLINE = 'Enter a valid habitat reference.'
// The Retained reference input stops at 99 characters (BMD-1175).
const MAX_REF_LENGTH = '99'
const TIMING_CONFLICT_SUMMARY =
  'A habitat cannot be created both in advance and with a delay.'
const TIMING_CONFLICT_INLINE =
  'Either the advance or delay field must be set at zero.'
// BMD-1153. A Created habitat's own comment, labelled "Supporting
// information". The wording is interim (error-text.yaml).
const COMMENT_INVALID_SUMMARY =
  'The supporting information uses invalid characters.'
const COMMENT_INVALID_INLINE =
  'The supporting information can only use UTF-8 characters.'
const COMMENT_TOO_LONG_SUMMARY = 'The supporting information is too long.'
const COMMENT_TOO_LONG_INLINE =
  'Supporting information must be 999 characters or less.'
const MAX_COMMENT_LENGTH = 999
const CREATED_COMMENT_HINT =
  'Add any information that will help support your submission.'
const ENHANCED_AREA_BROAD_HABITATS = [
  'Choose broad habitat',
  'Coastal saltmarsh',
  'Cropland',
  'Grassland',
  'Heathland and shrub',
  'Intertidal hard structures',
  'Intertidal sediment',
  'Lakes',
  'Sparsely vegetated land',
  'Urban',
  'Woodland and forest'
]
const SCRUB_TYPES = [
  'Choose habitat type',
  'Blackthorn scrub',
  'Gorse scrub',
  'Hawthorn scrub',
  'Hazel scrub',
  'Mixed scrub',
  'Willow scrub'
]
const CREATED_LINEAR_HEDGEROW_TIME_TO_TARGET = 'Good - 20 years'
const CREATED_HEDGEROW_VALUES = {
  distinctiveness: 'Medium (4)',
  standardTime: CREATED_LINEAR_HEDGEROW_TIME_TO_TARGET,
  difficulty: 'Low',
  finalTime: '20 years (0.490)',
  applied: 'Low (×1)'
}
const HEDGEROW_CREATION_CONDITIONS = [
  'Choose target condition',
  'Good (3)',
  'Moderate (2)',
  'Poor (1)'
]
// BMD-1153. Saved with the edit above; WC3 imports no comment.
const CREATED_WATERCOURSE_COMMENT = 'Ditch re-cut along the old line.'
const WATERCOURSE_CREATION_TYPES = [
  'Choose habitat type',
  'Canals',
  'Culvert',
  'Ditches'
]
const WATERCOURSE_ENCROACHMENTS = [
  'Choose watercourse encroachment',
  'No Encroachment',
  'Minor',
  'Major',
  'N/A - Culvert'
]
const RIPARIAN_ENCROACHMENTS = [
  'Choose riparian encroachment',
  'Major/Major',
  'Major/Moderate',
  'Major/Minor',
  'Major/No Encroachment',
  'Moderate/Moderate',
  'Moderate/Minor',
  'Moderate/No Encroachment',
  'Minor/Minor',
  'Minor/No Encroachment',
  'No Encroachment/No Encroachment',
  'N/A - Culvert'
]
const STALE_TIME_TO_TARGET_TEXT = 'Baseline condition to target condition'

// UNITS_TWO_DP_PATTERN (imported above) pins BMD-608 AC1's 2-decimal-place
// rule. It is asserted separately from the grid Units cell comparison, which
// shares formatHabitatUnits and so cannot catch a change to the formatter
// itself. toHaveText normalises whitespace only for string matching, not
// regex, so the surrounding template whitespace is matched explicitly.

// BMD-1043 (frontend PR#352) removed the post-intervention habitat list; the
// unit-type post-intervention pages (`@utils/post-intervention-grid.js`) are
// where features are listed and where the details page's Back link leads.

function detailsUrl({ projectId, featureId } = {}) {
  const params = new URLSearchParams()
  if (projectId !== undefined) {
    params.set('projectId', projectId)
  }
  if (featureId !== undefined) {
    params.set('featureId', featureId)
  }
  return `/post-intervention-habitat-details?${params.toString()}`
}

// A URL's path and query parameters, in name order: two links to one page
// can list the same parameters in a different order.
function pageAndParams(url) {
  const { pathname, searchParams } = new URL(url, baseUrl)
  return {
    pathname,
    params: [...searchParams.entries()].sort(([a], [b]) => a.localeCompare(b))
  }
}

// "View baseline details" names the post-intervention page it is on in the
// baseline page's returnUrl, and the baseline page's Back and Cancel go there
// (BMD-962). That page's own query is kept whole, so a page opened from a grid
// keeps the returnUrl that its own Back uses: `piUrl`, the page the link was
// followed from, is compared whole, its own returnUrl included.
//
// Back and Cancel are the same computed value, rendered twice on one page, so
// asserting the href string alone proves nothing about which link carries it.
// Each link is therefore clicked here in turn. The frontend's
// baseline-habitat-details/controller-return.test.js reads the two links
// separately too.
async function expectReturnLinksToPiDetails(
  page,
  baselineHabitatDetailsPage,
  postInterventionHabitatDetailsPage,
  { projectId, featureId, heading, piUrl }
) {
  const expectedHref = new URL(page.url()).searchParams.get('returnUrl')
  const named = new URL(expectedHref, baseUrl)
  expect(named.pathname).toBe('/post-intervention-habitat-details')
  expect(named.searchParams.get('featureId')).toBe(featureId)
  expect(named.searchParams.get('projectId')).toBe(projectId)
  expect(pageAndParams(named)).toEqual(pageAndParams(piUrl))
  const expectedUrl = named.toString()
  const piHeading = page.getByRole('heading', { name: heading, exact: true })

  await expect(baselineHabitatDetailsPage.backLink).toHaveAttribute(
    'href',
    expectedHref
  )
  await expect(baselineHabitatDetailsPage.cancelLink).toHaveAttribute(
    'href',
    expectedHref
  )

  // Cancel.
  await baselineHabitatDetailsPage.cancelLink.click()
  await expect(page).toHaveURL(expectedUrl)
  await expect(piHeading).toBeVisible()

  // Re-enter by clicking "View baseline details" again, as the user does.
  await postInterventionHabitatDetailsPage.viewBaselineLink.click()
  await expect(page).toHaveURL(BASELINE_DETAILS_URL_PATTERN)

  // Back.
  await baselineHabitatDetailsPage.backLink.click()
  await expect(page).toHaveURL(expectedUrl)
  await expect(piHeading).toBeVisible()
}

// Arrive at a feature's details page the way the user does: click its Ref
// link in the post-intervention grid rather than deep-linking.
async function openPiFeatureDetails(page, projectId, type, ref) {
  const { unitPage, label } = await openPiTabFor(page, projectId, type, ref)
  await unitPage.refLink(label, ref).click()
}

// Ref link → featureId and the row's Units cell, harvested from the grid.
async function harvestPiFeature(page, projectId, type, ref) {
  const { unitPage, label } = await openPiTabFor(page, projectId, type, ref)
  const href = await unitPage.refLink(label, ref).getAttribute('href')
  const unitsIndex = await unitPage.columnIndex(label, 'Units')
  const units = await unitPage
    .featureRows(label)
    .filter({ has: page.getByRole('link', { name: ref, exact: true }) })
    .locator('td')
    .nth(unitsIndex)
    .innerText()
  return {
    featureId: new URL(href, baseUrl).searchParams.get('featureId'),
    units: units.trim()
  }
}

async function featureIdByRef(page, projectId, type, ref) {
  return (await harvestPiFeature(page, projectId, type, ref)).featureId
}

async function unitsByRef(page, projectId, type, ref) {
  return (await harvestPiFeature(page, projectId, type, ref)).units
}

// Back from a details page lands on the feature type's post-intervention
// page (BMD-1043; it was the habitat list's tab anchor).
async function expectOnPiPage(page, projectId, type) {
  await expect(page).toHaveURL(piPageUrl(projectId, type))
  await expect(piPage(page, type).heading).toBeVisible()
}

// Create a project in its own context, upload the given fixture(s), and
// harvest whatever the read-only tests need while the page is alive. Each
// fixture combination is uploaded once per worker and shared by its
// read-only tests (memoised below) — per-test uploads are what overloads the
// shared CDP uploader in e2e.
async function buildProject(browser, { baselineFile, piFile }, harvest) {
  const context = await browser.newContext({ storageState: STORAGE_STATE })
  const page = await context.newPage()
  try {
    const { id, name } = await setupProject(
      new CreateProjectFlow(page),
      new ProjectDashboardPage(page),
      PROJECT_LABEL
    )
    if (baselineFile) {
      // The project is baseline-only at this point, so the upload lands on the
      // project summary; the PI upload below is what changes that.
      await new UploadBaselineFileFlow(page).uploadFileAndWaitForSummary(
        id,
        baselineFile
      )
    }
    await new UploadPostInterventionFileFlow(page).uploadFileAndWaitForSummary(
      id,
      piFile
    )
    const harvested = await harvest(page, id)
    return { id, name, ...harvested }
  } finally {
    await context.close()
  }
}

// Memoised per worker (createProjectCache): the file runs in one worker (see
// the mode 'default' configure below), so each project is built exactly once.
const getOrBuildProject = createProjectCache()

function getSharedProject(browser, key, files, harvest) {
  return getOrBuildProject(key, () => buildProject(browser, files, harvest))
}

// The hedgerow post-intervention tile, read from the page already open.
function hedgerowPostInterventionUnits(page) {
  return piPage(page, 'hedgerow').tileUnits(POST_INTERVENTION_TILE)
}

// Opens the hedgerow post-intervention page on the tab holding `ref`, and
// returns that row's cells keyed by column heading.
async function hedgerowRowByRef(page, projectId, ref) {
  const { unitPage, label } = await openPiTabFor(
    page,
    projectId,
    'hedgerow',
    ref
  )
  return unitPage.rowByRef(label, ref)
}

const HEDGEROW_CREATION_OPTIONS = [
  'Choose habitat type',
  'Ecologically valuable line of trees',
  'Ecologically valuable line of trees - associated with bank or ditch',
  'Line of trees',
  'Line of trees - associated with bank or ditch',
  'Native hedgerow',
  'Native hedgerow - associated with bank or ditch',
  NATIVE_HEDGEROW_WITH_TREES,
  'Non-native and ornamental hedgerow',
  'Species-rich native hedgerow'
]

async function expectCreatedHedgerowSelections(
  details,
  { habitatType, condition, significance }
) {
  await expect(details.habitatTypeSelect).toHaveValue(habitatType)
  await expect(details.targetConditionSelect).toHaveValue(condition)
  await expect(details.strategicSignificanceSelect).toHaveValue(significance)
  await expect(details.advanceYearsSelect).toHaveValue('0')
  await expect(details.delayYearsSelect).toHaveValue('0')
  await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
    HEDGEROW_CREATION_OPTIONS
  )
  await expect(details.targetConditionSelect.getByRole('option')).toHaveText([
    'Choose target condition',
    'Good (3)',
    'Moderate (2)',
    'Poor (1)'
  ])
}

const CREATED_AREA_SELECTS = {
  broad: 'broadHabitatSelect',
  type: 'habitatTypeSelect',
  significance: 'strategicSignificanceSelect',
  condition: 'targetConditionSelect',
  advance: 'advanceYearsSelect',
  delay: 'delayYearsSelect',
  // Created watercourses only (BMD-1050).
  watercourse: 'watercourseEncroachmentSelect',
  riparian: 'riparianEncroachmentSelect'
}

async function expectCreatedAreaSelections(details, expected) {
  for (const [name, value] of Object.entries(expected)) {
    await expect(details[CREATED_AREA_SELECTS[name]], name).toHaveValue(value)
  }
}

async function expectCreatedAreaValues(details, expected, options = {}) {
  for (const [name, value] of Object.entries(expected)) {
    await expect(details.createdFormValue(name, options), name).toHaveText(
      value
    )
  }
}

// An Enhanced form's values sit after its "View baseline details" link.
async function expectEnhancedFormValues(details, expected) {
  await expectCreatedAreaValues(details, expected, { baselineLink: true })
}

// BMD-1273: the Standard difficulty and Applied difficulty multiplier rows.
async function expectDifficultyRows(details, standard, applied) {
  await expect(details.lockedValue(STANDARD_DIFFICULTY)).toHaveText(standard)
  await expect(details.lockedValue(APPLIED_DIFFICULTY)).toHaveText(applied)
}

// The area post-intervention tile, read from the page already open.
function areaPostInterventionUnits(page) {
  return readTileUnits(
    piPage(page, 'area').unitSection(),
    POST_INTERVENTION_TILE
  )
}

// Opens the area post-intervention page on the tab holding `ref`, and returns
// that row's cells keyed by column heading.
async function areaRowByRef(page, projectId, ref) {
  const { unitPage, label } = await openPiTabFor(page, projectId, 'area', ref)
  return unitPage.rowByRef(label, ref)
}

// BMD-1129. A Created tree's grid row, and the Created tab's size and units
// totals as numbers, from the area post-intervention page.
async function createdTreeRowAndTotals(page, projectId, ref) {
  const { unitPage, label } = await openPiTabFor(page, projectId, 'area', ref)
  const total = async (heading) =>
    (await unitPage.totalsCell(label, heading)).innerText()
  return {
    row: await unitPage.rowByRef(label, ref),
    sizeTotal: hectares((await total('Size')).trim()),
    unitsTotal: Number((await total('Units')).trim())
  }
}

// BMD-1129. What a Created tree's page shows that a new size class changes
// only once saved: its size, units and the values derived from its type.
async function createdTreeValues(details) {
  const values = {}
  for (const label of CREATED_TREE_SAVED_VALUE_LABELS) {
    values[label] = await details.lockedValue(label).innerText()
  }
  values.units = await details.habitatUnitsText()
  return values
}

// A Created tree's units: its size times its distinctiveness, target
// condition, strategic significance, final time to target and applied
// difficulty multipliers, read from its grid row (BMD-1273: the Standard
// difficulty column shows the standard band alone).
function createdTreeUnits(row) {
  return (
    hectares(row.Size) *
    score(row.Distinctiveness) *
    score(row['Target condition']) *
    score(row['Strategic significance']) *
    score(row['Final time to target']) *
    score(row['Applied difficulty'])
  )
}

// BMD-1180. Opens a Retained habitat from its grid, types `typed` into the
// reference and saves.
async function saveRetainedRef(page, details, { projectId, type, ref, typed }) {
  await openPiFeatureDetails(page, projectId, type, ref)
  await details.habitatReferenceInput.fill(typed)
  await details.saveButton.click()
}

// The watercourse post-intervention tile, read from the page already open.
function watercoursePostInterventionUnits(page) {
  return piPage(page, 'watercourse').tileUnits(POST_INTERVENTION_TILE)
}

// Opens the watercourse post-intervention page on the tab holding `ref`, and
// returns that row's cells keyed by column heading.
async function watercourseRowByRef(page, projectId, ref) {
  const { unitPage, label } = await openPiTabFor(
    page,
    projectId,
    'watercourse',
    ref
  )
  return unitPage.rowByRef(label, ref)
}

// ─── BNG Service template features (BMD-1088) ──────────────────────────────
//
// The default site's features. A BNG Service template feature names its
// parent, so "View baseline details" on a Retained or Enhanced feature, a
// tree's included, follows the parent, whatever the feature's own ref: HG018
// is split into a Retained HG018a and a Created HG018b. A Created feature
// links to nothing, though it names its parent (V003, HG018b, H014, the
// degraded HG017 and R004), and nor does a feature with no parent.
const SERVICE_TEMPLATE_RETAINED_AREA = {
  ref: 'H002',
  habitatType: 'Other woodland; broadleaved'
}
// An Enhanced vertical area habitat: vertical pages are read-only.
const SERVICE_TEMPLATE_ENHANCED_VERTICAL_REF = 'V002'
const SERVICE_TEMPLATE_BASELINE_LINKS = [
  { type: 'area', ref: 'H002', parentHeading: 'Habitat H002' },
  { type: 'area', ref: 'V001', parentHeading: 'Habitat V001' },
  { type: 'area', ref: 'T010', parentHeading: 'Habitat T010' },
  { type: 'area', ref: 'T001', parentHeading: 'Habitat T001' },
  { type: 'hedgerow', ref: 'HG018a', parentHeading: 'Hedgerow HG018' },
  { type: 'watercourse', ref: 'R006', parentHeading: 'Watercourse R006' }
]
const SERVICE_TEMPLATE_UNLINKED = [
  { type: 'area', ref: 'V003' },
  { type: 'area', ref: 'H014' },
  { type: 'hedgerow', ref: 'HG018b' },
  { type: 'hedgerow', ref: 'HG017' },
  { type: 'watercourse', ref: 'R004' },
  { type: 'hedgerow', ref: 'HG008' },
  { type: 'watercourse', ref: 'R003' },
  { type: 'area', ref: 'T005' }
]
// A Retained feature's page shows its parent's comment, not its own: HG010's
// own is "Gaps planted up" and T010's "Guarded and staked".
const SERVICE_TEMPLATE_RETAINED_COMMENTS = [
  { type: 'hedgerow', ref: 'HG010', comment: 'Cut annually' },
  { type: 'area', ref: 'T010', comment: 'Ivy on the trunk' },
  { type: 'area', ref: 'H002', comment: 'No data' }
]

// ─── BNG Service template: area habitats and trees ──────────────────────────
//
// The default site's area habitats and trees the area habitat and tree tests
// read. The values are what the pages show for each
// feature as the backend imports it, and the units the backend's for each
// save, replayed through its PUT route's payload schema, edit check and
// applyFeatureUpdate.
//
// H002, a Retained woodland.
const SERVICE_TEMPLATE_RETAINED_AREA_SIZE = '1.571560845'
const SERVICE_TEMPLATE_RETAINED_AREA_UNITS = '15.72'
// H014: its parent, a Tall forbs in Good condition, lost and Blackthorn scrub
// created on its land. It names its parent, so its standard time to target names the parent's condition; as a Created
// habitat its form has no "View baseline details" link.
const SERVICE_TEMPLATE_CREATED_AREA = {
  ref: 'H014',
  units: '8.20',
  comment: 'Managed under the landscape plan'
}
const SERVICE_TEMPLATE_CREATED_AREA_SELECTIONS = {
  broad: 'Heathland and shrub',
  type: 'Blackthorn scrub',
  significance: 'High',
  condition: 'Fairly Poor',
  advance: '0',
  delay: '0'
}
const SERVICE_TEMPLATE_CREATED_AREA_VALUES = {
  intervention: CREATED,
  size: '1.322519633',
  distinctiveness: 'Medium (4)',
  standardTime: 'Good to Fairly Poor - 3 years',
  difficulty: 'Low',
  finalTime: '3 years (0.899)',
  applied: 'Low (×1)'
}
const HEATHLAND_TYPES = [
  'Choose habitat type',
  'Blackthorn scrub',
  'Bramble scrub',
  'Gorse scrub',
  'Hawthorn scrub',
  'Hazel scrub',
  'Mixed scrub',
  'Other sea buckthorn scrub',
  'Rhododendron scrub',
  'Willow scrub'
]
// H001, an Other lowland acid grassland (Medium) enhanced from Fairly Poor to
// Moderate: only grassland of its distinctiveness or above enhances it.
const SERVICE_TEMPLATE_ENHANCED_AREA = { ref: 'H001', units: '13.61' }
const SERVICE_TEMPLATE_ENHANCED_AREA_SELECTIONS = {
  broad: 'Grassland',
  type: 'Other lowland acid grassland',
  significance: 'High',
  condition: 'Moderate',
  advance: '0',
  delay: '0'
}
const SERVICE_TEMPLATE_ENHANCED_AREA_VALUES = {
  intervention: ENHANCED,
  size: '1.577672158',
  distinctiveness: 'Medium (4)',
  standardTime: 'Fairly Poor to Moderate - 8 years',
  difficulty: 'Low',
  finalTime: '8 years (0.752)',
  applied: 'Low (×1)'
}
const ENHANCED_ACID_GRASSLAND_TYPES = [
  'Choose habitat type',
  'Other lowland acid grassland',
  'Other neutral grassland',
  'Upland acid grassland'
]
// The target conditions that improve on Fairly Poor, and on Moderate.
const ABOVE_FAIRLY_POOR_CONDITIONS = [
  'Choose target condition',
  'Good (3)',
  'Fairly Good (2.5)',
  'Moderate (2)'
]
const ABOVE_MODERATE_CONDITIONS = ABOVE_FAIRLY_POOR_CONDITIONS.slice(0, -1)
// H006, an Intensive green roof (Low) enhanced from Fairly Poor to Moderate:
// a Low baseline is enhanced by habitats of every broad habitat above.
const SERVICE_TEMPLATE_ENHANCED_LOW_AREA = { ref: 'H006', units: '5.88' }
const ENHANCED_URBAN_TYPES = [
  'Choose habitat type',
  'Allotments',
  'Bare ground',
  'Biodiverse green roof',
  'Bioswale',
  'Cemeteries and churchyards',
  'Facade-bound green wall',
  'Ground based green wall',
  'Intensive green roof',
  'Rain garden',
  'Sustainable drainage system',
  'Vacant or derelict land'
]
// T010, a Retained very large rural tree, whose page shows its parent's
// comment.
const SERVICE_TEMPLATE_RETAINED_TREE = {
  ref: 'T010',
  comment: 'Ivy on the trunk'
}
// The saves, each on its own feature of a copy of the default site:
//
// - H011, a Created ornamental lake (4.5144 units), saved as Other neutral
//   grassland in Good condition, Low, with a 2-year delay: its parent is a
//   woodland, so it is no habitat that gets worse. 1.40516454 ha x 4 x 3 x 1
//   x 0.6521203607 x 1;
// - H015, a Created Scot's pine woodland (3.6941), saved with no target
//   condition;
// - H024, an Other coniferous woodland enhanced from Fairly Poor (4.0577),
//   saved as Other woodland; mixed in Moderate condition, High, with a 2-year
//   delay on its 15-year enhancement;
// - H050 renamed, and H029 renamed onto H002's reference;
// - T005, a Created tree, given a new comment.
const SERVICE_TEMPLATE_CREATED_SAVE = {
  ref: 'H011',
  before: 4.5144,
  after: 10.996
}
const SERVICE_TEMPLATE_CREATED_CLEARED = {
  ref: 'H015',
  before: 3.6941,
  selections: {
    broad: 'Woodland and forest',
    type: "Other Scot's pine woodland",
    significance: 'High',
    condition: 'Good',
    advance: '0',
    delay: '0'
  }
}
const SERVICE_TEMPLATE_ENHANCED_SAVE = {
  ref: 'H024',
  before: 4.0577,
  after: 7.3446
}
const SERVICE_TEMPLATE_RENAMED_RETAINED_AREA = 'H050'
const SERVICE_TEMPLATE_DUPLICATE_REF = { ref: 'H029', typed: 'H002' }
const SERVICE_TEMPLATE_CREATED_TREE = {
  ref: 'T005',
  comment: 'Delayed: work starts 30 or more years after the losses',
  finalTime: '30+ years (0.320)'
}
// BMD-1211: a tree's broad habitat is fixed as Individual trees. The default
// site's Created tree T005 (Urban tree) is offered both tree habitat types,
// and so is its Enhanced tree T001 (Urban tree), which the Metric lets switch
// between them (BMD-1243). BMD-1129: T005 was planted
// Large, so its Tree size dropdown shows it; T001's baseline tree is Small,
// shown as text, as an Enhanced tree keeps its baseline size.
const INDIVIDUAL_TREES = 'Individual trees'
const RURAL_TREE = 'Rural tree'
const URBAN_TREE = 'Urban tree'
const TREE_HABITAT_TYPES = [RURAL_TREE, URBAN_TREE]
// A read-only Tree size: the bare size class, or the size class with its area
// per tree in brackets ("Small (0.0041)"), as frontend PR#630 (BMD-1117) shows
// it. A PO ruling on BMD-1117 asked for the brackets on the baseline page;
// whether they hold on the post-intervention page (BMD-1129) is unconfirmed.
// FIXME(BMD-1117): once confirmed, expect only the confirmed form.
function readOnlyTreeSize(size) {
  return new RegExp(String.raw`^${size}(?: \(\d+\.\d+\))?$`)
}
const SERVICE_TEMPLATE_FIXED_BROAD_TREES = [
  {
    ref: 'T005',
    habitatTypes: TREE_HABITAT_TYPES,
    treeSize: 'Large',
    sizeEditable: true
  },
  {
    ref: 'T001',
    habitatTypes: TREE_HABITAT_TYPES,
    treeSize: 'Small',
    sizeEditable: false
  }
]
// T005 saved as a Rural tree in Poor condition: Medium (4), High (1.15), its
// 30-year delay kept.
const SERVICE_TEMPLATE_RURAL_TREE_SAVE = {
  ref: 'T005',
  condition: 'Poor',
  units: '0.05'
}
// BMD-1243: the default site's Enhanced tree T001, a Small Urban tree enhanced
// from Poor to Good, switched to a Rural tree. Urban and rural trees are
// priced alike, so its units stay as they are, and move to the Rural tree
// line of the trading summary.
const SERVICE_TEMPLATE_ENHANCED_TREE_SWITCH = {
  ref: 'T001',
  treeSize: 'Small',
  condition: 'Good'
}
// BMD-1243: tree-enhanced-switched-setting.gpkg, the default site with its
// two Small Enhanced trees each switched to the other setting.
const SERVICE_TEMPLATE_SWITCHED_TREES = [
  { ref: 'T001', baseline: URBAN_TREE, enhanced: RURAL_TREE },
  { ref: 'T006', baseline: RURAL_TREE, enhanced: URBAN_TREE }
]
const SMALL_TREE_SIZE = '0.0041ha'
// Its Medium trading summary's tree lines: the default site's Rural tree
// -0.39 and Urban tree -0.54, with T006's units moved to the Urban tree line
// and T001's to the Rural tree line. The total stays the default site's.
const SWITCHED_TREE_LINES = [
  [RURAL_TREE, '-0.41'],
  [URBAN_TREE, '-0.53'],
  ['Total broad habitat change', '-0.93']
]
// BMD-1273: the two difficulty rows, by label.
const STANDARD_DIFFICULTY = 'Standard difficulty'
const APPLIED_DIFFICULTY = 'Applied difficulty multiplier'
// The final time to target's label: an edit form names its multiplier.
const FINAL_TIME_EDIT = 'Final time to target condition (multiplier)'
const FINAL_TIME_READ_ONLY = 'Final time to target condition'
// created-advance-difficulty.gpkg's H002, as the Natural England metric
// workbook prices it (created-advance-difficulty.xlsx, A-2 Y12: 78.2176).
const ADVANCE_DIFFICULTY_H002_UNITS = '78.22'
// What the page shows for a value it cannot work out, such as a Created
// tree's size and units with no size class (BMD-1129 AC2).
const NO_DATA = 'No data'
// BMD-1129: the read-only values on a Created tree's page that its size
// class feeds, or that must stay put when only its size class changes.
const CREATED_TREE_SAVED_VALUE_LABELS = [
  'Size (hectares)',
  'Distinctiveness (multiplier)',
  'Standard time to target condition',
  'Standard difficulty',
  'Final time to target condition (multiplier)',
  'Applied difficulty multiplier'
]
// H005 in AREA_CREATED_INCOMPLETE: Allotments, High, created over a
// Biodiverse green roof, with no target condition or timing. Saved in Good
// condition with no timing: 1.498784835 ha x 2 x 3 x 1.15 x 0.965 x 1.
const SERVICE_TEMPLATE_INCOMPLETE_CREATED_AREA = {
  ref: 'H005',
  completedUnits: 9.9797
}
// H004 in AREA_ENHANCED_INCOMPLETE: an Other neutral grassland enhanced from
// Moderate, its type kept and its target condition and strategic
// significance left blank.
const SERVICE_TEMPLATE_INCOMPLETE_ENHANCED_AREA = 'H004'
// In LONG_AND_PADDED_REFS, both stages: H034 spelt '   H034   ', H029
// renamed with letters outside ASCII, and H050 renamed to a ref at the
// 99-character limit. The grids cut the last two.
const SERVICE_TEMPLATE_PADDED_REF = 'H034'
const SERVICE_TEMPLATE_NON_ASCII_REF = 'Étang-du-Moulin-Ælfrīc'
const SERVICE_TEMPLATE_LONGEST_REF = 'H050-'.padEnd(Number(MAX_REF_LENGTH), 'x')

// A feature's id, read from its grid in the creator's own session: for a
// test whose page has no session, or another user's.
async function creatorFeatureId(browser, projectId, type, ref) {
  const context = await browser.newContext({
    storageState: STORAGE_STATE,
    baseURL: baseUrl
  })
  try {
    return await featureIdByRef(await context.newPage(), projectId, type, ref)
  } finally {
    await context.close()
  }
}

// BMD-1088: an edit on each BNG Service template edit form, the default site's
// Created and Enhanced area habitat, hedgerow, watercourse and tree. Each
// changes the strategic significance alone, which every form offers and no
// lineage rule constrains, so the units move by the High multiplier (1.15)
// and nothing else. The units are the backend's for the same save, replayed
// through its PUT route's own payload schema, edit check and
// applyFeatureUpdate. A tree counts towards the area habitats tile.
const SERVICE_TEMPLATE_SIGNIFICANCE_EDITS = [
  {
    type: 'area',
    ref: 'H014',
    feature: 'area habitat',
    category: CREATED,
    from: 'High',
    to: 'Low',
    before: 8.2004,
    after: 7.1308
  },
  {
    type: 'area',
    ref: 'H006',
    feature: 'area habitat',
    category: ENHANCED,
    from: 'Low',
    to: 'High',
    before: 5.8793,
    after: 6.7612
  },
  {
    type: 'hedgerow',
    ref: 'HG009',
    feature: 'hedgerow',
    category: CREATED,
    from: 'Low',
    to: 'High',
    before: 0.5285,
    after: 0.6077
  },
  {
    type: 'hedgerow',
    ref: 'HG005',
    feature: 'hedgerow',
    category: ENHANCED,
    from: 'Low',
    to: 'High',
    before: 5.4028,
    after: 6.2132
  },
  {
    type: 'watercourse',
    ref: 'R004',
    feature: 'watercourse',
    category: CREATED,
    from: 'Low',
    to: 'High',
    before: 0.5244,
    after: 0.6031
  },
  {
    type: 'watercourse',
    ref: 'R006',
    feature: 'watercourse',
    category: ENHANCED,
    from: 'Low',
    to: 'High',
    before: 0.6945,
    after: 0.7987
  },
  {
    type: 'area',
    ref: 'T005',
    feature: 'tree',
    category: CREATED,
    from: 'High',
    to: 'Low',
    before: 0.1615,
    after: 0.1405
  },
  {
    type: 'area',
    ref: 'T013',
    feature: 'tree',
    category: ENHANCED,
    from: 'Low',
    to: 'High',
    before: 0.1068,
    after: 0.1228
  }
]
const SIGNIFICANCE_DISPLAY = { Low: 'Low (1)', High: 'High (1.15)' }

// A unit type's post-intervention tile, read from the page already open.
function piTileUnits(page, type) {
  return type === 'area'
    ? areaPostInterventionUnits(page)
    : piPage(page, type).tileUnits(POST_INTERVENTION_TILE)
}

// The page heading: the ref, after the feature type on most pages ("Habitat
// H002"), alone on a vertical area habitat's or an edit page ("V001").
const piDetailsHeading = (page, ref) =>
  page.getByRole('heading', { level: 1, name: new RegExp(`(^| )${ref}$`) })

// ─── BNG Service template: hedgerows and watercourses (BMD-1088) ────────────
//
// The default site's linear features, as its import prices them. HG015 is
// created with no parent, so its time to target names the target alone;
// HG018b is the part of HG018 that gets worse, recorded as lost and created
// again in a lower condition, so it names the transition from its parent but,
// being Created, links to no baseline (BMD-1218). R004's encroachment alone
// increases, with 10 years created in advance; R005's condition gets worse
// with neither advance nor delay, which BMD-1207 saves as 0 years, so it is
// priced and Complete. R006 is Enhanced, re-meandered onto a longer route.
// Every value below is the backend's and the frontend's for the same feature,
// read from their code.
const ST_RETAINED_HEDGEROW_REF = 'HG010'
const ST_RETAINED_WATERCOURSE_REF = 'R007'
const ST_CREATED_HEDGEROW_REF = 'HG015'
const ST_CREATED_HEDGEROW_UNITS = '2.06'
const ST_CREATED_HEDGEROW_SELECTIONS = {
  type: NATIVE_HEDGEROW_WITH_TREES,
  significance: 'Low',
  condition: 'Good',
  advance: '0',
  delay: '0'
}
// A Native hedgerow with trees, Good, over 20 years.
const ST_CREATED_HEDGEROW_VALUES = CREATED_HEDGEROW_VALUES
// 0.3500455 km x 4 x 3 x 1 x 0.4903952635 x 1
const ST_CREATED_HEDGEROW_EXACT_UNITS = 2.0599
const ST_WORSE_HEDGEROW_REF = 'HG018b'
const ST_CREATED_WATERCOURSE_REF = 'R004'
const ST_CREATED_WATERCOURSE_UNITS = '0.52'
const ST_CREATED_WATERCOURSE_SELECTIONS = {
  type: 'Ditches',
  significance: 'Low',
  condition: 'Fairly Poor',
  watercourse: 'Minor',
  riparian: 'Major/Minor',
  advance: '10',
  delay: '0'
}
// Its 10 years in advance outrun its 2 years to target.
const ST_CREATED_WATERCOURSE_VALUES = {
  distinctiveness: 'Medium (4)',
  standardTime: 'Fairly Poor to Fairly Poor - 2 years',
  difficulty: 'Medium',
  finalTime: '0 years (1.000)',
  applied: 'Low (×1)'
}
// 0.1300647 km x 4 x 1.5 x 1 x 1 x 1 x 0.8 x 0.84
const ST_CREATED_WATERCOURSE_EXACT_UNITS = 0.5244
const ST_NO_PARENT_WATERCOURSE_REF = 'R003'
const ST_BLANK_TIMING_WATERCOURSE_REF = 'R005'
const ST_BLANK_TIMING_WATERCOURSE_UNITS = '0.17'
const ST_ENHANCED_WATERCOURSE_REF = 'R006'
// Trading-all-met's HG002, a Native hedgerow enhanced from Poor to Good: a
// complete Enhanced hedgerow whose baseline can become another type (the
// Metric's G-6 moves), which none of the default site's can.
const ST_ENHANCED_HEDGEROW_REF = 'HG002'
const ST_ENHANCED_HEDGEROW_UNITS = '1.78'
const ST_ENHANCED_HEDGEROW_EXACT_UNITS = 1.7838
const ST_ENHANCED_HEDGEROW_SELECTIONS = {
  type: 'Native hedgerow',
  significance: 'Low',
  condition: 'Good',
  advance: '0',
  delay: '0'
}
const ST_ENHANCED_HEDGEROW_VALUES = {
  distinctiveness: 'Low (2)',
  standardTime: 'Poor to Good - 5 years',
  difficulty: 'Low',
  finalTime: '5 years (0.837)',
  applied: 'Low (×1)'
}
const ST_ENHANCED_HEDGEROW_TYPES = [
  'Choose habitat type',
  'Native hedgerow',
  'Native hedgerow - associated with bank or ditch',
  NATIVE_HEDGEROW_WITH_TREES,
  'Species-rich native hedgerow'
]
// The default site's HG013, Enhanced from Moderate to Good at High
// significance: 0.3333874 km x 4 x (2 + (3 - 2) x 0.8671800006) x 1.15
const ST_HIGH_ENHANCED_HEDGEROW_REF = 'HG013'
const ST_HIGH_ENHANCED_HEDGEROW_EXACT_UNITS = 4.3971
const WATERCOURSE_ENHANCED_CONDITIONS = [
  'Choose target condition',
  'Good (3)',
  'Fairly Good (2.5)',
  'Moderate (2)'
]
const ST_ENHANCED_WATERCOURSE_TYPES = ['Choose habitat type', 'Canals']
// BMD-1047. R001 of the Culvert file, a Culvert (Low, Poor) enhanced to
// Ditches Moderate: a Low baseline can become any Medium watercourse at any
// condition, over a fixed 10 years.
const ST_CULVERT_WATERCOURSE_REF = 'R001'
const ST_CULVERT_WATERCOURSE_TYPES = [
  'Choose habitat type',
  'Canals',
  'Ditches'
]
const ST_CULVERT_WATERCOURSE_SELECTIONS = {
  type: 'Ditches',
  significance: 'Low',
  condition: 'Moderate',
  watercourse: 'No Encroachment',
  riparian: 'No Encroachment/No Encroachment',
  advance: '0',
  delay: '0'
}
const ST_CULVERT_WATERCOURSE_VALUES = {
  distinctiveness: 'Medium (4)',
  standardTime: 'Poor to Moderate - 10 years',
  difficulty: 'Low',
  finalTime: '10 years (0.700)',
  applied: 'Low (×1)'
}

// A unit type's row for `ref`, from its post-intervention page.
async function piRowByRef(page, projectId, type, ref) {
  const { unitPage, label } = await openPiTabFor(page, projectId, type, ref)
  return unitPage.rowByRef(label, ref)
}

// A Retained BNG Service template row is renamed alone: it names its parent,
// so the link to it survives, and the parent keeps its own reference. `typed`
// is what goes in the box, when it is not `newRef` itself, such as `newRef`
// padded with spaces the save trims.
async function expectServiceTemplateRetainedRename(
  page,
  details,
  { projectId, type, ref, newRef, typed = newRef }
) {
  const before = await piRowByRef(page, projectId, type, ref)
  const totalBefore = await piTileUnits(page, type)
  await openPiFeatureDetails(page, projectId, type, ref)
  const baselineHref = await details.viewBaselineLink.getAttribute('href')
  await details.habitatReferenceInput.fill(typed)
  await details.saveButton.click()

  await expectOnPiPage(page, projectId, type)
  expect(await piTileUnits(page, type)).toBe(totalBefore)
  expect(await findPiRef(page, projectId, type, ref)).toBeNull()
  expect(await piRowByRef(page, projectId, type, newRef)).toEqual({
    ...before,
    Ref: newRef
  })
  await openPiFeatureDetails(page, projectId, type, newRef)
  await expect(details.habitatReferenceInput).toHaveValue(newRef)
  await expect(details.headingTitle).toHaveText(`Habitat ${newRef}`)
  await expect(details.habitatUnitsValue).toHaveText(before.Units)
  await expect(details.viewBaselineLink).toHaveAttribute('href', baselineHref)

  // The parent keeps its ref, shown read-only: a project with
  // post-intervention data locks its baseline (BMD-1194).
  await details.viewBaselineLink.click()
  await expect(page).toHaveURL(BASELINE_DETAILS_URL_PATTERN)
  await expect(details.lockedValue('Habitat reference')).toHaveText(ref)
}

// Clicking Upload file leaves the page with no prompt, and saves nothing.
async function leaveForUploadFile(page, details, uploadFilePage, projectId) {
  let dialogs = 0
  page.on('dialog', async (dialog) => {
    dialogs += 1
    await dialog.dismiss()
  })
  await details.uploadFileButton.click()

  await expect(page).toHaveURL(new RegExp(`/projects/${projectId}/upload-file`))
  await expect(uploadFilePage.heading).toBeVisible()
  expect(dialogs).toBe(0)
}

// A save that breaks both the reference rule and the timing rule.
async function expectBothRulesRefused(details, entered) {
  await expect(details.errorSummary.getByRole('link')).toHaveCount(2)
  await expect(details.errorSummaryLink(INVALID_REF_SUMMARY)).toHaveAttribute(
    'href',
    '#ref'
  )
  await expect(
    details.errorSummaryLink(TIMING_CONFLICT_SUMMARY)
  ).toHaveAttribute('href', '#advanceYears')
  await expect(details.inlineError(INVALID_REF_INLINE)).toBeVisible()
  await expect(details.inlineError(TIMING_CONFLICT_INLINE)).toBeVisible()
  await expect(details.habitatReferenceInput).toHaveValue('')
  await expectCreatedAreaSelections(details, entered)
}

// Fills the form's dropdowns, as expectCreatedAreaSelections names them.
async function chooseCreatedAreaSelections(details, chosen) {
  for (const [name, value] of Object.entries(chosen)) {
    await details[CREATED_AREA_SELECTS[name]].selectOption(value)
  }
}

test.describe('habitat-details', { tag: '@habitat-details' }, () => {
  // The whole file runs sequentially in one worker (mode 'default' overrides
  // fullyParallel without serial-mode failure cascades). Post-intervention
  // uploads must never run concurrently under the shared STORAGE_STATE
  // session: the pending-upload id is a single yar session key
  // (postInterventionPendingUploadId), so a second concurrent upload
  // overwrites it and the first project imports the second upload's file
  // (frontend habitat-upload-received-controller reads the uploadId from the
  // session, not the URL). Sequential scheduling also builds each shared
  // project below exactly once. The timeout is the upload budget: a shared
  // build (create + up to two uploads) overruns the default 60s.
  test.describe.configure({
    mode: 'default',
    timeout: SHARED_BUILD_TEST_TIMEOUT
  })

  // ─── Query parameter validation ─────────────────────────────────────────────

  test.describe(
    'Post-intervention habitat details — query parameter validation',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // Four route-level Joi rejections, merged into one test — each is a bare
      // goto + status check with no shared setup, so running them separately
      // bought nothing.
      test('missing or non-UUID projectId/featureId query params return 400', async ({
        page
      }) => {
        const badUrls = [
          detailsUrl({ projectId: STUB_UUID }),
          detailsUrl({ featureId: STUB_UUID }),
          detailsUrl({ projectId: STUB_UUID, featureId: 'not-a-uuid' }),
          detailsUrl({ projectId: 'not-a-uuid', featureId: STUB_UUID })
        ]

        for (const url of badUrls) {
          const response = await page.goto(url)
          expect(response.status(), url).toBe(HTTP_BAD_REQUEST)
        }
      })
    }
  )

  // ─── Feature not found ──────────────────────────────────────────────────────

  test.describe(
    'Post-intervention habitat details — feature not found',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('valid UUIDs for a non-existent project returns 404', async ({
        page
      }) => {
        const response = await page.goto(
          detailsUrl({ projectId: VALID_UUID_V4, featureId: VALID_UUID_V4 })
        )
        expect(response.status()).toBe(HTTP_NOT_FOUND)
      })

      // The test above never reaches the feature lookup — the project itself
      // does not exist, so the backend 404s before scanning any layer. This one
      // uses a real project the user owns, so the 404 can only come from
      // findFeature failing to match the featureId across the post-intervention
      // habitats, trees, hedgerows and watercourses.
      test('a real project with an unknown featureId returns 404', async ({
        browser,
        page
      }) => {
        const shared = await getDefaultSiteProject(browser)
        const response = await page.goto(
          detailsUrl({ projectId: shared.id, featureId: VALID_UUID_V4 })
        )
        expect(response.status()).toBe(HTTP_NOT_FOUND)
      })
    }
  )

  // ─── Role enforcement ───────────────────────────────────────────────────────

  test.describe('Post-intervention habitat details — role enforcement', () => {
    test.use({ storageState: NO_ROLE_STORAGE_STATE })
    test.skip(skipInE2e(NO_ROLE_STORAGE_STATE), E2E_SKIP_REASON)

    test(
      'authenticated user without BNG Completer role is redirected to /auth/forbidden',
      { tag: '@smoke' },
      async ({ page }) => {
        await page.goto(
          detailsUrl({ projectId: STUB_UUID, featureId: STUB_UUID })
        )
        await expect(page).toHaveURL(/\/auth\/forbidden/)
      }
    )
  })

  // ─── Unauthenticated access ─────────────────────────────────────────────────

  test.describe('Post-intervention habitat details — unauthenticated access', () => {
    test(
      'GET /post-intervention-habitat-details redirects to access denied',
      { tag: '@smoke' },
      async ({ page }) => {
        await page.goto(
          detailsUrl({ projectId: STUB_UUID, featureId: STUB_UUID })
        )
        await expect(page).not.toHaveURL(DETAILS_URL_PATTERN)
        await expect(page).toHaveURL(/\/auth\/forbidden$/)
      }
    )
  })

  // ─── Complete-project scenarios ─────────────────────────────────────────────
  // Every test in this block reads the same shared two-upload project
  // (baseline + PI complete); none of them mutate it.

  test.describe('Post-intervention habitat details — complete-project scenarios', () => {
    // ─── Cross-user access ────────────────────────────────────────────────────
    // The backend scopes projects by owner (visibleToUser), so a direct
    // object URL from a different authenticated user must 404 without
    // leaking any of the creator's data (IDOR).

    test.describe('cross-user access', { tag: '@regression' }, () => {
      test.skip(skipInE2e(NO_PROJECTS_STORAGE_STATE), E2E_SKIP_REASON)

      test('a feature in one user’s project cannot be opened directly by a different user', async ({
        browser
      }) => {
        const shared = await getDefaultSiteProject(browser)
        const featureId = await creatorFeatureId(
          browser,
          shared.id,
          'area',
          SERVICE_TEMPLATE_RETAINED_AREA.ref
        )
        const otherContext = await browser.newContext({
          storageState: NO_PROJECTS_STORAGE_STATE,
          baseURL: baseUrl
        })
        try {
          const otherPage = await otherContext.newPage()
          const response = await otherPage.goto(
            detailsUrl({
              projectId: shared.id,
              featureId
            })
          )
          expect(response.status()).toBe(HTTP_NOT_FOUND)
          // None of the creator's feature data is rendered.
          await expect(
            otherPage.getByText(SERVICE_TEMPLATE_RETAINED_AREA.habitatType)
          ).toBeHidden()
          await expect(otherPage.getByText(shared.name)).toBeHidden()
        } finally {
          await otherContext.close()
        }
      })
    })
  })

  // ─── Save is not implemented for read-only features ─────────────────────────
  // Created and Enhanced edit forms and Retained reference forms post here.
  // The route answers 501 for every other feature, so a stale page or client
  // gets an explicit "not implemented" response rather than a save. The
  // handler checks a save against its form's own schema first (400 for a
  // malformed body), so the request must be aimed at a read-only feature to
  // reach that branch.
  //
  // Since BMD-1047 made an Enhanced watercourse editable, only vertical area
  // habitats are read-only.

  test.describe(
    'Post-intervention habitat details — save not implemented for read-only features',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('POST /post-intervention-habitat-details for an Enhanced vertical area habitat returns 501 Not Implemented', async ({
        browser,
        page
      }) => {
        const shared = await getDefaultSiteProject(browser)
        const featureId = await featureIdByRef(
          page,
          shared.id,
          'area',
          SERVICE_TEMPLATE_ENHANCED_VERTICAL_REF
        )
        // No read-only page renders a form, so there is no crumb-carrying HTML
        // form to submit via a real browser action. Any response sets the
        // httpOnly `crumb` cookie (@hapi/crumb, restful: false); read it from
        // the context and echo it back in the payload the same way a real form
        // submission would.
        await page.goto('/')
        const crumbCookie = (await page.context().cookies()).find(
          (cookie) => cookie.name === 'crumb'
        )
        const response = await page.request.post(
          '/post-intervention-habitat-details',
          {
            data: {
              projectId: shared.id,
              featureId,
              ref: SERVICE_TEMPLATE_ENHANCED_VERTICAL_REF,
              crumb: crumbCookie.value
            }
          }
        )
        expect(response.status()).toBe(HTTP_NOT_IMPLEMENTED)
      })
    }
  )

  // ─── BNG Service template area habitats and trees (BMD-1088) ───────────────
  // Area habitats and trees, on the default site's own features. None of these saves: the shared project is read-only.

  test.describe('Post-intervention habitat details — BNG Service template area habitats', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
    test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

    let project
    test.beforeAll(async ({ browser }) => {
      project = await getDefaultSiteProject(browser)
    })

    const retainedRef = SERVICE_TEMPLATE_RETAINED_AREA.ref
    const retainedHeading = `Habitat ${retainedRef}`
    const createdRef = SERVICE_TEMPLATE_CREATED_AREA.ref

    test(
      'a Retained area habitat renders every summary row read-only, with only its reference editable',
      { tag: '@smoke' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        await openPiFeatureDetails(page, project.id, 'area', retainedRef)

        await expect(
          page.getByRole('heading', { name: retainedHeading, exact: true })
        ).toBeVisible()
        await expect(details.viewOnlyHeading).toBeVisible()
        await expect(details.caption).toHaveText(project.name)
        await expect(details.referenceKey).toBeHidden()
        await expect(details.interventionKey).toBeVisible()
        await expect(details.sizeHectaresKey).toBeVisible()
        await expect(details.broadHabitatKey).toBeVisible()
        await expect(details.habitatTypeKey).toBeVisible()
        await expect(details.distinctivenessKey).toBeVisible()
        await expect(details.conditionKey).toBeVisible()
        await expect(details.stackedStrategicSignificanceKey).toBeVisible()
        await expect(details.habitatUnitsDeliveredKey).toBeVisible()

        await details.assertRetainedRefForm({ ref: retainedRef })
        await expect(details.habitatReferenceInput).toHaveAttribute(
          'maxlength',
          MAX_REF_LENGTH
        )
        await expect(details.broadHabitatSelect).toBeHidden()
        await expect(details.habitatTypeSelect).toBeHidden()
        await expect(details.conditionSelect).toBeHidden()
        await expect(details.tradingRulesKey).toBeHidden()
      }
    )

    test(
      'a Retained area habitat shows its saved values with multiplier formatting',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        const units = await unitsByRef(page, project.id, 'area', retainedRef)
        await openPiFeatureDetails(page, project.id, 'area', retainedRef)

        await expect(details.habitatReferenceInput).toHaveValue(retainedRef)
        await expect(details.stackedSizeValue).toHaveText(
          SERVICE_TEMPLATE_RETAINED_AREA_SIZE
        )
        for (const value of [
          RETAINED,
          'Woodland and forest',
          SERVICE_TEMPLATE_RETAINED_AREA.habitatType,
          'Medium (4)',
          'Fairly Good (2.5)',
          'Low (1)'
        ]) {
          await expect(
            page.getByText(value, { exact: true }),
            value
          ).toBeVisible()
        }
        await expect(details.habitatUnitsValue).toHaveText(UNITS_TWO_DP_PATTERN)
        await expect(details.habitatUnitsValue).toHaveText(
          SERVICE_TEMPLATE_RETAINED_AREA_UNITS
        )
        expect(units).toBe(SERVICE_TEMPLATE_RETAINED_AREA_UNITS)
      }
    )

    // The link follows the parent, not a ref; Back and Cancel return to the
    // page it was followed from.
    test(
      '"View baseline details" on a Retained area habitat opens its parent, whose Back and Cancel links return here',
      { tag: ['@regression', '@happy-path'] },
      async ({
        page,
        postInterventionHabitatDetailsPage: details,
        baselineHabitatDetailsPage
      }) => {
        const featureId = await featureIdByRef(
          page,
          project.id,
          'area',
          retainedRef
        )
        await details.open(project.id, featureId)

        const piUrl = page.url()
        await details.viewBaselineLink.click()
        await expect(page).toHaveURL(BASELINE_DETAILS_URL_PATTERN)
        expect(new URL(page.url()).searchParams.get('featureId')).not.toBe(
          featureId
        )
        await expect(baselineHabitatDetailsPage.headingTitle).toHaveText(
          retainedHeading
        )

        await expectReturnLinksToPiDetails(
          page,
          baselineHabitatDetailsPage,
          details,
          {
            projectId: project.id,
            featureId,
            heading: retainedHeading,
            piUrl
          }
        )
      }
    )

    test(
      'Cancel discards a typed reference on a Retained area habitat and returns to the area page without a prompt',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        const dialogs = []
        page.on('dialog', async (dialog) => {
          dialogs.push(dialog.message())
          await dialog.dismiss()
        })
        await openPiFeatureDetails(page, project.id, 'area', retainedRef)

        await details.habitatReferenceInput.fill('Not saved')
        await expect(details.headingTitle).toHaveText(retainedHeading)
        await details.cancelLink.click()

        await expectOnPiPage(page, project.id, 'area')
        expect(dialogs).toEqual([])
        expect(await areaRowByRef(page, project.id, retainedRef)).toMatchObject(
          { Units: SERVICE_TEMPLATE_RETAINED_AREA_UNITS }
        )
        await openPiFeatureDetails(page, project.id, 'area', retainedRef)
        await expect(details.habitatReferenceInput).toHaveValue(retainedRef)
      }
    )

    test(
      'a blank reference on a Retained area habitat is refused, keeping the input and the saved heading',
      { tag: '@smoke' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        await saveRetainedRef(page, details, {
          projectId: project.id,
          type: 'area',
          ref: retainedRef,
          typed: ''
        })

        await expect(page).toHaveURL(DETAILS_URL_PATTERN)
        await expect(page).toHaveTitle(/^Error:/)
        await expect(
          details.errorSummaryLink(INVALID_REF_SUMMARY)
        ).toHaveAttribute('href', '#habitatRef')
        await expect(details.inlineError(INVALID_REF_INLINE)).toBeVisible()
        await expect(details.habitatReferenceInput).toHaveValue('')
        await expect(details.headingTitle).toHaveText(retainedHeading)

        await openPiFeatureDetails(page, project.id, 'area', retainedRef)
        await expect(details.habitatReferenceInput).toHaveValue(retainedRef)
      }
    )

    // A habitat lost and another created on its land is a Created habitat
    // that names it as its parent. A Created habitat's
    // page links to no baseline, though it names its parent.
    test(
      'a Created area habitat shows its values and units delivered, with no link to the parent it was created over',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        await openPiFeatureDetails(page, project.id, 'area', createdRef)

        await details.assertCreatedAreaEditForm({ ref: createdRef })
        await expect(details.caption).toHaveText(project.name)
        await expectCreatedAreaSelections(
          details,
          SERVICE_TEMPLATE_CREATED_AREA_SELECTIONS
        )
        await expectCreatedAreaValues(
          details,
          SERVICE_TEMPLATE_CREATED_AREA_VALUES
        )
        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          HEATHLAND_TYPES
        )
        await expect(
          details.strategicSignificanceSelect.getByRole('option')
        ).toHaveText(STRATEGIC_SIGNIFICANCE_OPTIONS)
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(AREA_CREATION_CONDITIONS)
        await expect(details.advanceYearsSelect.getByRole('option')).toHaveText(
          ['Choose advance', ...TIMING_YEARS]
        )
        await expect(details.delayYearsSelect.getByRole('option')).toHaveText([
          'Choose delay',
          ...TIMING_YEARS
        ])
        await expect(details.habitatUnitsValue).toHaveText(
          SERVICE_TEMPLATE_CREATED_AREA.units
        )
        await expect(details.commentInput).toHaveValue(
          SERVICE_TEMPLATE_CREATED_AREA.comment
        )

        await expect(details.viewBaselineLink).toBeHidden()
      }
    )

    test(
      'back link from a Created area habitat returns to the area habitats post-intervention page',
      { tag: ['@regression', '@happy-path'] },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        await openPiFeatureDetails(page, project.id, 'area', createdRef)
        await details.backLink.click()

        await expectOnPiPage(page, project.id, 'area')
      }
    )

    test(
      'choosing a new broad habitat for a Created area habitat resets the habitat type and target condition, and keeps the rest',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        await openPiFeatureDetails(page, project.id, 'area', createdRef)
        await details.strategicSignificanceSelect.selectOption('Low')
        await details.advanceYearsSelect.selectOption('2')

        await details.broadHabitatSelect.selectOption('Grassland')

        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          GRASSLAND_TYPES
        )
        await expectCreatedAreaSelections(details, {
          type: '',
          condition: '',
          significance: 'Low',
          advance: '2',
          delay: '0'
        })
        await expectCreatedAreaValues(details, {
          distinctiveness: '',
          standardTime: '',
          difficulty: '',
          finalTime: '',
          applied: ''
        })
        await expect(details.habitatUnitsValue).toHaveText(
          SERVICE_TEMPLATE_CREATED_AREA.units
        )
      }
    )

    test(
      'choosing a habitat type for a Created area habitat shows its values and offers only its possible conditions',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        await openPiFeatureDetails(page, project.id, 'area', createdRef)

        await details.habitatTypeSelect.selectOption('Hazel scrub')

        await expect(details.targetConditionSelect).toHaveValue('')
        await expectCreatedAreaValues(details, {
          distinctiveness: 'Medium (4)',
          standardTime: '',
          difficulty: 'Medium',
          finalTime: '',
          applied: ''
        })
        await expect(details.habitatUnitsValue).toHaveText(
          SERVICE_TEMPLATE_CREATED_AREA.units
        )

        await details.broadHabitatSelect.selectOption('Cropland')
        await details.habitatTypeSelect.selectOption('Cereal crops')
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText([
          'Choose target condition',
          'Condition Assessment N/A (1)'
        ])
      }
    )

    test(
      'choosing and clearing the target condition of a Created area habitat updates only the time to target',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        await openPiFeatureDetails(page, project.id, 'area', createdRef)

        await details.targetConditionSelect.selectOption('Moderate')
        await expectCreatedAreaValues(details, {
          ...SERVICE_TEMPLATE_CREATED_AREA_VALUES,
          standardTime: 'Good to Moderate - 5 years',
          finalTime: '5 years (0.837)'
        })

        await details.targetConditionSelect.selectOption({
          label: 'Choose target condition'
        })
        await expectCreatedAreaValues(details, {
          ...SERVICE_TEMPLATE_CREATED_AREA_VALUES,
          standardTime: '',
          finalTime: '',
          applied: ''
        })
        await expectCreatedAreaSelections(details, {
          ...SERVICE_TEMPLATE_CREATED_AREA_SELECTIONS,
          condition: ''
        })
        await expect(details.habitatUnitsValue).toHaveText(
          SERVICE_TEMPLATE_CREATED_AREA.units
        )
      }
    )

    // Its standard time is 3 years.
    test(
      'advance and delay recalculate the final time to target of a Created area habitat',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        await openPiFeatureDetails(page, project.id, 'area', createdRef)
        const finalTime = details.createdFormValue('finalTime')

        await details.delayYearsSelect.selectOption('3')
        await expect(finalTime).toHaveText('6 years (0.808)')
        await details.advanceYearsSelect.selectOption('2')
        await expect(finalTime).toHaveText('')
        // BMD-1273: with both set, no applied difficulty can be worked out.
        await expect(details.createdFormValue('applied')).toHaveText('')
        await expect(details.errorSummary).toBeHidden()

        await details.delayYearsSelect.selectOption('0')
        await expect(finalTime).toHaveText('1 years (0.965)')
        await details.advanceYearsSelect.selectOption('30')
        await expect(finalTime).toHaveText('0 years (1.000)')

        await details.advanceYearsSelect.selectOption('0')
        await details.delayYearsSelect.selectOption('30+')
        await expectCreatedAreaValues(details, {
          ...SERVICE_TEMPLATE_CREATED_AREA_VALUES,
          finalTime: '30+ years (0.320)'
        })
        await expect(details.habitatUnitsValue).toHaveText(
          SERVICE_TEMPLATE_CREATED_AREA.units
        )
      }
    )

    test(
      'Cancel discards the changes to a Created area habitat and returns to the area page',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        await openPiFeatureDetails(page, project.id, 'area', createdRef)
        await details.habitatReferenceInput.fill('Not saved')
        await details.broadHabitatSelect.selectOption('Grassland')
        await details.strategicSignificanceSelect.selectOption('Low')
        await details.commentInput.fill('Not saved either')

        await details.cancelLink.click()

        await expectOnPiPage(page, project.id, 'area')
        expect(await areaRowByRef(page, project.id, createdRef)).toMatchObject({
          Units: SERVICE_TEMPLATE_CREATED_AREA.units,
          'Broad habitat': SERVICE_TEMPLATE_CREATED_AREA_SELECTIONS.broad,
          'Strategic significance': 'High (1.15)'
        })
        await openPiFeatureDetails(page, project.id, 'area', createdRef)
        await expect(details.habitatReferenceInput).toHaveValue(createdRef)
        await expectCreatedAreaSelections(
          details,
          SERVICE_TEMPLATE_CREATED_AREA_SELECTIONS
        )
        await expect(details.commentInput).toHaveValue(
          SERVICE_TEMPLATE_CREATED_AREA.comment
        )
      }
    )

    test(
      'a save of a Created area habitat breaking both rules shows one error per rule, keeps the input and saves nothing',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        await openPiFeatureDetails(page, project.id, 'area', createdRef)
        const entered = {
          broad: 'Grassland',
          type: 'Other neutral grassland',
          significance: 'Low',
          condition: 'Moderate',
          advance: '2',
          delay: '3'
        }
        await details.habitatReferenceInput.fill('')
        await chooseCreatedAreaSelections(details, entered)
        const comment = `\uFFFD${'c'.repeat(MAX_COMMENT_LENGTH)}`
        await details.commentInput.fill(comment)

        await details.saveButton.click()

        await expect(details.errorSummaryLinks).toHaveText([
          INVALID_REF_SUMMARY,
          TIMING_CONFLICT_SUMMARY,
          COMMENT_INVALID_SUMMARY,
          COMMENT_TOO_LONG_SUMMARY
        ])
        await expect(
          details.errorSummaryLink(INVALID_REF_SUMMARY)
        ).toHaveAttribute('href', '#ref')
        await expect(
          details.errorSummaryLink(TIMING_CONFLICT_SUMMARY)
        ).toHaveAttribute('href', '#advanceYears')
        for (const summary of [
          COMMENT_INVALID_SUMMARY,
          COMMENT_TOO_LONG_SUMMARY
        ]) {
          await expect(details.errorSummaryLink(summary)).toHaveAttribute(
            'href',
            '#comment'
          )
        }
        for (const inline of [
          INVALID_REF_INLINE,
          TIMING_CONFLICT_INLINE,
          COMMENT_INVALID_INLINE,
          COMMENT_TOO_LONG_INLINE
        ]) {
          await expect(details.inlineError(inline)).toBeVisible()
        }
        await expect(details.habitatReferenceInput).toHaveValue('')
        await expectCreatedAreaSelections(details, entered)
        await expect(details.commentInput).toHaveValue(comment)

        await openPiFeatureDetails(page, project.id, 'area', createdRef)
        await expectCreatedAreaSelections(
          details,
          SERVICE_TEMPLATE_CREATED_AREA_SELECTIONS
        )
        await expect(details.commentInput).toHaveValue(
          SERVICE_TEMPLATE_CREATED_AREA.comment
        )
      }
    )

    test(
      'Upload file leaves unsaved changes to a Created area habitat behind without a prompt',
      { tag: '@regression' },
      async ({
        page,
        postInterventionHabitatDetailsPage: details,
        uploadFilePage
      }) => {
        await openPiFeatureDetails(page, project.id, 'area', createdRef)
        await details.habitatReferenceInput.fill('Not saved')
        await details.strategicSignificanceSelect.selectOption('Low')

        await leaveForUploadFile(page, details, uploadFilePage, project.id)
        expect(await areaRowByRef(page, project.id, createdRef)).toMatchObject({
          Units: SERVICE_TEMPLATE_CREATED_AREA.units,
          'Strategic significance': 'High (1.15)'
        })
      }
    )

    test(
      'an Enhanced area habitat opens the area edit form, offering only valid enhancements of its baseline',
      { tag: '@smoke' },
      async ({
        page,
        postInterventionHabitatDetailsPage: details,
        baselineHabitatDetailsPage
      }) => {
        const { ref, units } = SERVICE_TEMPLATE_ENHANCED_AREA
        await openPiFeatureDetails(page, project.id, 'area', ref)

        await details.assertEnhancedAreaEditForm({ ref })
        await expect(details.caption).toHaveText(project.name)
        await expectCreatedAreaSelections(
          details,
          SERVICE_TEMPLATE_ENHANCED_AREA_SELECTIONS
        )
        await expect(details.broadHabitatSelect.getByRole('option')).toHaveText(
          ['Choose broad habitat', 'Grassland']
        )
        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          ENHANCED_ACID_GRASSLAND_TYPES
        )
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(ABOVE_FAIRLY_POOR_CONDITIONS)
        await expect(details.advanceYearsSelect.getByRole('option')).toHaveText(
          ['Choose advance', ...TIMING_YEARS]
        )
        await expectEnhancedFormValues(
          details,
          SERVICE_TEMPLATE_ENHANCED_AREA_VALUES
        )
        await expect(details.habitatUnitsValue).toHaveText(units)

        const piUrl = page.url()
        const featureId = new URL(piUrl).searchParams.get('featureId')
        await details.viewBaselineLink.click()
        await expect(page).toHaveURL(BASELINE_DETAILS_URL_PATTERN)
        await expect(baselineHabitatDetailsPage.headingTitle).toHaveText(
          `Habitat ${ref}`
        )

        // BMD-962: Back and Cancel return to this edit form. Sole journey
        // witness that the Enhanced/Created edit form's "View baseline
        // details" names its page in returnUrl: it is built apart from the
        // Retained page (withBaselineReturn is called on each render path in
        // the frontend's post-intervention-habitat-details/controller.js), so
        // the Retained tests do not cover it. Only
        // controller-enhanced-area.test.js checks it, against mocked data.
        await expectReturnLinksToPiDetails(
          page,
          baselineHabitatDetailsPage,
          details,
          // The edit form is headed by the bare ref (assertCreatedEditForm).
          { projectId: project.id, featureId, heading: ref, piUrl }
        )

        // Each baseline is offered its own enhancements: a Low one, those
        // of every broad habitat.
        await openPiFeatureDetails(
          page,
          project.id,
          'area',
          SERVICE_TEMPLATE_ENHANCED_LOW_AREA.ref
        )
        await expect(details.broadHabitatSelect.getByRole('option')).toHaveText(
          ENHANCED_AREA_BROAD_HABITATS
        )
        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          ENHANCED_URBAN_TYPES
        )
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(ABOVE_FAIRLY_POOR_CONDITIONS)
        await expectEnhancedFormValues(details, {
          standardTime: 'Fairly Poor to Moderate - 1 years'
        })
      }
    )

    // H006 is an Intensive green roof in Fairly Poor condition.
    test(
      'the choices for an Enhanced area habitat stay within the valid enhancements of its baseline as they change',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        await openPiFeatureDetails(
          page,
          project.id,
          'area',
          SERVICE_TEMPLATE_ENHANCED_LOW_AREA.ref
        )

        // Another type may take any condition its creation allows.
        await details.habitatTypeSelect.selectOption('Biodiverse green roof')
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(AREA_CREATION_CONDITIONS)
        await expectEnhancedFormValues(details, {
          distinctiveness: 'Medium (4)',
          standardTime: '',
          difficulty: 'Medium',
          finalTime: '',
          applied: ''
        })

        // Kept in its own type, the baseline must improve on Fairly Poor.
        await details.habitatTypeSelect.selectOption('Intensive green roof')
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(ABOVE_FAIRLY_POOR_CONDITIONS)
        await expectEnhancedFormValues(details, {
          distinctiveness: 'Low (2)',
          standardTime: '',
          difficulty: 'Low',
          finalTime: '',
          applied: ''
        })
        await details.targetConditionSelect.selectOption('Fairly Good')
        await expectEnhancedFormValues(details, {
          standardTime: 'Fairly Poor to Fairly Good - 2 years',
          finalTime: '2 years (0.931)'
        })

        await details.broadHabitatSelect.selectOption('Heathland and shrub')
        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          SCRUB_TYPES
        )
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(['Choose target condition'])
        await expect(details.habitatUnitsValue).toHaveText(
          SERVICE_TEMPLATE_ENHANCED_LOW_AREA.units
        )
      }
    )

    // A tree is one per point in the BNG Service template: it has no Count,
    // so its page shows its size class and no number of trees (BMD-1172).
    // FIXME(BMD-1117): frontend PR#630 (faf7641, 21 Dec 2026) shows a tree's
    // read-only Tree size with its area per tree in brackets ("Small (0.0041)")
    // through the shared treeDetailsFields helper, so this post-intervention
    // page changed too; this test still expects the bare size class. A PO
    // ruling on BMD-1117 asked for it on the baseline page; whether it holds
    // here (BMD-1129) is unconfirmed. Parked until BMD-1117 is picked up:
    // confirm, update the expected Tree size, and restore as test().
    test.fixme(
      'a Retained individual tree renders the area details page with its tree rows',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        const { ref, comment } = SERVICE_TEMPLATE_RETAINED_TREE
        const { unitPage } = await openPiTabFor(page, project.id, 'area', ref)
        const row = await unitPage.rowByRef(RETAINED, ref)
        await unitPage.refLink(RETAINED, ref).click()

        await expect(
          page.getByRole('heading', { name: `Habitat ${ref}`, exact: true })
        ).toBeVisible()
        await expect(details.stackedFieldLabels).toHaveText([
          'Intervention',
          'Tree size',
          'Size (hectares)',
          'Broad habitat',
          'Habitat type',
          'Distinctiveness',
          'Condition',
          'Strategic significance',
          'Supporting information'
        ])
        await expect(details.stackedValues).toHaveText([
          RETAINED,
          'Very large',
          /^\d+(\.\d+)?$/,
          row['Broad habitat'],
          row['Habitat type'],
          row.Distinctiveness,
          row.Condition,
          row['Strategic significance'],
          comment,
          // The link's paragraph follows the first section.
          'View baseline details'
        ])
        await expect(details.viewBaselineLink).toBeVisible()
        await expect(details.habitatUnitsValue).toHaveText(row.Units)
        await details.assertRetainedRefForm({ ref })
        // BMD-1129 AC7: its tree size, like everything but the reference,
        // is text; the page has no dropdown at all.
        await expect(page.getByRole('combobox')).toHaveCount(0)
        await expect(details.unsupportedFeatureMessage).toBeHidden()

        await details.backLink.click()
        await expectOnPiPage(page, project.id, 'area')
      }
    )
  })

  // ─── BNG Service template incomplete area habitats (BMD-1088) ──────────────
  // Each file is imported with an area habitat left Incomplete. The Created
  // one's save runs last, so the display test sees it as imported.

  test.describe(
    'Post-intervention habitat details — BNG Service template incomplete Created area habitat',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      let projectId
      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          AREA_CREATED_INCOMPLETE
        ))
      })

      const { ref, completedUnits } = SERVICE_TEMPLATE_INCOMPLETE_CREATED_AREA
      // Incomplete for its missing condition. BMD-1207 saves its blank timing
      // as 0, as it has a habitat type.
      const imported = {
        broad: 'Urban',
        type: 'Allotments',
        significance: 'High',
        condition: '',
        advance: '0',
        delay: '0'
      }

      test('an incomplete Created area habitat shows its saved values, default options and zero units', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        expect(await areaRowByRef(page, projectId, ref)).toMatchObject({
          Status: STATUS_INCOMPLETE,
          Units: '0.00',
          Distinctiveness: 'Low (2)',
          'Strategic significance': 'High (1.15)'
        })

        await openPiFeatureDetails(page, projectId, 'area', ref)
        await expectCreatedAreaSelections(details, imported)
        await expectCreatedAreaValues(details, {
          distinctiveness: 'Low (2)',
          standardTime: '',
          difficulty: 'Low',
          finalTime: '',
          applied: ''
        })
        await expect(details.standardTimeToTargetKey).toBeVisible()
        await expect(details.finalTimeToTargetMultiplierKey).toBeVisible()
        await expect(details.habitatUnitsValue).toHaveText('0.00')
        await expect(details.saveButton).toBeVisible()
      })

      test('completing an imported incomplete Created area habitat prices it and adds it to the total', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        await openPiTabFor(page, projectId, 'area', ref)
        const totalBefore = await areaPostInterventionUnits(page)
        await openPiFeatureDetails(page, projectId, 'area', ref)

        await details.targetConditionSelect.selectOption('Good')
        await details.advanceYearsSelect.selectOption('0')
        await details.delayYearsSelect.selectOption('0')
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'area')
        const totalAfter = await areaPostInterventionUnits(page)
        expect(
          Math.abs(totalAfter - (totalBefore + completedUnits))
        ).toBeLessThan(TILE_ROUNDING)
        expect(await areaRowByRef(page, projectId, ref)).toMatchObject({
          Status: STATUS_COMPLETE,
          Units: completedUnits.toFixed(2),
          'Strategic significance': 'High (1.15)',
          'Target condition': 'Good (3)'
        })

        await openPiFeatureDetails(page, projectId, 'area', ref)
        await expectCreatedAreaSelections(details, {
          ...imported,
          condition: 'Good',
          advance: '0',
          delay: '0'
        })
        await expect(details.habitatUnitsValue).toHaveText(
          completedUnits.toFixed(2)
        )
      })
    }
  )

  test.describe(
    'Post-intervention habitat details — BNG Service template incomplete Enhanced area habitat',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      let projectId
      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          AREA_ENHANCED_INCOMPLETE
        ))
      })

      // Its habitat type is kept, so the values the type decides are shown.
      test('an incomplete Enhanced area habitat shows its saved choices, default options and zero units', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const ref = SERVICE_TEMPLATE_INCOMPLETE_ENHANCED_AREA
        expect(await areaRowByRef(page, projectId, ref)).toMatchObject({
          Status: STATUS_INCOMPLETE,
          Units: '0.00'
        })
        await openPiFeatureDetails(page, projectId, 'area', ref)

        await expect(details.habitatReferenceInput).toHaveValue(ref)
        await expectCreatedAreaSelections(details, {
          broad: 'Grassland',
          type: 'Other neutral grassland',
          significance: '',
          condition: '',
          advance: '0',
          delay: '0'
        })
        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          ENHANCED_ACID_GRASSLAND_TYPES
        )
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(ABOVE_MODERATE_CONDITIONS)
        await expectEnhancedFormValues(details, {
          distinctiveness: 'Medium (4)',
          standardTime: '',
          difficulty: 'Low',
          finalTime: '',
          applied: ''
        })
        await expect(details.standardTimeToTargetKey).toBeVisible()
        await expect(details.habitatUnitsValue).toHaveText('0.00')
        await expect(details.saveButton).toBeVisible()
      })
    }
  )

  // ─── BNG Service template area habitat and tree saves (BMD-1088) ───────────

  test.describe('Post-intervention habitat details — BNG Service template area habitat and tree saves', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
    test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

    // Its own copy of the default site, as these tests save. None depends on
    // another: the two that save T005 change different fields, and a failed
    // test restarts the worker, whose beforeAll builds a fresh copy for its
    // retry.
    let projectId
    test.beforeAll(async ({ browser }) => {
      ;({ id: projectId } = await buildPostInterventionOnlyProject(
        browser,
        DEFAULT_SITE
      ))
    })

    // The comment is saved trimmed, its line breaks kept.
    test(
      'saving a complete edit to a Created area habitat recalculates the row, the units and the total',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        const { ref, before, after } = SERVICE_TEMPLATE_CREATED_SAVE
        const editedRef = `${ref}-new`
        await openPiTabFor(page, projectId, 'area', ref)
        const totalBefore = await areaPostInterventionUnits(page)
        await openPiFeatureDetails(page, projectId, 'area', ref)

        await details.habitatReferenceInput.fill(editedRef)
        await chooseCreatedAreaSelections(details, {
          broad: 'Grassland',
          type: 'Other neutral grassland',
          significance: 'Low',
          condition: 'Good',
          delay: '2'
        })
        await details.commentInput.fill(`  ${CREATED_AREA_COMMENT}\n `)
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'area')
        const totalAfter = await areaPostInterventionUnits(page)
        expect(
          Math.abs(totalAfter - (totalBefore - before + after))
        ).toBeLessThan(TILE_ROUNDING)
        expect(await areaRowByRef(page, projectId, editedRef)).toMatchObject({
          Units: after.toFixed(2),
          'Broad habitat': 'Grassland',
          'Habitat type': 'Other neutral grassland',
          Distinctiveness: 'Medium (4)',
          'Strategic significance': 'Low (1)',
          'Target condition': 'Good (3)',
          Delay: '2 years',
          'Final time to target': '12 years (0.652)'
        })

        await openPiFeatureDetails(page, projectId, 'area', editedRef)
        await expect(details.habitatReferenceInput).toHaveValue(editedRef)
        await expectCreatedAreaSelections(details, {
          broad: 'Grassland',
          type: 'Other neutral grassland',
          significance: 'Low',
          condition: 'Good',
          advance: '0',
          delay: '2'
        })
        await expect(details.habitatUnitsValue).toHaveText(after.toFixed(2))
        await expect(details.commentInput).toHaveValue(CREATED_AREA_COMMENT)
      }
    )

    test(
      'saving a Created area habitat with the target condition cleared shows zero units and leaves it out of the total',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        const { ref, before, selections } = SERVICE_TEMPLATE_CREATED_CLEARED
        await openPiTabFor(page, projectId, 'area', ref)
        const totalBefore = await areaPostInterventionUnits(page)
        await openPiFeatureDetails(page, projectId, 'area', ref)

        await details.targetConditionSelect.selectOption({
          label: 'Choose target condition'
        })
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'area')
        const totalAfter = await areaPostInterventionUnits(page)
        expect(Math.abs(totalAfter - (totalBefore - before))).toBeLessThan(
          TILE_ROUNDING
        )
        expect(await areaRowByRef(page, projectId, ref)).toMatchObject({
          Status: STATUS_INCOMPLETE,
          Units: '0.00',
          Distinctiveness: 'Medium (4)',
          'Strategic significance': 'High (1.15)',
          'Target condition': ''
        })

        await openPiFeatureDetails(page, projectId, 'area', ref)
        await expectCreatedAreaSelections(details, {
          ...selections,
          condition: ''
        })
        await expect(details.habitatUnitsValue).toHaveText('0.00')
      }
    )

    // Other woodland; mixed (Medium 4), Moderate (2), High (1.15), a 2-year
    // delay on the 15-year enhancement: 17 years (0.5457130341).
    test(
      'saving a complete edit to an Enhanced area habitat recalculates the enhanced units, the row and the total',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        const { ref, before, after } = SERVICE_TEMPLATE_ENHANCED_SAVE
        const newRef = `${ref}-new`
        await openPiTabFor(page, projectId, 'area', ref)
        const totalBefore = await areaPostInterventionUnits(page)
        await piPage(page, 'area').refLink(ENHANCED, ref).click()

        await details.habitatReferenceInput.fill(newRef)
        await chooseCreatedAreaSelections(details, {
          type: 'Other woodland; mixed',
          condition: 'Moderate',
          significance: 'High',
          delay: '2'
        })
        await details.saveButton.click()

        await expect(page).toHaveURL(piPageUrl(projectId, 'area'))
        const totalAfter = await areaPostInterventionUnits(page)
        expect(
          Math.abs(totalAfter - (totalBefore - before + after))
        ).toBeLessThan(TILE_ROUNDING)
        expect(await areaRowByRef(page, projectId, newRef)).toMatchObject({
          Status: STATUS_COMPLETE,
          Units: after.toFixed(2),
          'Broad habitat': 'Woodland and forest',
          'Habitat type': 'Other woodland; mixed',
          Distinctiveness: 'Medium (4)',
          'Strategic significance': 'High (1.15)',
          'Target condition': 'Moderate (2)',
          Delay: '2 years',
          'Final time to target': '17 years (0.546)'
        })
      }
    )

    // A Retained habitat is linked to its parent by id, so it is renamed
    // alone: its parent keeps its reference, and the link still finds it.
    test(
      'saving a new reference on a Retained area habitat trims it, returns to the area page and leaves the units and its parent alone',
      { tag: ['@smoke', '@happy-path', '@cross-browser'] },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        const ref = SERVICE_TEMPLATE_RENAMED_RETAINED_AREA
        const newRef = `${ref}-NEW`
        await expectServiceTemplateRetainedRename(page, details, {
          projectId,
          type: 'area',
          ref,
          newRef,
          typed: `  ${newRef}  `
        })
      }
    )

    // A BNG Service template habitat is joined to its parent by id, not by
    // reference, so a repeated reference is allowed.
    test(
      'a reference another area habitat carries is saved on a Retained area habitat',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        const { ref, typed } = SERVICE_TEMPLATE_DUPLICATE_REF
        await openPiTabFor(page, projectId, 'area', ref)
        const totalBefore = await areaPostInterventionUnits(page)

        await saveRetainedRef(page, details, {
          projectId,
          type: 'area',
          ref,
          typed
        })

        await expectOnPiPage(page, projectId, 'area')
        expect(await areaPostInterventionUnits(page)).toBe(totalBefore)
        expect(await findPiRef(page, projectId, 'area', ref)).toBeNull()
        const found = await findPiRef(page, projectId, 'area', typed)
        expect(found?.label).toBe(RETAINED)
        await expect(found.unitPage.refLink(RETAINED, typed)).toHaveCount(2)
      }
    )

    test(
      "saves a Created tree's comment trimmed, leaving its units alone",
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        const { ref, comment: imported } = SERVICE_TEMPLATE_CREATED_TREE
        const comment = 'Standard oak planted with a guard and stake.'
        const rowBefore = await areaRowByRef(page, projectId, ref)

        await openPiFeatureDetails(page, projectId, 'area', ref)
        // A tree's final time to target, to 3 decimal places (BMD-1271).
        await expect(details.lockedValue(FINAL_TIME_EDIT)).toHaveText(
          SERVICE_TEMPLATE_CREATED_TREE.finalTime
        )
        await expect(details.commentInput).toHaveValue(imported)
        await expect(details.commentHint).toHaveText(CREATED_COMMENT_HINT)
        await expect(details.viewBaselineLink).toHaveCount(0)
        await details.commentInput.fill(`  ${comment}  `)
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'area')
        expect(await areaRowByRef(page, projectId, ref)).toMatchObject({
          Status: rowBefore.Status,
          Units: rowBefore.Units
        })
        await openPiFeatureDetails(page, projectId, 'area', ref)
        await expect(details.commentInput).toHaveValue(comment)
      }
    )

    // BMD-1211 AC3 Scenario A and AC4. Choosing the other tree habitat type
    // clears the target condition and leaves the broad habitat fixed; the
    // save keeps the tree in Individual trees. The backend's save is
    // integration-tested (habitats.test.js); nothing else saves a tree's
    // habitat type through the page.
    test(
      'saving a Created tree as a Rural tree keeps it in Individual trees and recalculates it',
      { tag: '@regression' },
      async ({ page, postInterventionHabitatDetailsPage: details }) => {
        const { ref, condition, units } = SERVICE_TEMPLATE_RURAL_TREE_SAVE
        await openPiFeatureDetails(page, projectId, 'area', ref)

        await details.habitatTypeSelect.selectOption(RURAL_TREE)
        await expect(details.targetConditionSelect).toHaveValue('')
        await details.assertFixedTreeBroadHabitat(TREE_HABITAT_TYPES)
        await details.targetConditionSelect.selectOption(condition)
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'area')
        expect(await areaRowByRef(page, projectId, ref)).toMatchObject({
          Status: STATUS_COMPLETE,
          Units: units,
          'Broad habitat': INDIVIDUAL_TREES,
          'Habitat type': RURAL_TREE,
          'Target condition': 'Poor (1)'
        })

        await openPiFeatureDetails(page, projectId, 'area', ref)
        await details.assertFixedTreeBroadHabitat(TREE_HABITAT_TYPES)
        await expect(details.habitatTypeSelect).toHaveValue(RURAL_TREE)
      }
    )

    // BMD-1243 AC2 and AC3. The Metric lets an Enhanced tree switch between
    // Urban tree and Rural tree. Choosing the other type resets only the
    // target condition, to the same better conditions, and changes nothing
    // else on the page until Save. The save keeps the tree's units, as urban
    // and rural trees are priced alike, and moves them from the Urban tree
    // line of the trading summary to the Rural tree line. The trading lines
    // are read before and after, so the T005 save above may run first. The
    // baseline tree is read before and after too: the save leaves it alone.
    test(
      'switching an Enhanced tree to a Rural tree resets only its target condition, and saving moves its units to the Rural tree line',
      { tag: '@regression' },
      async ({
        page,
        postInterventionHabitatDetailsPage: details,
        areaTradingSummaryPage,
        areaBaselinePage
      }) => {
        const { ref, treeSize, condition } =
          SERVICE_TEMPLATE_ENHANCED_TREE_SWITCH
        const baselineTree = async () => {
          await areaBaselinePage.open(projectId)
          return areaBaselinePage.rowValues(ref)
        }
        const baselineBefore = await baselineTree()
        expect(baselineBefore.habitatType).toBe(URBAN_TREE)
        const treeLines = async () => {
          await areaTradingSummaryPage.open(projectId)
          const grid = await areaTradingSummaryPage.readGridContaining(
            areaTradingSummaryPage.mediumSection,
            URBAN_TREE
          )
          return Object.fromEntries(
            grid.rows.map(([habitatType, units]) => [
              habitatType,
              Number(units)
            ])
          )
        }
        const linesBefore = await treeLines()
        const rowBefore = await areaRowByRef(page, projectId, ref)
        await openPiFeatureDetails(page, projectId, 'area', ref)
        await expect(details.habitatTypeSelect).toHaveValue(URBAN_TREE)
        const conditions = await details.optionTexts(
          details.targetConditionSelect
        )
        const unchanged = [
          details.strategicSignificanceSelect,
          details.enhancedAdvanceYearsSelect,
          details.enhancedDelayYearsSelect
        ]
        const valuesBefore = await Promise.all(
          unchanged.map((select) => select.inputValue())
        )
        const unitsBefore = await details.habitatUnitsText()

        await details.habitatTypeSelect.selectOption(RURAL_TREE)

        await expect(details.habitatTypeSelect).toHaveValue(RURAL_TREE)
        await expect(details.targetConditionSelect).toHaveValue('')
        expect(
          await details.optionTexts(details.targetConditionSelect)
        ).toEqual(conditions)
        await details.assertFixedTreeBroadHabitat(TREE_HABITAT_TYPES)
        await expect(details.lockedValue('Tree size')).toHaveText(
          readOnlyTreeSize(treeSize)
        )
        for (const [i, select] of unchanged.entries()) {
          await expect(select).toHaveValue(valuesBefore[i])
        }
        expect(await details.habitatUnitsText()).toBe(unitsBefore)

        await details.targetConditionSelect.selectOption(condition)
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'area')
        expect(await areaRowByRef(page, projectId, ref)).toMatchObject({
          Status: STATUS_COMPLETE,
          Units: rowBefore.Units,
          'Broad habitat': INDIVIDUAL_TREES,
          'Habitat type': RURAL_TREE,
          'Target condition': rowBefore['Target condition']
        })
        const linesAfter = await treeLines()
        const moved = Number(rowBefore.Units)
        expect(
          Math.abs(linesAfter[RURAL_TREE] - linesBefore[RURAL_TREE] - moved)
        ).toBeLessThanOrEqual(UNITS_DIFFERENCE_TOLERANCE)
        expect(
          Math.abs(linesBefore[URBAN_TREE] - linesAfter[URBAN_TREE] - moved)
        ).toBeLessThanOrEqual(UNITS_DIFFERENCE_TOLERANCE)
        expect(await baselineTree()).toEqual(baselineBefore)

        await openPiFeatureDetails(page, projectId, 'area', ref)
        await expect(details.habitatTypeSelect).toHaveValue(RURAL_TREE)
        await expect(details.lockedValue('Tree size')).toHaveText(
          readOnlyTreeSize(treeSize)
        )
      }
    )
  })

  // ─── BNG Service template Created tree with no habitat type (BMD-1211) ─────

  test.describe(
    'Post-intervention habitat details — BNG Service template Created tree with no habitat type',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      let projectId
      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          TREE_CREATED_NO_HABITAT_TYPE
        ))
      })

      // BMD-1211 AC2 and AC3 Scenario B. Sole journey witness for a tree
      // imported with no habitat type: only such a tree offers the default
      // option, as a tree with a saved type has none (BMD-1172). The
      // frontend's created-tree-details.test.js covers the in-page script
      // against a made-up reference; it cannot show that a real import of a
      // blank-type tree renders this way.
      test('a Created tree with no habitat type keeps its broad habitat fixed, offering every tree habitat type from the default option and back', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const withDefault = ['Choose habitat type', ...TREE_HABITAT_TYPES]
        await openPiFeatureDetails(page, projectId, 'area', 'T005')

        await details.assertFixedTreeBroadHabitat(withDefault)
        await expect(details.habitatTypeSelect).toHaveValue('')

        await details.habitatTypeSelect.selectOption(URBAN_TREE)
        await details.habitatTypeSelect.selectOption('')
        await details.assertFixedTreeBroadHabitat(withDefault)
        await details.habitatTypeSelect.selectOption(RURAL_TREE)
        await expect(details.habitatTypeSelect).toHaveValue(RURAL_TREE)
      })
    }
  )

  // ─── BNG Service template Enhanced trees switched on import (BMD-1243) ─────

  test.describe(
    'Post-intervention habitat details — BNG Service template Enhanced trees switched on import',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      let projectId
      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } =
          await getTreeEnhancedSwitchedSettingProject(browser))
      })

      // BMD-1243 AC4. Sole journey witness for an Enhanced tree switched to
      // the other setting by its file, rather than by a save on the page. The
      // backend's import-upload-file.test.js runs the same file shape through
      // the real import, both ways, but never renders it; the switch test in
      // › BNG Service template area habitat and tree saves reaches it through
      // the save route instead. Deleting this leaves no check that an
      // imported switch reaches the grids, the trading summary or the page.
      test('an Enhanced tree its file switches to the other setting is imported in it, at its baseline size, its baseline tree keeping its own', async ({
        page,
        areaBaselinePage,
        areaTradingSummaryPage,
        postInterventionHabitatDetailsPage: details
      }) => {
        for (const { ref, enhanced } of SERVICE_TEMPLATE_SWITCHED_TREES) {
          expect(await areaRowByRef(page, projectId, ref), ref).toMatchObject({
            Status: STATUS_COMPLETE,
            Size: SMALL_TREE_SIZE,
            'Broad habitat': INDIVIDUAL_TREES,
            'Habitat type': enhanced
          })
        }

        await areaBaselinePage.open(projectId)
        for (const { ref, baseline } of SERVICE_TEMPLATE_SWITCHED_TREES) {
          expect(await areaBaselinePage.rowValues(ref), ref).toMatchObject({
            size: SMALL_TREE_SIZE,
            habitatType: baseline
          })
        }

        await areaTradingSummaryPage.open(projectId)
        const grid = await areaTradingSummaryPage.readGridContaining(
          areaTradingSummaryPage.mediumSection,
          URBAN_TREE
        )
        expect(grid.rows).toEqual(SWITCHED_TREE_LINES)

        await openPiFeatureDetails(page, projectId, 'area', 'T001')
        await details.assertFixedTreeBroadHabitat(TREE_HABITAT_TYPES)
        await expect(details.habitatTypeSelect).toHaveValue(RURAL_TREE)
      })
    }
  )

  // ─── BNG Service template Created tree size (BMD-1129) ─────────────────────
  // size-and-setting.gpkg plants two Created trees of each size class. Each
  // test saves its own tree and checks the totals by how far they move, so
  // neither depends on the other running first; a failed test restarts the
  // worker, whose beforeAll builds a fresh copy for its retry.

  test.describe(
    'Post-intervention habitat details — BNG Service template Created tree size',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      let projectId
      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          TREE_SIZES
        ))
      })

      // BMD-1129 AC4 Scenario A, and AC3 Scenario A: choosing a size changes
      // nothing on the page until Save. The backend's re-pricing is
      // route-tested with a mocked store (post-intervention-tree-edit.test.js);
      // its integration test (habitats.test.js) saves a tree's urban/rural
      // type, not its size class, so this is the only real save of a new size.
      test('saving a Created tree in a new size class re-prices it at that size, changing nothing until Save', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const before = await createdTreeRowAndTotals(page, projectId, 'T015')
        await openPiFeatureDetails(page, projectId, 'area', 'T015')
        await expect(details.treeSizeSelect).toHaveValue('Very large')
        const pageBefore = await createdTreeValues(details)

        await details.treeSizeSelect.selectOption('Small')
        expect(await createdTreeValues(details)).toEqual(pageBefore)
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'area')
        const after = await createdTreeRowAndTotals(page, projectId, 'T015')
        expect(after.row).toEqual({
          ...before.row,
          Size: '0.0041ha',
          Units: after.row.Units,
          Status: STATUS_COMPLETE
        })
        const units = createdTreeUnits({ ...before.row, Size: after.row.Size })
        expect(Math.abs(Number(after.row.Units) - units)).toBeLessThanOrEqual(
          unitsTolerance(units)
        )
        expect(before.sizeTotal - after.sizeTotal).toBeCloseTo(
          hectares(before.row.Size) - hectares(after.row.Size),
          6
        )
        expect(
          Math.abs(
            before.unitsTotal -
              after.unitsTotal -
              (Number(before.row.Units) - Number(after.row.Units))
          )
        ).toBeLessThanOrEqual(UNITS_DIFFERENCE_TOLERANCE)

        await openPiFeatureDetails(page, projectId, 'area', 'T015')
        await expect(details.treeSizeSelect).toHaveValue('Small')
        await expect(details.lockedValue('Size (hectares)')).toHaveText(
          '0.0041'
        )
      })

      // BMD-1129 AC4 Scenario B and AC2. Sole witness for backend PR #785: a
      // Created tree saved with no size class is Incomplete with 0 units, and
      // keeps its size and derived values. Only the route test
      // (post-intervention-tree-edit.test.js, mocked store) checks the save,
      // and the frontend's controller-created-tree.test.js renders "No data"
      // from a mocked tree. Do not delete without a PUT
      // /post-intervention/trees/{id} case clearing treeSize in the backend's
      // integration-tests/habitats.test.js, and a journey check elsewhere of
      // the cleared tree's page.
      test('saving a Created tree with no size class makes it Incomplete with zero units, keeping its size and derived values', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const before = await createdTreeRowAndTotals(page, projectId, 'T016')
        await openPiFeatureDetails(page, projectId, 'area', 'T016')
        const pageBefore = await createdTreeValues(details)

        await details.treeSizeSelect.selectOption('')
        expect(await createdTreeValues(details)).toEqual(pageBefore)
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'area')
        const after = await createdTreeRowAndTotals(page, projectId, 'T016')
        expect(after.row).toEqual({
          ...before.row,
          Units: '0.00',
          Status: STATUS_INCOMPLETE
        })
        expect(after.sizeTotal).toBe(before.sizeTotal)
        expect(
          Math.abs(
            before.unitsTotal - after.unitsTotal - Number(before.row.Units)
          )
        ).toBeLessThanOrEqual(UNITS_DIFFERENCE_TOLERANCE)

        await openPiFeatureDetails(page, projectId, 'area', 'T016')
        await expect(details.treeSizeSelect).toHaveValue('')
        await expect(details.lockedValue('Size (hectares)')).toHaveText(NO_DATA)
        await expect(details.habitatUnitsValue).toHaveText(NO_DATA)
        await expect(details.saveButton).toBeVisible()

        // Saved Very large again, the tree with no size class is priced as
        // before.
        await details.treeSizeSelect.selectOption('Very large')
        await details.saveButton.click()
        await expectOnPiPage(page, projectId, 'area')
        expect(await createdTreeRowAndTotals(page, projectId, 'T016')).toEqual(
          before
        )
      })
    }
  )

  // The PI and baseline rows both spell H034 '   H034   '. The heading
  // carries the ref as saved, so it proves the trim, and the parent's
  // heading that the baseline row was trimmed too. A BNG Service template
  // feature finds its parent by id, so the link does not depend on the
  // trimmed refs matching.
  test.describe(
    'Post-intervention habitat details — BNG Service template habitat reference cleaning',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      let projectId
      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          LONG_AND_PADDED_REFS
        ))
      })

      test('saves a padded ref trimmed, and a 99-character ref and one with letters outside ASCII whole, each linked to its parent', async ({
        page,
        postInterventionHabitatDetailsPage: details,
        baselineHabitatDetailsPage
      }) => {
        for (const ref of [
          SERVICE_TEMPLATE_PADDED_REF,
          SERVICE_TEMPLATE_NON_ASCII_REF,
          SERVICE_TEMPLATE_LONGEST_REF
        ]) {
          const name = gridRefName(ref)
          const { unitPage, label } = await openPiTabFor(
            page,
            projectId,
            'area',
            name
          )
          expect(label, ref).toBe(RETAINED)
          await unitPage.refLink(label, name).click()

          expect(await details.rawHeadingText(), ref).toBe(`Habitat ${ref}`)
          await expect(details.habitatReferenceInput, ref).toHaveValue(ref)
          await details.viewBaselineLink.click()
          await expect(page).toHaveURL(BASELINE_DETAILS_URL_PATTERN)
          expect(await baselineHabitatDetailsPage.rawHeadingText(), ref).toBe(
            `Habitat ${ref}`
          )
          await expect(
            baselineHabitatDetailsPage.lockedValue('Habitat reference'),
            ref
          ).toHaveText(ref)
        }
      })
    }
  )

  // ─── BNG Service template features (BMD-1088 AC7) ───────────────────────────

  test.describe(
    'Post-intervention habitat details — BNG Service template features',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      let project
      test.beforeAll(async ({ browser }) => {
        project = await getDefaultSiteProject(browser)
      })

      test('"View baseline details" opens the baseline feature each one names as its parent', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        for (const {
          type,
          ref,
          parentHeading
        } of SERVICE_TEMPLATE_BASELINE_LINKS) {
          await openPiFeatureDetails(page, project.id, type, ref)
          await expect(piDetailsHeading(page, ref), ref).toBeVisible()

          await details.viewBaselineLink.click()
          await expect(page).toHaveURL(BASELINE_DETAILS_URL_PATTERN)
          await expect(
            page.getByRole('heading', { name: parentHeading, exact: true }),
            ref
          ).toBeVisible()
        }
      })

      test('a Created feature, and one with no parent, has no "View baseline details" link', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        for (const { type, ref } of SERVICE_TEMPLATE_UNLINKED) {
          await openPiFeatureDetails(page, project.id, type, ref)
          await expect(piDetailsHeading(page, ref), ref).toBeVisible()
          await expect(details.viewBaselineLink, ref).toBeHidden()
        }
      })

      // BMD-1211 AC1 and BMD-1129 AC1 and AC6. The frontend's controller
      // tests render the fixed broad habitat and the tree size from a mocked
      // tree; this is the only check that a real tree, Created and Enhanced,
      // reaches the page that way. BMD-1243: the Enhanced T001 offers both
      // tree habitat types too.
      test('a Created or Enhanced tree shows its broad habitat as fixed text, offering only tree habitat types, and its tree size, editable only when Created', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        for (const {
          ref,
          habitatTypes,
          treeSize,
          sizeEditable
        } of SERVICE_TEMPLATE_FIXED_BROAD_TREES) {
          await openPiFeatureDetails(page, project.id, 'area', ref)
          await expect(piDetailsHeading(page, ref), ref).toBeVisible()
          await details.assertFixedTreeBroadHabitat(habitatTypes)
          await expect(details.habitatTypeSelect, ref).toHaveValue(URBAN_TREE)

          if (sizeEditable) {
            await expect(details.treeSizeSelect, ref).toHaveValue(treeSize)
            expect(
              await details.optionTexts(details.treeSizeSelect),
              ref
            ).toEqual(TREE_SIZE_OPTION_TEXTS)
          } else {
            await expect(details.lockedValue('Tree size'), ref).toHaveText(
              readOnlyTreeSize(treeSize)
            )
            await expect(details.treeSizeSelect, ref).toHaveCount(0)
          }
          const [intervention, treeSizeTop, size] =
            await details.verticalPositions(
              details.interventionKey,
              sizeEditable ? details.treeSizeSelect : details.treeSizeKey,
              details.sizeHectaresKey
            )
          expect(treeSizeTop, ref).toBeGreaterThan(intervention)
          expect(treeSizeTop, ref).toBeLessThan(size)
          await expect(details.numberOfTreesKey, ref).toHaveCount(0)
        }
      })

      test("a Retained feature shows its parent's comment as its supporting information", async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        for (const {
          type,
          ref,
          comment
        } of SERVICE_TEMPLATE_RETAINED_COMMENTS) {
          await openPiFeatureDetails(page, project.id, type, ref)
          await expect(piDetailsHeading(page, ref), ref).toBeVisible()
          await expect(details.supportingInformationValue, ref).toHaveText(
            comment
          )
        }
      })
    }
  )

  // ─── BNG Service template edit forms (BMD-1088) ─────────────────────────────

  test.describe(
    'Post-intervention habitat details — BNG Service template edits',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      // Its own copy of the default site: these tests save edits, which the
      // shared read-only project must not see. Each edits a different feature,
      // so they do not depend on one another and need no serial mode: a failed
      // test restarts the worker, whose beforeAll builds a fresh copy, so a
      // retry still finds the saved significance it starts from.
      let projectId
      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          DEFAULT_SITE
        ))
      })

      for (const edit of SERVICE_TEMPLATE_SIGNIFICANCE_EDITS) {
        test(`${edit.category} ${edit.feature} ${edit.ref} saved at ${edit.to} strategic significance recalculates its units, its row and the total`, async ({
          page,
          postInterventionHabitatDetailsPage: details
        }) => {
          await openPiTabFor(page, projectId, edit.type, edit.ref)
          const totalBefore = await piTileUnits(page, edit.type)

          await openPiFeatureDetails(page, projectId, edit.type, edit.ref)
          await expect(details.strategicSignificanceSelect).toHaveValue(
            edit.from
          )
          await details.strategicSignificanceSelect.selectOption(edit.to)
          await details.saveButton.click()

          await expectOnPiPage(page, projectId, edit.type)
          const totalAfter = await piTileUnits(page, edit.type)
          expect(
            Math.abs(totalAfter - (totalBefore - edit.before + edit.after))
          ).toBeLessThan(TILE_ROUNDING)

          const { unitPage, label } = await openPiTabFor(
            page,
            projectId,
            edit.type,
            edit.ref
          )
          expect(label).toBe(edit.category)
          expect(await unitPage.rowByRef(label, edit.ref)).toMatchObject({
            Status: STATUS_COMPLETE,
            Units: edit.after.toFixed(2),
            'Strategic significance': SIGNIFICANCE_DISPLAY[edit.to],
            // BMD-1211 AC4: a tree is saved as Individual trees.
            ...(edit.feature === 'tree' && {
              'Broad habitat': INDIVIDUAL_TREES
            })
          })
        })
      }
    }
  )

  // ─── BNG Service template hedgerows and watercourses (BMD-1088) ─────────────
  // Hedgerows and watercourses, on BNG Service template features. A feature that gets worse is Created, in its own type,
  // naming its parent; a Retained one is renamed alone. The read-only tests
  // share the default site (and trading-all-met for its Enhanced hedgerow);
  // the saves have their own copy below.

  test.describe(
    'Post-intervention habitat details — BNG Service template hedgerows',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      test(
        'a Retained hedgerow is headed "Habitat" and its reference, with its saved values read-only and only its reference editable',
        { tag: '@smoke' },
        async ({
          browser,
          page,
          postInterventionHabitatDetailsPage: details
        }) => {
          const shared = await getDefaultSiteProject(browser)
          const units = await unitsByRef(
            page,
            shared.id,
            'hedgerow',
            ST_RETAINED_HEDGEROW_REF
          )
          await openPiFeatureDetails(
            page,
            shared.id,
            'hedgerow',
            ST_RETAINED_HEDGEROW_REF
          )

          await expect(
            page.getByRole('heading', {
              name: `Habitat ${ST_RETAINED_HEDGEROW_REF}`,
              exact: true
            })
          ).toBeVisible()
          await expect(details.caption).toHaveText(shared.name)
          await expect(details.viewOnlyHeading).toBeVisible()
          await expect(details.interventionKey).toBeVisible()
          await expect(page.getByText(RETAINED, { exact: true })).toBeVisible()
          await expect(details.sizeKilometresKey).toBeVisible()
          await expect(details.stackedSizeValue).toHaveText(
            /^\s*0\.3569333\s*$/
          )
          await expect(details.lengthKey).toBeHidden()
          await expect(details.broadHabitatKey).toBeHidden()
          await expect(details.sizeHectaresKey).toBeHidden()
          await expect(details.habitatTypeKey).toBeVisible()
          await expect(
            page.getByText(NATIVE_HEDGEROW_WITH_TREES, { exact: true })
          ).toBeVisible()
          await expect(
            page.getByText('Medium (4)', { exact: true })
          ).toBeVisible()
          await expect(
            page.getByText('Moderate (2)', { exact: true })
          ).toBeVisible()
          await expect(details.strategicSignificanceValue).toBeVisible()
          await expect(details.habitatUnitsValue).toHaveText(units)
          await details.assertRetainedRefForm({ ref: ST_RETAINED_HEDGEROW_REF })
          await expect(details.habitatTypeSelect).toBeHidden()

          await details.backLink.click()
          await expectOnPiPage(page, shared.id, 'hedgerow')
        }
      )

      // Its parent's condition is Good, so the time to target names the
      // transition.
      test('a hedgerow that gets worse renders the Created hedgerow form with the transition from its parent', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        const units = await unitsByRef(
          page,
          shared.id,
          'hedgerow',
          ST_WORSE_HEDGEROW_REF
        )
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_WORSE_HEDGEROW_REF
        )

        await details.assertCreatedHedgerowEditForm({
          ref: ST_WORSE_HEDGEROW_REF
        })
        await expectCreatedAreaSelections(details, {
          type: 'Native hedgerow',
          significance: 'Low',
          condition: 'Moderate'
        })
        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          HEDGEROW_CREATION_OPTIONS
        )
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(HEDGEROW_CREATION_CONDITIONS)
        await expect(details.createdLengthValue).toHaveText('0.05454062km')
        await expect(details.standardTimeToTargetValue).toHaveText(
          'Good to Moderate - 5 years'
        )
        await expect(details.standardTimeToTargetValue).not.toContainText(
          STALE_TIME_TO_TARGET_TEXT
        )
        // Recorded as Created, it links to no baseline, though it degrades one.
        await expect(details.viewBaselineLink).toBeHidden()
        await expect(details.habitatUnitsValue).toHaveText(units)
      })

      test('a Created hedgerow with no parent shows its section-2 values and units delivered', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_CREATED_HEDGEROW_REF
        )

        await details.assertCreatedHedgerowEditForm({
          ref: ST_CREATED_HEDGEROW_REF
        })
        await details.assertCreatedAbsentBaselineValues({
          projectName: shared.name,
          timeToTarget: CREATED_LINEAR_HEDGEROW_TIME_TO_TARGET,
          units: ST_CREATED_HEDGEROW_UNITS
        })
        await expectCreatedHedgerowSelections(details, {
          habitatType: NATIVE_HEDGEROW_WITH_TREES,
          condition: 'Good',
          significance: 'Low'
        })
        await expect(details.createdLengthValue).toHaveText('0.3500455km')
        await expect(details.viewBaselineLink).toBeHidden()
        await expectCreatedAreaValues(details, ST_CREATED_HEDGEROW_VALUES)
        await expect(
          details.strategicSignificanceSelect.getByRole('option')
        ).toHaveText(STRATEGIC_SIGNIFICANCE_OPTIONS)
        await expect(details.advanceYearsSelect.getByRole('option')).toHaveText(
          ['Choose advance', ...TIMING_YEARS]
        )
        await expect(details.delayYearsSelect.getByRole('option')).toHaveText([
          'Choose delay',
          ...TIMING_YEARS
        ])
      })

      // HG015 with no target condition, advance or delay: saved Incomplete,
      // its type and significance kept, and its blank timing saved as 0
      // (BMD-1207).
      test('an incomplete Created hedgerow shows its saved values, default options and zero units', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getSharedProject(
          browser,
          'st-created-hedgerow-incomplete',
          { piFile: CREATED_HEDGEROW_INCOMPLETE },
          async () => ({})
        )
        expect(
          await hedgerowRowByRef(page, shared.id, ST_CREATED_HEDGEROW_REF)
        ).toMatchObject({ Status: STATUS_INCOMPLETE, Units: '0.00' })
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_CREATED_HEDGEROW_REF
        )

        await expect(details.habitatReferenceInput).toHaveValue(
          ST_CREATED_HEDGEROW_REF
        )
        await expectCreatedAreaSelections(details, {
          ...ST_CREATED_HEDGEROW_SELECTIONS,
          condition: '',
          advance: '0',
          delay: '0'
        })
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(HEDGEROW_CREATION_CONDITIONS)
        await expectCreatedAreaValues(details, {
          ...ST_CREATED_HEDGEROW_VALUES,
          standardTime: '',
          finalTime: '',
          applied: ''
        })
        await expect(details.standardTimeToTargetKey).toBeVisible()
        await expect(details.finalTimeToTargetMultiplierKey).toBeVisible()
        await expect(details.habitatUnitsValue).toHaveText('0.00')
        await expect(details.saveButton).toBeVisible()
        await expect(details.uploadFileButton).toBeVisible()
      })

      test('choosing a Created hedgerow type resets the target condition and shows its values, and clearing it blanks them', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_CREATED_HEDGEROW_REF
        )

        await details.habitatTypeSelect.selectOption('Native hedgerow')
        await expectCreatedAreaSelections(details, {
          ...ST_CREATED_HEDGEROW_SELECTIONS,
          type: 'Native hedgerow',
          condition: ''
        })
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(HEDGEROW_CREATION_CONDITIONS)
        await expectCreatedAreaValues(details, {
          distinctiveness: 'Low (2)',
          standardTime: '',
          difficulty: 'Low',
          finalTime: '',
          applied: ''
        })

        await details.habitatTypeSelect.selectOption(
          'Non-native and ornamental hedgerow'
        )
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(['Choose target condition', 'Poor (1)'])
        await expect(details.createdFormValue('distinctiveness')).toHaveText(
          'V.Low (1)'
        )

        await details.habitatTypeSelect.selectOption({
          label: 'Choose habitat type'
        })
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(['Choose target condition'])
        await expectCreatedAreaValues(details, {
          distinctiveness: '',
          standardTime: '',
          difficulty: '',
          finalTime: '',
          applied: ''
        })
        await expect(details.habitatUnitsValue).toHaveText(
          ST_CREATED_HEDGEROW_UNITS
        )
      })

      test('choosing and clearing a Created hedgerow target condition updates only the time to target', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_CREATED_HEDGEROW_REF
        )

        await details.targetConditionSelect.selectOption('Moderate')
        await expectCreatedAreaValues(details, {
          ...ST_CREATED_HEDGEROW_VALUES,
          standardTime: 'Moderate - 10 years',
          finalTime: '10 years (0.700)'
        })

        await details.targetConditionSelect.selectOption({
          label: 'Choose target condition'
        })
        await expectCreatedAreaValues(details, {
          ...ST_CREATED_HEDGEROW_VALUES,
          standardTime: '',
          finalTime: '',
          applied: ''
        })
        await expectCreatedAreaSelections(details, {
          ...ST_CREATED_HEDGEROW_SELECTIONS,
          condition: ''
        })
        await expect(details.habitatUnitsValue).toHaveText(
          ST_CREATED_HEDGEROW_UNITS
        )
      })

      test('advance and delay recalculate a Created hedgerow final time to target', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_CREATED_HEDGEROW_REF
        )
        const finalTime = details.createdFormValue('finalTime')

        await details.delayYearsSelect.selectOption('3')
        await expect(finalTime).toHaveText('23 years (0.441)')
        await details.advanceYearsSelect.selectOption('2')
        await expect(finalTime).toHaveText('')
        await expect(details.errorSummary).toBeHidden()

        await details.delayYearsSelect.selectOption('0')
        await details.advanceYearsSelect.selectOption('5')
        await expect(finalTime).toHaveText('15 years (0.586)')
        await details.advanceYearsSelect.selectOption('30')
        await expect(finalTime).toHaveText('0 years (1.000)')

        await details.advanceYearsSelect.selectOption('0')
        await details.delayYearsSelect.selectOption('30+')
        await expect(finalTime).toHaveText('30+ years (0.320)')
        await details.advanceYearsSelect.selectOption({
          label: 'Choose advance'
        })
        await expectCreatedAreaValues(details, {
          ...ST_CREATED_HEDGEROW_VALUES,
          finalTime: '',
          applied: ''
        })
        await expect(details.habitatUnitsValue).toHaveText(
          ST_CREATED_HEDGEROW_UNITS
        )
      })

      test('Cancel discards the Created hedgerow changes and returns to the hedgerow page', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiTabFor(page, shared.id, 'hedgerow', ST_CREATED_HEDGEROW_REF)
        const totalBefore = await hedgerowPostInterventionUnits(page)
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_CREATED_HEDGEROW_REF
        )

        await details.habitatReferenceInput.fill('Not saved')
        await expectCreatedAreaSelections(
          details,
          ST_CREATED_HEDGEROW_SELECTIONS
        )
        await expectCreatedAreaValues(details, ST_CREATED_HEDGEROW_VALUES)
        await chooseCreatedAreaSelections(details, {
          type: 'Line of trees',
          significance: 'High',
          delay: '4'
        })

        await details.cancelLink.click()

        await expectOnPiPage(page, shared.id, 'hedgerow')
        expect(await hedgerowPostInterventionUnits(page)).toBe(totalBefore)
        expect(
          await hedgerowRowByRef(page, shared.id, ST_CREATED_HEDGEROW_REF)
        ).toMatchObject({
          Units: ST_CREATED_HEDGEROW_UNITS,
          'Habitat type': NATIVE_HEDGEROW_WITH_TREES
        })
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_CREATED_HEDGEROW_REF
        )
        await expect(details.habitatReferenceInput).toHaveValue(
          ST_CREATED_HEDGEROW_REF
        )
        await expectCreatedAreaSelections(
          details,
          ST_CREATED_HEDGEROW_SELECTIONS
        )
      })

      test('a Created hedgerow save breaking both rules shows one error per rule, keeps the input and saves nothing', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_CREATED_HEDGEROW_REF
        )
        const entered = {
          type: 'Native hedgerow',
          significance: 'High',
          condition: 'Poor',
          advance: '2',
          delay: '3'
        }
        await details.habitatReferenceInput.fill('')
        await chooseCreatedAreaSelections(details, entered)

        await details.saveButton.click()

        await expectBothRulesRefused(details, entered)
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_CREATED_HEDGEROW_REF
        )
        await expectCreatedAreaSelections(
          details,
          ST_CREATED_HEDGEROW_SELECTIONS
        )
      })

      test('Upload file leaves unsaved Created hedgerow changes behind without a prompt', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details,
        uploadFilePage
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_CREATED_HEDGEROW_REF
        )
        await details.habitatReferenceInput.fill('Not saved')
        await details.strategicSignificanceSelect.selectOption('High')

        await leaveForUploadFile(page, details, uploadFilePage, shared.id)

        expect(
          await hedgerowRowByRef(page, shared.id, ST_CREATED_HEDGEROW_REF)
        ).toMatchObject({
          Units: ST_CREATED_HEDGEROW_UNITS,
          'Strategic significance': 'Low (1)'
        })
      })

      test(
        'an Enhanced hedgerow opens the hedgerow edit form, offering only valid enhancements of its baseline',
        { tag: '@smoke' },
        async ({
          browser,
          page,
          postInterventionHabitatDetailsPage: details,
          baselineHabitatDetailsPage
        }) => {
          const shared = await getTradingAllMetProject(browser)
          await openPiFeatureDetails(
            page,
            shared.id,
            'hedgerow',
            ST_ENHANCED_HEDGEROW_REF
          )

          await details.assertEnhancedHedgerowEditForm({
            ref: ST_ENHANCED_HEDGEROW_REF
          })
          await expect(details.caption).toHaveText(shared.name)
          await expectCreatedAreaSelections(
            details,
            ST_ENHANCED_HEDGEROW_SELECTIONS
          )
          await expect(
            details.habitatTypeSelect.getByRole('option')
          ).toHaveText(ST_ENHANCED_HEDGEROW_TYPES)
          await expect(
            details.targetConditionSelect.getByRole('option')
          ).toHaveText(['Choose target condition', 'Good (3)', 'Moderate (2)'])
          await expect(
            details.strategicSignificanceSelect.getByRole('option')
          ).toHaveText(STRATEGIC_SIGNIFICANCE_OPTIONS)
          await expect(
            details.advanceYearsSelect.getByRole('option')
          ).toHaveText(['Choose advance', ...TIMING_YEARS])
          await expect(details.delayYearsSelect.getByRole('option')).toHaveText(
            ['Choose delay', ...TIMING_YEARS]
          )
          await expectEnhancedFormValues(details, {
            intervention: ENHANCED,
            size: '0.3335871',
            ...ST_ENHANCED_HEDGEROW_VALUES
          })
          await expect(details.habitatUnitsValue).toHaveText(
            ST_ENHANCED_HEDGEROW_UNITS
          )

          // Unsaved changes are left behind.
          await details.habitatReferenceInput.fill('Not saved')
          await details.viewBaselineLink.click()
          await expect(page).toHaveURL(BASELINE_DETAILS_URL_PATTERN)
          await expect(baselineHabitatDetailsPage.headingTitle).toHaveText(
            `Hedgerow ${ST_ENHANCED_HEDGEROW_REF}`
          )
          await openPiFeatureDetails(
            page,
            shared.id,
            'hedgerow',
            ST_ENHANCED_HEDGEROW_REF
          )
          await expect(details.habitatReferenceInput).toHaveValue(
            ST_ENHANCED_HEDGEROW_REF
          )
        }
      )

      // A Native hedgerow, Poor, can be enhanced in its own type or moved to a
      // Medium one, which takes the metric's G-6 type-to-type time.
      test('the Enhanced hedgerow choices stay within the valid enhancements of the baseline as they change', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getTradingAllMetProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'hedgerow',
          ST_ENHANCED_HEDGEROW_REF
        )

        await details.targetConditionSelect.selectOption('Moderate')
        await expectEnhancedFormValues(details, {
          ...ST_ENHANCED_HEDGEROW_VALUES,
          standardTime: 'Poor to Moderate - 3 years',
          finalTime: '3 years (0.899)'
        })

        await details.habitatTypeSelect.selectOption(NATIVE_HEDGEROW_WITH_TREES)
        await expectCreatedAreaSelections(details, {
          ...ST_ENHANCED_HEDGEROW_SELECTIONS,
          type: NATIVE_HEDGEROW_WITH_TREES,
          condition: ''
        })
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(HEDGEROW_CREATION_CONDITIONS)
        await expectEnhancedFormValues(details, {
          distinctiveness: 'Medium (4)',
          standardTime: '',
          difficulty: 'Low',
          finalTime: '',
          applied: ''
        })

        await details.targetConditionSelect.selectOption('Poor')
        await expectEnhancedFormValues(details, {
          standardTime: 'Poor to Poor - 10 years',
          finalTime: '10 years (0.700)'
        })
        await details.targetConditionSelect.selectOption('Good')
        await expectEnhancedFormValues(details, {
          standardTime: 'Poor to Good - 10 years'
        })

        const finalTime = details.createdFormValue('finalTime', {
          baselineLink: true
        })
        await details.delayYearsSelect.selectOption('2')
        await expect(finalTime).toHaveText('12 years (0.652)')
        await details.advanceYearsSelect.selectOption('2')
        await expect(finalTime).toHaveText('')
        await expect(details.errorSummary).toBeHidden()
        await details.delayYearsSelect.selectOption('0')
        await details.advanceYearsSelect.selectOption('25')
        await expect(finalTime).toHaveText('0 years (1.000)')

        await details.habitatTypeSelect.selectOption({
          label: 'Choose habitat type'
        })
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(['Choose target condition'])
        await expectEnhancedFormValues(details, {
          distinctiveness: '',
          standardTime: '',
          difficulty: '',
          finalTime: '',
          applied: ''
        })
        await expect(details.habitatUnitsValue).toHaveText(
          ST_ENHANCED_HEDGEROW_UNITS
        )
      })

      // The template offers no Medium significance to reject, so the nearest
      // incomplete Enhanced hedgerow is one whose enhancement the Metric does
      // not allow: the import clears every proposed value.
      test('an Enhanced hedgerow whose enhancement was refused on import shows the default options and zero units', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getSharedProject(
          browser,
          'st-enhancement-not-possible',
          { piFile: HEDGEROW_ENHANCEMENT_NOT_POSSIBLE },
          async () => ({})
        )
        expect(await hedgerowRowByRef(page, shared.id, 'HG001')).toMatchObject({
          Status: STATUS_INCOMPLETE,
          Units: '0.00'
        })
        await openPiFeatureDetails(page, shared.id, 'hedgerow', 'HG001')

        await expect(details.habitatReferenceInput).toHaveValue('HG001')
        await expectCreatedAreaSelections(details, {
          type: '',
          significance: '',
          condition: '',
          advance: '',
          delay: ''
        })
        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          ST_ENHANCED_HEDGEROW_TYPES
        )
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(['Choose target condition'])
        await expect(
          details.strategicSignificanceSelect.getByRole('option')
        ).toHaveText(STRATEGIC_SIGNIFICANCE_OPTIONS)
        await expect(details.habitatUnitsValue).toHaveText('0.00')
        await expect(details.saveButton).toBeVisible()
      })
    }
  )

  test.describe(
    'Post-intervention habitat details — BNG Service template watercourses',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      test(
        'a Retained watercourse is headed "Habitat" and its reference, with both encroachments and its saved values read-only and only its reference editable',
        { tag: '@smoke' },
        async ({
          browser,
          page,
          postInterventionHabitatDetailsPage: details
        }) => {
          const shared = await getDefaultSiteProject(browser)
          const units = await unitsByRef(
            page,
            shared.id,
            'watercourse',
            ST_RETAINED_WATERCOURSE_REF
          )
          await openPiFeatureDetails(
            page,
            shared.id,
            'watercourse',
            ST_RETAINED_WATERCOURSE_REF
          )

          await expect(
            page.getByRole('heading', {
              name: `Habitat ${ST_RETAINED_WATERCOURSE_REF}`,
              exact: true
            })
          ).toBeVisible()
          await expect(details.caption).toHaveText(shared.name)
          await expect(details.viewOnlyHeading).toBeVisible()
          await expect(page.getByText(RETAINED, { exact: true })).toBeVisible()
          await expect(details.sizeKilometresKey).toBeVisible()
          // Shorter than its parent: its own length, not the parent's.
          await expect(details.stackedSizeValue).toHaveText(
            /^\s*0\.1067453\s*$/
          )
          await expect(details.lengthKey).toBeHidden()
          await expect(page.getByText('Ditches', { exact: true })).toBeVisible()
          await expect(
            page.getByText('Medium (4)', { exact: true })
          ).toBeVisible()
          await expect(
            page.getByText('Poor (1)', { exact: true })
          ).toBeVisible()
          await expect(details.watercourseEncroachmentKey).toBeVisible()
          await expect(details.riparianEncroachmentKey).toBeVisible()
          await expect(
            page.getByText('No Encroachment (1)', { exact: true })
          ).toBeVisible()
          await expect(
            page.getByText('Major/Minor (0.84)', { exact: true })
          ).toBeVisible()
          await expect(details.stackedStrategicSignificanceKey).toBeVisible()
          await expect(details.strategicSignificanceValue).toBeVisible()
          await expect(details.habitatUnitsValue).toHaveText(units)
          await details.assertRetainedRefForm({
            ref: ST_RETAINED_WATERCOURSE_REF
          })
          await expect(details.watercourseEncroachmentSelect).toBeHidden()
          await expect(details.riparianEncroachmentSelect).toBeHidden()

          await details.backLink.click()
          await expectOnPiPage(page, shared.id, 'watercourse')
        }
      )

      test('"View baseline details" on a Retained watercourse opens its parent', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        const featureId = await featureIdByRef(
          page,
          shared.id,
          'watercourse',
          ST_RETAINED_WATERCOURSE_REF
        )
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_RETAINED_WATERCOURSE_REF
        )

        await details.viewBaselineLink.click()
        await expect(page).toHaveURL(BASELINE_DETAILS_URL_PATTERN)
        expect(new URL(page.url()).searchParams.get('featureId')).not.toBe(
          featureId
        )
        await expect(details.heading).toHaveText(
          `Watercourse ${ST_RETAINED_WATERCOURSE_REF}`
        )
      })

      // An Enhanced watercourse has been edited on the watercourse form since
      // the Enhanced watercourse read-only page gave way to it.
      test('an Enhanced watercourse opens the watercourse edit form, offering only valid enhancements of its baseline', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_ENHANCED_WATERCOURSE_REF
        )

        await details.assertEnhancedWatercourseEditForm({
          ref: ST_ENHANCED_WATERCOURSE_REF
        })
        await expect(details.backLink).toBeVisible()
        await expect(details.caption).toHaveText(shared.name)
        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          ST_ENHANCED_WATERCOURSE_TYPES
        )
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(WATERCOURSE_ENHANCED_CONDITIONS)
        await expect(
          details.watercourseEncroachmentSelect.getByRole('option')
        ).toHaveText(WATERCOURSE_ENCROACHMENTS)
        await expect(
          details.riparianEncroachmentSelect.getByRole('option')
        ).toHaveText(RIPARIAN_ENCROACHMENTS)
        await expect(details.broadHabitatKey).toBeHidden()

        // BMD-1047 AC11. An Enhanced watercourse's link resolves its baseline
        // the way the read-only page did (VIEW_ONLY_BASELINE_KINDS), not by a
        // Created watercourse's parent rules.
        await details.viewBaselineLink.click()
        await expect(page).toHaveURL(BASELINE_DETAILS_URL_PATTERN)
        await expect(details.heading).toHaveText(
          `Watercourse ${ST_ENHANCED_WATERCOURSE_REF}`
        )
      })

      // BMD-1047 AC1 and AC3-AC6, AC10. Only a Culvert baseline offers more
      // than one habitat type, so it is the only one whose Target condition
      // list is rebuilt from the enhancement reference when the type changes.
      // Frontend controller-enhanced-watercourse-edit.test.js renders these
      // lists against a mocked backend, and the client script's tests use
      // made-up reference data, so this is the only proof the real
      // /reference/watercourse-enhancement reaches the page and the previews.
      test('the Enhanced watercourse choices stay within the valid enhancements of a Culvert baseline as they change', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getSharedProject(
          browser,
          'st-watercourse-enhanced-culvert',
          { piFile: WATERCOURSE_ENHANCED_CULVERT },
          async () => ({})
        )
        const units = await unitsByRef(
          page,
          shared.id,
          'watercourse',
          ST_CULVERT_WATERCOURSE_REF
        )
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CULVERT_WATERCOURSE_REF
        )

        await details.assertEnhancedWatercourseEditForm({
          ref: ST_CULVERT_WATERCOURSE_REF
        })
        await expectCreatedAreaSelections(
          details,
          ST_CULVERT_WATERCOURSE_SELECTIONS
        )
        await expectEnhancedFormValues(details, ST_CULVERT_WATERCOURSE_VALUES)
        // Culvert is never an enhanced habitat type.
        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          ST_CULVERT_WATERCOURSE_TYPES
        )
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(AREA_CREATION_CONDITIONS)

        // AC3: a reference change moves nothing else.
        await details.habitatReferenceInput.fill(
          `${ST_CULVERT_WATERCOURSE_REF}-new`
        )
        await expectCreatedAreaSelections(
          details,
          ST_CULVERT_WATERCOURSE_SELECTIONS
        )
        await expectEnhancedFormValues(details, ST_CULVERT_WATERCOURSE_VALUES)

        // AC4: another valid type resets the target condition alone.
        await details.habitatTypeSelect.selectOption('Canals')
        await expectCreatedAreaSelections(details, {
          ...ST_CULVERT_WATERCOURSE_SELECTIONS,
          type: 'Canals',
          condition: ''
        })
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(AREA_CREATION_CONDITIONS)
        await expectEnhancedFormValues(details, {
          distinctiveness: 'Medium (4)',
          standardTime: '',
          difficulty: 'Low',
          finalTime: '',
          applied: ''
        })

        // AC6 and AC10: the fixed 10 years, then advance and delay on top.
        await details.targetConditionSelect.selectOption('Good')
        await expectEnhancedFormValues(details, {
          standardTime: 'Poor to Good - 10 years',
          finalTime: '10 years (0.700)'
        })
        const finalTime = details.createdFormValue('finalTime', {
          baselineLink: true
        })
        await details.delayYearsSelect.selectOption('2')
        await expect(finalTime).toHaveText('12 years (0.652)')
        await details.advanceYearsSelect.selectOption('2')
        await expect(finalTime).toHaveText('')
        await expect(details.errorSummary).toBeHidden()
        await details.delayYearsSelect.selectOption('0')
        await details.advanceYearsSelect.selectOption('25')
        await expect(finalTime).toHaveText('0 years (1.000)')
        await details.targetConditionSelect.selectOption('')
        await expectEnhancedFormValues(details, {
          distinctiveness: 'Medium (4)',
          standardTime: '',
          finalTime: ''
        })

        // AC5: clearing the type empties the target condition list.
        await details.habitatTypeSelect.selectOption('')
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(['Choose target condition'])
        await expectEnhancedFormValues(details, {
          distinctiveness: '',
          standardTime: '',
          difficulty: '',
          finalTime: '',
          applied: ''
        })
        await expect(details.habitatUnitsValue).toHaveText(units)
      })

      // BMD-1047 AC2. The list's 0.00 and Incomplete, and the form's saved
      // selections, are checked on the same project in
      // watercourses-post-intervention.spec.js (BNG Service template blank
      // proposed encroachment). This checks what only the form shows: its
      // lists stay within the valid enhancements of the baseline, and its
      // units read 0.00 (frontend PR#541), which the frontend controller tests
      // render only from a mocked backend.
      test("an incomplete Enhanced watercourse's form offers only valid enhancements and shows zero units", async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared =
          await getWatercourseProposedEncroachmentBlankProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_ENHANCED_WATERCOURSE_REF
        )

        await details.assertEnhancedWatercourseEditForm({
          ref: ST_ENHANCED_WATERCOURSE_REF
        })
        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          ST_ENHANCED_WATERCOURSE_TYPES
        )
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(WATERCOURSE_ENHANCED_CONDITIONS)
        await expect(details.watercourseEncroachmentSelect).toHaveValue('')
        await expect(details.habitatUnitsValue).toHaveText('0.00')
        await expect(details.saveButton).toBeVisible()
      })

      // Re-meandered onto a longer route, it is priced on its own length. In
      // this copy of the default site its encroachments are reduced on both
      // sides, so the form shows, and prices, the proposed ones: Minor (0.8)
      // and No Encroachment/No Encroachment (1), not its baseline's Major and
      // Moderate/Minor.
      test('an Enhanced watercourse shows its own length, its proposed encroachments and its section-2 values', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getSharedProject(
          browser,
          'st-watercourse-encroachment-reduced',
          { piFile: WATERCOURSE_ENCROACHMENT_REDUCED },
          async () => ({})
        )
        const units = await unitsByRef(
          page,
          shared.id,
          'watercourse',
          ST_ENHANCED_WATERCOURSE_REF
        )
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_ENHANCED_WATERCOURSE_REF
        )

        await expectCreatedAreaSelections(details, {
          type: 'Canals',
          significance: 'Low',
          condition: 'Good',
          watercourse: 'Minor',
          riparian: 'No Encroachment/No Encroachment',
          advance: '0',
          delay: '0'
        })
        await expectEnhancedFormValues(details, {
          intervention: ENHANCED,
          size: '0.1439403',
          distinctiveness: 'Medium (4)',
          standardTime: 'Fairly Poor to Good - 6 years',
          difficulty: 'Low',
          finalTime: '6 years (0.808)',
          applied: 'Low (×1)'
        })
        await expect(details.standardTimeToTargetValue).not.toContainText(
          STALE_TIME_TO_TARGET_TEXT
        )
        await expect(details.habitatUnitsValue).toHaveText(units)
        // The backend's units on the proposed encroachments: 0.69 on the
        // default site, with its baseline ones.
        expect(units).toBe('1.23')
      })

      test('a Created watercourse renders the Created edit form', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )

        await details.assertCreatedWatercourseEditForm({
          ref: ST_CREATED_WATERCOURSE_REF
        })
        await expect(details.backLink).toBeVisible()
        await expect(details.caption).toHaveText(shared.name)
        await expect(details.createdLengthValue).toHaveText('0.1300647km')
        await expectCreatedAreaSelections(
          details,
          ST_CREATED_WATERCOURSE_SELECTIONS
        )
        await expect(details.habitatTypeSelect.getByRole('option')).toHaveText(
          WATERCOURSE_CREATION_TYPES
        )
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(AREA_CREATION_CONDITIONS)
        await expect(
          details.strategicSignificanceSelect.getByRole('option')
        ).toHaveText(STRATEGIC_SIGNIFICANCE_OPTIONS)
        await expect(
          details.watercourseEncroachmentSelect.getByRole('option')
        ).toHaveText(WATERCOURSE_ENCROACHMENTS)
        await expect(
          details.riparianEncroachmentSelect.getByRole('option')
        ).toHaveText(RIPARIAN_ENCROACHMENTS)
        await expect(details.advanceYearsSelect.getByRole('option')).toHaveText(
          ['Choose advance', ...TIMING_YEARS]
        )
        await expect(details.delayYearsSelect.getByRole('option')).toHaveText([
          'Choose delay',
          ...TIMING_YEARS
        ])
      })

      // R004 names its parent, so its time to target names the transition,
      // but, being Created, it has no "View baseline details" link.
      test('a Created watercourse whose encroachment alone increases shows its section-2 values and units delivered', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        const units = await unitsByRef(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )

        await expect(details.standardTimeToTargetValue).toHaveText(
          ST_CREATED_WATERCOURSE_VALUES.standardTime
        )
        await expect(details.standardTimeToTargetValue).not.toContainText(
          STALE_TIME_TO_TARGET_TEXT
        )
        await expectCreatedAreaValues(details, ST_CREATED_WATERCOURSE_VALUES)
        // Created, so it links to no baseline, though it names its parent.
        await expect(details.viewBaselineLink).toBeHidden()
        await expect(details.habitatUnitsValue).toHaveText(UNITS_TWO_DP_PATTERN)
        await expect(details.habitatUnitsValue).toHaveText(units)
        expect(units).toBe(ST_CREATED_WATERCOURSE_UNITS)
      })

      test('a Created watercourse with no parent shows its section-2 values and units delivered', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        const units = await unitsByRef(
          page,
          shared.id,
          'watercourse',
          ST_NO_PARENT_WATERCOURSE_REF
        )
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_NO_PARENT_WATERCOURSE_REF
        )

        await details.assertCreatedWatercourseEditForm({
          ref: ST_NO_PARENT_WATERCOURSE_REF
        })
        await details.assertCreatedAbsentBaselineValues({
          projectName: shared.name,
          timeToTarget: 'Poor - 1 years',
          units
        })
        await expect(details.createdLengthValue).toHaveText('0.4317485km')
        await expect(details.viewBaselineLink).toBeHidden()
      })

      // Its condition gets worse with neither advance nor delay. That left it
      // Incomplete until BMD-1207, which saves blank timing as 0 years, so it is
      // priced and Complete, its values kept.
      test('a Created watercourse imported with no advance or delay is saved at 0 years, priced and Complete', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        expect(
          await watercourseRowByRef(
            page,
            shared.id,
            ST_BLANK_TIMING_WATERCOURSE_REF
          )
        ).toMatchObject({
          Status: STATUS_COMPLETE,
          Units: ST_BLANK_TIMING_WATERCOURSE_UNITS
        })
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_BLANK_TIMING_WATERCOURSE_REF
        )

        await expect(details.habitatReferenceInput).toHaveValue(
          ST_BLANK_TIMING_WATERCOURSE_REF
        )
        await expectCreatedAreaSelections(details, {
          type: 'Ditches',
          significance: 'Low',
          condition: 'Poor',
          watercourse: 'Minor',
          riparian: 'Major/Major',
          advance: '0',
          delay: '0'
        })
        await expectCreatedAreaValues(details, {
          distinctiveness: 'Medium (4)',
          standardTime: 'Moderate to Poor - 1 years',
          difficulty: 'Medium',
          finalTime: '1 years (0.965)',
          applied: 'Medium (×0.67)'
        })
        await expect(details.standardTimeToTargetKey).toBeVisible()
        await expect(details.finalTimeToTargetMultiplierKey).toBeVisible()
        await expect(details.habitatUnitsValue).toHaveText(
          ST_BLANK_TIMING_WATERCOURSE_UNITS
        )
        await expect(details.saveButton).toBeVisible()
        await expect(details.uploadFileButton).toBeVisible()
      })

      // A Culvert can only be created to Poor.
      test('choosing a Created watercourse type resets the target condition and shows its values, and clearing it blanks them', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )

        await details.habitatTypeSelect.selectOption('Culvert')
        await expectCreatedAreaSelections(details, {
          ...ST_CREATED_WATERCOURSE_SELECTIONS,
          type: 'Culvert',
          condition: ''
        })
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(['Choose target condition', 'Poor (1)'])
        await expectCreatedAreaValues(details, {
          distinctiveness: 'Low (2)',
          standardTime: '',
          difficulty: 'Medium',
          finalTime: '',
          applied: ''
        })

        await details.habitatTypeSelect.selectOption({
          label: 'Choose habitat type'
        })
        await expect(
          details.targetConditionSelect.getByRole('option')
        ).toHaveText(['Choose target condition'])
        await expectCreatedAreaValues(details, {
          distinctiveness: '',
          standardTime: '',
          difficulty: '',
          finalTime: '',
          applied: ''
        })
        await expect(details.habitatUnitsValue).toHaveText(
          ST_CREATED_WATERCOURSE_UNITS
        )
      })

      test('choosing and clearing a Created watercourse target condition updates only the time to target', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )

        // With its 10 years in advance, any time to target up to 10 years
        // reads "0 years (1.000)", so clear them first.
        await details.advanceYearsSelect.selectOption('0')
        await details.targetConditionSelect.selectOption('Good')
        await expectCreatedAreaValues(details, {
          ...ST_CREATED_WATERCOURSE_VALUES,
          standardTime: 'Fairly Poor to Good - 10 years',
          finalTime: '10 years (0.700)',
          applied: 'Medium (×0.67)'
        })

        await details.targetConditionSelect.selectOption({
          label: 'Choose target condition'
        })
        await expectCreatedAreaValues(details, {
          ...ST_CREATED_WATERCOURSE_VALUES,
          standardTime: '',
          finalTime: '',
          applied: ''
        })
        await expectCreatedAreaSelections(details, {
          ...ST_CREATED_WATERCOURSE_SELECTIONS,
          condition: '',
          advance: '0'
        })
        await expect(details.habitatUnitsValue).toHaveText(
          ST_CREATED_WATERCOURSE_UNITS
        )
      })

      test('a Created watercourse strategic significance and each encroachment change alone, with no derived value changing', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )

        await details.strategicSignificanceSelect.selectOption('High')
        await details.watercourseEncroachmentSelect.selectOption('Major')
        await expectCreatedAreaSelections(details, {
          ...ST_CREATED_WATERCOURSE_SELECTIONS,
          significance: 'High',
          watercourse: 'Major'
        })
        await details.riparianEncroachmentSelect.selectOption('Minor/Minor')
        await expect(details.watercourseEncroachmentSelect).toHaveValue('Major')

        await details.watercourseEncroachmentSelect.selectOption({
          label: 'Choose watercourse encroachment'
        })
        await expect(details.riparianEncroachmentSelect).toHaveValue(
          'Minor/Minor'
        )
        await details.riparianEncroachmentSelect.selectOption({
          label: 'Choose riparian encroachment'
        })
        await details.strategicSignificanceSelect.selectOption({
          label: 'Choose strategic significance'
        })
        await expectCreatedAreaSelections(details, {
          ...ST_CREATED_WATERCOURSE_SELECTIONS,
          significance: '',
          watercourse: '',
          riparian: ''
        })
        await expectCreatedAreaValues(details, ST_CREATED_WATERCOURSE_VALUES)
        await expect(details.habitatUnitsValue).toHaveText(
          ST_CREATED_WATERCOURSE_UNITS
        )
      })

      test('advance and delay recalculate a Created watercourse final time to target', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )
        const finalTime = details.createdFormValue('finalTime')

        await details.advanceYearsSelect.selectOption('0')
        await details.delayYearsSelect.selectOption('3')
        await expect(finalTime).toHaveText('5 years (0.837)')
        await details.advanceYearsSelect.selectOption('2')
        await expect(finalTime).toHaveText('')
        await expect(details.errorSummary).toBeHidden()

        await details.delayYearsSelect.selectOption('0')
        await details.advanceYearsSelect.selectOption('30')
        await expect(finalTime).toHaveText('0 years (1.000)')

        await details.advanceYearsSelect.selectOption('0')
        await details.delayYearsSelect.selectOption('30+')
        await expect(finalTime).toHaveText('30+ years (0.320)')
        await details.advanceYearsSelect.selectOption({
          label: 'Choose advance'
        })
        await expectCreatedAreaValues(details, {
          ...ST_CREATED_WATERCOURSE_VALUES,
          finalTime: '',
          applied: ''
        })
        await expect(details.habitatUnitsValue).toHaveText(
          ST_CREATED_WATERCOURSE_UNITS
        )
      })

      test('Cancel discards the Created watercourse changes and returns to the watercourse page', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiTabFor(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )
        const totalBefore = await watercoursePostInterventionUnits(page)
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )

        await details.habitatReferenceInput.fill('Not saved')
        await expectCreatedAreaSelections(
          details,
          ST_CREATED_WATERCOURSE_SELECTIONS
        )
        await expectCreatedAreaValues(details, ST_CREATED_WATERCOURSE_VALUES)
        await chooseCreatedAreaSelections(details, {
          type: 'Canals',
          significance: 'High',
          watercourse: 'Major',
          delay: '4'
        })

        await details.cancelLink.click()

        await expectOnPiPage(page, shared.id, 'watercourse')
        expect(await watercoursePostInterventionUnits(page)).toBe(totalBefore)
        expect(
          await watercourseRowByRef(page, shared.id, ST_CREATED_WATERCOURSE_REF)
        ).toMatchObject({
          Units: ST_CREATED_WATERCOURSE_UNITS,
          'Habitat type': ST_CREATED_WATERCOURSE_SELECTIONS.type
        })
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )
        await expect(details.habitatReferenceInput).toHaveValue(
          ST_CREATED_WATERCOURSE_REF
        )
        await expectCreatedAreaSelections(
          details,
          ST_CREATED_WATERCOURSE_SELECTIONS
        )
      })

      test('a Created watercourse save breaking both rules shows one error per rule, keeps the input and saves nothing', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )
        const entered = {
          type: 'Canals',
          significance: 'High',
          condition: 'Poor',
          watercourse: 'Major',
          riparian: 'Moderate/Minor',
          advance: '2',
          delay: '3'
        }
        await details.habitatReferenceInput.fill('')
        await chooseCreatedAreaSelections(details, entered)

        await details.saveButton.click()

        await expectBothRulesRefused(details, entered)
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )
        await expectCreatedAreaSelections(
          details,
          ST_CREATED_WATERCOURSE_SELECTIONS
        )
      })

      test('Upload file leaves unsaved Created watercourse changes behind without a prompt', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details,
        uploadFilePage
      }) => {
        const shared = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(
          page,
          shared.id,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )
        await details.habitatReferenceInput.fill('Not saved')
        await details.strategicSignificanceSelect.selectOption('High')
        await details.watercourseEncroachmentSelect.selectOption('Major')

        await leaveForUploadFile(page, details, uploadFilePage, shared.id)

        expect(
          await watercourseRowByRef(page, shared.id, ST_CREATED_WATERCOURSE_REF)
        ).toMatchObject({
          Units: ST_CREATED_WATERCOURSE_UNITS,
          'Strategic significance': 'Low (1)',
          'Watercourse encroachment': expect.stringMatching(/^Minor/)
        })
      })
    }
  )

  test.describe(
    'Post-intervention habitat details — BNG Service template hedgerow and watercourse saves',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      // Its own copy of the default site, as the edits above have. Each test
      // saves a different feature and reads the total it starts from, so none
      // depends on another, and a retry's fresh copy serves it as well. The
      // units are the backend's for the same save, replayed through its PUT
      // route's payload schema, edit check and applyFeatureUpdate.
      let projectId
      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          DEFAULT_SITE
        ))
      })

      test(
        'saves a Created hedgerow reference and target condition and reloads the edited row',
        { tag: '@happy-path' },
        async ({ page, postInterventionHabitatDetailsPage: details }) => {
          // Within the grids' 10 characters, so it is shown whole.
          const updatedRef = 'HG009 new'
          await openPiFeatureDetails(page, projectId, 'hedgerow', 'HG009')
          await details.habitatReferenceInput.fill(updatedRef)
          await details.targetConditionSelect.selectOption('Moderate')
          await details.saveButton.click()

          await expectOnPiPage(page, projectId, 'hedgerow')
          // 0.3157582 km of Line of trees - associated with bank or ditch,
          // Moderate over 20 years: 0.3157582 x 2 x 2 x 1 x 0.4903952635.
          expect(
            await unitsByRef(page, projectId, 'hedgerow', updatedRef)
          ).toBe('0.62')
          await openPiFeatureDetails(page, projectId, 'hedgerow', updatedRef)
          await expect(details.habitatReferenceInput).toHaveValue(updatedRef)
          await expect(details.targetConditionSelect).toHaveValue('Moderate')
          await expect(details.habitatUnitsValue).toHaveText('0.62')
        }
      )

      test('saving a complete Created hedgerow edit recalculates the row, the units and the total', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const editedRef = `${ST_CREATED_HEDGEROW_REF}-new`
        // Species-rich native hedgerow (Medium 4), Moderate (2), Low (1),
        // delay 2 on 5 years: 0.3500455 x 4 x 2 x 1 x 0.7792758067.
        const expectedUnits = 2.1823
        await openPiTabFor(page, projectId, 'hedgerow', ST_CREATED_HEDGEROW_REF)
        const totalBefore = await hedgerowPostInterventionUnits(page)
        await openPiFeatureDetails(
          page,
          projectId,
          'hedgerow',
          ST_CREATED_HEDGEROW_REF
        )

        await details.habitatReferenceInput.fill(editedRef)
        await chooseCreatedAreaSelections(details, {
          type: 'Species-rich native hedgerow',
          significance: 'Low',
          condition: 'Moderate',
          delay: '2'
        })
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'hedgerow')
        const totalAfter = await hedgerowPostInterventionUnits(page)
        expect(
          Math.abs(
            totalAfter -
              (totalBefore - ST_CREATED_HEDGEROW_EXACT_UNITS + expectedUnits)
          )
        ).toBeLessThan(TILE_ROUNDING)
        expect(
          await hedgerowRowByRef(page, projectId, editedRef)
        ).toMatchObject({
          Status: STATUS_COMPLETE,
          Units: expectedUnits.toFixed(2),
          'Habitat type': 'Species-rich native hedgerow',
          Distinctiveness: 'Medium (4)',
          'Strategic significance': 'Low (1)',
          'Target condition': 'Moderate (2)',
          Delay: '2 years',
          'Final time to target': '7 years (0.779)'
        })

        await openPiFeatureDetails(page, projectId, 'hedgerow', editedRef)
        await expect(details.habitatReferenceInput).toHaveValue(editedRef)
        await expectCreatedAreaSelections(details, {
          type: 'Species-rich native hedgerow',
          significance: 'Low',
          condition: 'Moderate',
          advance: '0',
          delay: '2'
        })
        await expect(details.habitatUnitsValue).toHaveText(
          expectedUnits.toFixed(2)
        )
      })

      test('saving a Created hedgerow with the target condition cleared shows zero units and leaves it out of the total', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        // HG014: 0.429584 km of Non-native and ornamental hedgerow, Poor, High,
        // created a year in advance: 0.429584 x 1 x 1 x 1.15.
        const ref = 'HG014'
        const unitsBefore = 0.494
        expect(await hedgerowRowByRef(page, projectId, ref)).toMatchObject({
          Status: STATUS_COMPLETE
        })
        const totalBefore = await hedgerowPostInterventionUnits(page)
        await openPiFeatureDetails(page, projectId, 'hedgerow', ref)

        await details.targetConditionSelect.selectOption({
          label: 'Choose target condition'
        })
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'hedgerow')
        const totalAfter = await hedgerowPostInterventionUnits(page)
        expect(Math.abs(totalAfter - (totalBefore - unitsBefore))).toBeLessThan(
          TILE_ROUNDING
        )
        expect(await hedgerowRowByRef(page, projectId, ref)).toMatchObject({
          Status: STATUS_INCOMPLETE,
          Units: '0.00',
          'Target condition': ''
        })

        await openPiFeatureDetails(page, projectId, 'hedgerow', ref)
        await expect(details.targetConditionSelect).toHaveValue('')
        await expect(details.habitatUnitsValue).toHaveText('0.00')
      })

      test('a reference another Created hedgerow already carries is saved', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const duplicatedRef = 'HG016'
        await openPiFeatureDetails(page, projectId, 'hedgerow', 'HG008')
        await details.habitatReferenceInput.fill(duplicatedRef)
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'hedgerow')
        const unitPage = piPage(page, 'hedgerow')
        await unitPage.tab(CREATED).click()
        await expect(unitPage.refLink(CREATED, duplicatedRef)).toHaveCount(2)
        await expect(unitPage.refLink(CREATED, 'HG008')).toHaveCount(0)
      })

      test('saving an Enhanced hedgerow with the significance cleared shows zero units and leaves it out of the total', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        await openPiTabFor(
          page,
          projectId,
          'hedgerow',
          ST_HIGH_ENHANCED_HEDGEROW_REF
        )
        const totalBefore = await hedgerowPostInterventionUnits(page)
        await openPiFeatureDetails(
          page,
          projectId,
          'hedgerow',
          ST_HIGH_ENHANCED_HEDGEROW_REF
        )

        await details.strategicSignificanceSelect.selectOption({
          label: 'Choose strategic significance'
        })
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'hedgerow')
        const totalAfter = await hedgerowPostInterventionUnits(page)
        expect(
          Math.abs(
            totalAfter - (totalBefore - ST_HIGH_ENHANCED_HEDGEROW_EXACT_UNITS)
          )
        ).toBeLessThan(TILE_ROUNDING)
        expect(
          await hedgerowRowByRef(page, projectId, ST_HIGH_ENHANCED_HEDGEROW_REF)
        ).toMatchObject({ Status: STATUS_INCOMPLETE, Units: '0.00' })

        await openPiFeatureDetails(
          page,
          projectId,
          'hedgerow',
          ST_HIGH_ENHANCED_HEDGEROW_REF
        )
        await expectCreatedAreaSelections(details, {
          type: NATIVE_HEDGEROW_WITH_TREES,
          significance: '',
          condition: 'Good',
          advance: '0',
          delay: '0'
        })
        await expect(details.habitatUnitsValue).toHaveText('0.00')
      })

      test('saving a new reference on a Retained hedgerow renames it alone and leaves its units and its parent alone', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        await expectServiceTemplateRetainedRename(page, details, {
          projectId,
          type: 'hedgerow',
          ref: ST_RETAINED_HEDGEROW_REF,
          newRef: `${ST_RETAINED_HEDGEROW_REF}-NEW`
        })
      })

      test('saving a complete Created watercourse edit recalculates the row, the units and the total', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const editedRef = `${ST_NO_PARENT_WATERCOURSE_REF}-new`
        // R003 was a Culvert, Poor, High, delayed 30+ years:
        // 0.4317485 km x 2 x 1 x 1.15 x 0.3197967361 x 0.67 x 0.68 x 1.
        const unitsBefore = 0.1447
        // Ditches (Medium 4), Good (3), Low (1), Minor (0.8), Minor/Minor
        // (0.95), delay 2 on 10 years:
        // 0.4317485 x 4 x 3 x 1 x 0.6521203607 x 0.67 x 0.8 x 0.95.
        const expectedUnits = 1.7204
        await openPiTabFor(
          page,
          projectId,
          'watercourse',
          ST_NO_PARENT_WATERCOURSE_REF
        )
        const totalBefore = await watercoursePostInterventionUnits(page)
        await openPiFeatureDetails(
          page,
          projectId,
          'watercourse',
          ST_NO_PARENT_WATERCOURSE_REF
        )

        await details.habitatReferenceInput.fill(editedRef)
        const chosen = {
          type: 'Ditches',
          significance: 'Low',
          condition: 'Good',
          watercourse: 'Minor',
          riparian: 'Minor/Minor',
          advance: '0',
          delay: '2'
        }
        await chooseCreatedAreaSelections(details, chosen)
        await details.commentInput.fill(` ${CREATED_WATERCOURSE_COMMENT} `)
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'watercourse')
        const totalAfter = await watercoursePostInterventionUnits(page)
        expect(
          Math.abs(totalAfter - (totalBefore - unitsBefore + expectedUnits))
        ).toBeLessThan(TILE_ROUNDING)
        expect(
          await watercourseRowByRef(page, projectId, editedRef)
        ).toMatchObject({
          Status: STATUS_COMPLETE,
          Units: expectedUnits.toFixed(2),
          'Habitat type': 'Ditches',
          Distinctiveness: 'Medium (4)',
          'Strategic significance': 'Low (1)',
          'Target condition': 'Good (3)',
          'Watercourse encroachment': 'Minor (0.8)',
          'Riparian encroachment': 'Minor/Minor (0.95)',
          Delay: '2 years',
          'Final time to target': '12 years (0.652)'
        })

        await openPiFeatureDetails(page, projectId, 'watercourse', editedRef)
        await expect(details.habitatReferenceInput).toHaveValue(editedRef)
        await expectCreatedAreaSelections(details, chosen)
        await expect(details.habitatUnitsValue).toHaveText(
          expectedUnits.toFixed(2)
        )
        await expect(details.commentInput).toHaveValue(
          CREATED_WATERCOURSE_COMMENT
        )
      })

      test('saving a Created watercourse with the riparian encroachment cleared shows zero units and leaves it out of the total', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        expect(
          await watercourseRowByRef(page, projectId, ST_CREATED_WATERCOURSE_REF)
        ).toMatchObject({ Status: STATUS_COMPLETE })
        const totalBefore = await watercoursePostInterventionUnits(page)
        await openPiFeatureDetails(
          page,
          projectId,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )

        await details.riparianEncroachmentSelect.selectOption({
          label: 'Choose riparian encroachment'
        })
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'watercourse')
        const totalAfter = await watercoursePostInterventionUnits(page)
        expect(
          Math.abs(
            totalAfter - (totalBefore - ST_CREATED_WATERCOURSE_EXACT_UNITS)
          )
        ).toBeLessThan(TILE_ROUNDING)
        expect(
          await watercourseRowByRef(page, projectId, ST_CREATED_WATERCOURSE_REF)
        ).toMatchObject({
          Status: STATUS_INCOMPLETE,
          Units: '0.00',
          'Watercourse encroachment': 'Minor',
          'Riparian encroachment': ''
        })

        await openPiFeatureDetails(
          page,
          projectId,
          'watercourse',
          ST_CREATED_WATERCOURSE_REF
        )
        await expectCreatedAreaSelections(details, {
          ...ST_CREATED_WATERCOURSE_SELECTIONS,
          riparian: ''
        })
        await expect(details.habitatUnitsValue).toHaveText('0.00')
      })

      test('a reference a Retained watercourse already carries is saved on a Created one', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        // R001 is the site's Retained culvert.
        const duplicatedRef = 'R001'
        await openPiFeatureDetails(
          page,
          projectId,
          'watercourse',
          ST_BLANK_TIMING_WATERCOURSE_REF
        )
        await details.habitatReferenceInput.fill(duplicatedRef)
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'watercourse')
        const unitPage = piPage(page, 'watercourse')
        await unitPage.tab(CREATED).click()
        await expect(unitPage.refLink(CREATED, duplicatedRef)).toHaveCount(1)
        await expect(
          unitPage.refLink(CREATED, ST_BLANK_TIMING_WATERCOURSE_REF)
        ).toHaveCount(0)
        await unitPage.tab(RETAINED).click()
        await expect(unitPage.refLink(RETAINED, duplicatedRef)).toHaveCount(1)
      })

      test('saving a new reference on a Retained watercourse renames it alone and leaves its units and its parent alone', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        await expectServiceTemplateRetainedRename(page, details, {
          projectId,
          type: 'watercourse',
          ref: ST_RETAINED_WATERCOURSE_REF,
          newRef: `${ST_RETAINED_WATERCOURSE_REF}-NEW`
        })
      })

      // R006, re-meandered: a better condition and less encroachment on
      // both sides, priced on its own length.
      test('saving a changed Enhanced watercourse condition and encroachments recalculates the row, the units and the total', async ({
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        // As imported, and as the significance edit above starts from.
        const unitsBefore = 0.6945
        // The backend's units for Fairly Good (2.5), Minor (0.8) and
        // Minor/Minor (0.95) over 4 years (0.8671800006), from Fairly Poor.
        const expectedUnits = 1.0265
        const chosen = {
          type: 'Canals',
          significance: 'Low',
          condition: 'Fairly Good',
          watercourse: 'Minor',
          riparian: 'Minor/Minor',
          advance: '0',
          delay: '0'
        }
        await openPiTabFor(
          page,
          projectId,
          'watercourse',
          ST_ENHANCED_WATERCOURSE_REF
        )
        const totalBefore = await watercoursePostInterventionUnits(page)
        await openPiFeatureDetails(
          page,
          projectId,
          'watercourse',
          ST_ENHANCED_WATERCOURSE_REF
        )

        await chooseCreatedAreaSelections(details, {
          condition: chosen.condition,
          watercourse: chosen.watercourse,
          riparian: chosen.riparian
        })
        await expectEnhancedFormValues(details, {
          standardTime: 'Fairly Poor to Fairly Good - 4 years',
          finalTime: '4 years (0.867)'
        })
        await details.saveButton.click()

        await expectOnPiPage(page, projectId, 'watercourse')
        const totalAfter = await watercoursePostInterventionUnits(page)
        expect(
          Math.abs(totalAfter - (totalBefore - unitsBefore + expectedUnits))
        ).toBeLessThan(TILE_ROUNDING)
        expect(
          await watercourseRowByRef(
            page,
            projectId,
            ST_ENHANCED_WATERCOURSE_REF
          )
        ).toMatchObject({
          Status: STATUS_COMPLETE,
          Units: expectedUnits.toFixed(2),
          'Target condition': 'Fairly Good (2.5)',
          'Watercourse encroachment': 'Minor (0.8)',
          'Riparian encroachment': 'Minor/Minor (0.95)',
          'Final time to target': '4 years (0.867)'
        })

        await openPiFeatureDetails(
          page,
          projectId,
          'watercourse',
          ST_ENHANCED_WATERCOURSE_REF
        )
        await expectCreatedAreaSelections(details, chosen)
        await expect(details.habitatUnitsValue).toHaveText(
          expectedUnits.toFixed(2)
        )
      })

      // Trading-all-met's HG002, an Enhanced hedgerow that can change type, in
      // a copy of its own.
      test('saving a complete Enhanced hedgerow edit recalculates the enhanced units, the row and the total', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const { id } = await getSharedProject(
          browser,
          'st-enhanced-hedgerow-save',
          { piFile: TRADING_ALL_MET },
          async () => ({})
        )
        const newRef = `${ST_ENHANCED_HEDGEROW_REF}-new`
        // Native hedgerow with trees (Medium 4), Moderate (2), Low (1), delay
        // 2 on the 10-year G-6 move: 12 years (0.6521203607).
        // B = 0.3335871 x 2 x 1, T = 0.3335871 x 4 x 2,
        // (B + (T - B) x 0.6521203607 x 1) x 1 = 1.9724
        const expectedUnits = 1.9724
        await openPiTabFor(page, id, 'hedgerow', ST_ENHANCED_HEDGEROW_REF)
        const totalBefore = await hedgerowPostInterventionUnits(page)
        await openPiFeatureDetails(
          page,
          id,
          'hedgerow',
          ST_ENHANCED_HEDGEROW_REF
        )

        await details.habitatReferenceInput.fill(newRef)
        await chooseCreatedAreaSelections(details, {
          type: NATIVE_HEDGEROW_WITH_TREES,
          condition: 'Moderate',
          significance: 'Low',
          delay: '2'
        })
        await details.saveButton.click()

        await expectOnPiPage(page, id, 'hedgerow')
        const totalAfter = await hedgerowPostInterventionUnits(page)
        expect(
          Math.abs(
            totalAfter -
              (totalBefore - ST_ENHANCED_HEDGEROW_EXACT_UNITS + expectedUnits)
          )
        ).toBeLessThan(TILE_ROUNDING)
        expect(await hedgerowRowByRef(page, id, newRef)).toMatchObject({
          Status: STATUS_COMPLETE,
          Units: expectedUnits.toFixed(2),
          'Habitat type': NATIVE_HEDGEROW_WITH_TREES,
          Distinctiveness: 'Medium (4)',
          'Strategic significance': 'Low (1)',
          'Target condition': 'Moderate (2)',
          Delay: '2 years',
          'Final time to target': '12 years (0.652)'
        })
      })
    }
  )

  // ─── Standard and applied difficulty (BMD-1273) ─────────────────────────────
  //
  // Standard difficulty is the habitat type's band for its intervention, and
  // Applied difficulty multiplier the band its units are priced on, which an
  // advance can lower. UAT issue 4: Hazel scrub created 5 years in advance
  // showed its applied band, Low, as its Standard difficulty. Each test reads
  // one source of the bands no other journey test reads: the area creation
  // reference, the area enhancement reference, and the band stored with each
  // priced feature, shown on the read-only pages. The R004 tests above read
  // the watercourse creation reference. None of these saves.
  test.describe(
    'Post-intervention habitat details — standard and applied difficulty (BMD-1273)',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      // Reservoirs, Moderate: 5 years to target, 1 to Poor, Medium to create.
      // Created 5 years in advance, H002 reaches its target before the losses,
      // so it is priced at Low (x1). 4 years falls short of it (H001's case).
      test('a Created area habitat whose advance lowers its difficulty shows its standard band beside the applied one, which follows the advance', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const project = await getCreatedAdvanceDifficultyProject(browser)
        await openPiFeatureDetails(page, project.id, 'area', 'H002')

        await expect(details.advanceYearsSelect).toHaveValue('5')
        await expectDifficultyRows(details, 'Medium', 'Low (×1)')
        await expect(details.habitatUnitsValue).toHaveText(
          ADVANCE_DIFFICULTY_H002_UNITS
        )

        await details.advanceYearsSelect.selectOption('4')
        await expectDifficultyRows(details, 'Medium', 'Medium (×0.67)')

        await details.advanceYearsSelect.selectOption('30')
        await expectDifficultyRows(details, 'Medium', 'Low (×1)')

        await details.targetConditionSelect.selectOption({
          label: 'Choose target condition'
        })
        await expectDifficultyRows(details, 'Medium', '')
        // The changes are display only until Save.
        await expect(details.habitatUnitsValue).toHaveText(
          ADVANCE_DIFFICULTY_H002_UNITS
        )
      })

      // H030 is Tall forbs enhanced from Fairly Poor to Good (3 years). Tall
      // forbs are Low to create but Medium to enhance, so a Standard
      // difficulty read from the creation band would show Low.
      test('an Enhanced area habitat shows its enhancement band as its standard difficulty, and its applied one follows the advance', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const project = await getDefaultSiteProject(browser)
        await openPiFeatureDetails(page, project.id, 'area', 'H030')

        await expectDifficultyRows(details, 'Medium', 'Medium (×0.67)')

        await details.advanceYearsSelect.selectOption('3')
        await expectDifficultyRows(details, 'Medium', 'Low (×1)')

        // A delay never changes the band.
        await details.advanceYearsSelect.selectOption('0')
        await details.delayYearsSelect.selectOption('3')
        await expectDifficultyRows(details, 'Medium', 'Medium (×0.67)')
      })

      // Vertical area habitats keep the read-only page, which shows the band
      // the backend stores with each priced feature (proposed.standardDifficulty,
      // backend PR #850) rather than one from the reference data. V005,
      // Artificial features of hard structures created to Moderate (4 years)
      // 30+ years in advance, is priced at Low (x1) but is Medium to create.
      // V002, a Ground based green wall enhanced to Moderate with a 5-year
      // delay, keeps its Medium enhancement band.
      //
      // Sole witness for proposed.standardDifficulty reaching a page from a
      // real upload. The backend fills it in (src/utilities/features/
      // standard-difficulty.js), but standard-difficulty.test.js builds its
      // features by hand, no integration test uploads a file and reads it
      // back, and the frontend's view-only view model tests are handed mocked
      // features. Do not delete without a backend integration test in
      // ../bng-metric-backend/integration-tests/ that uploads a
      // post-intervention file and asserts proposed.standardDifficulty on a
      // Created and an Enhanced feature.
      //
      // Also checks the read-only pages' final time to target, its multiplier
      // to 3 decimal places (frontend PR #671, BMD-1271): the backend stores
      // V005's as "0 years (1)" and V002's as "6 years (0.8075396961)". The
      // edit forms build theirs elsewhere (finalTimeDisplay in the frontend's
      // src/shared/created-area-details.js). V005's Created read-only path
      // has a unit test (created-area-view-only-view-model.test.js asserts
      // "0 years (0.000)"), but V002's Enhanced one does not:
      // enhanced-area-view-only-view-model.test.js hands it "15". So this is
      // the sole witness for an Enhanced read-only page's 3 dp final time. Do
      // not delete without a 3 dp assertion in
      // enhanced-area-view-only-view-model.test.js.
      test('the read-only pages show the stored standard band beside the applied one', async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const project = await getDefaultSiteProject(browser)
        const read = [
          {
            ref: 'V005',
            standard: 'Medium',
            applied: 'Low (×1)',
            finalTime: '0 years (1.000)'
          },
          {
            ref: 'V002',
            standard: 'Medium',
            applied: 'Medium (×0.67)',
            finalTime: '6 years (0.808)'
          }
        ]
        for (const { ref, standard, applied, finalTime } of read) {
          await openPiFeatureDetails(page, project.id, 'area', ref)
          await expect(piDetailsHeading(page, ref)).toBeVisible()
          await expect(details.saveButton).toBeHidden()
          await expectDifficultyRows(details, standard, applied)
          await expect(details.lockedValue(FINAL_TIME_READ_ONLY)).toHaveText(
            finalTime
          )
        }
      })
    }
  )

  // ─── Watercourse enhancement unit loss (BMD-1073) ─────────────────────────

  // The unit loss check is run again for the one watercourse each time it is
  // saved (BMD-1073 AC1, BMD-1228 AC3). watercourse-enhancement-unit-loss.gpkg:
  // the Enhanced R006 is uploaded with 0.69 units against 0.77 on its baseline,
  // held down by the Major and Moderate/Minor encroachment it keeps; the
  // Enhanced R004 is uploaded with 0.87 against 0.66, and no error.
  //
  // Sole journey witness that a save re-runs the check and the pages show its
  // result. The backend's enhanced-watercourse-edit.test.js covers the rule on
  // the edit path with its persistence mocked (setProjectFeature), and the
  // frontend renders the error from fabricated features, so nothing else shows
  // a saved edit clearing or raising it. That includes an edit saved
  // Incomplete (BMD-1228 AC3 Scenario C), which the backend's "an edit that
  // leaves the units uncalculated clears it" covers with the same mock. Do
  // not delete without a backend integration test that saves an Enhanced
  // watercourse edit, gaining, losing and left incomplete, and reads
  // enhancementUnitLoss back from Postgres.
  //
  // Also the only journey test with more than one unit loss row (BMD-1229
  // AC1): R004, saved with Major encroachment, joins R006. It cannot prove the
  // rows are sorted, as the file holds R004 before R006 already; the frontend's
  // project-summary/action-rows.test.js sorts R10, R6 and R2 for that.
  test.describe(
    'Post-intervention habitat details — BNG Service template watercourse enhancement unit loss',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

      // Its own copy of the file, as the test saves R006 and R004. A retry
      // restarts the worker, so it builds a fresh copy too.
      let projectId
      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          WATERCOURSE_ENHANCEMENT_UNIT_LOSS
        ))
      })

      test('saving an Enhanced watercourse clears its unit loss error once it gains units or is left incomplete, raises it once it loses them, and lists each watercourse holding it by reference', async ({
        page,
        postInterventionHabitatDetailsPage: details,
        projectSummaryPage
      }) => {
        const ref = ST_ENHANCED_WATERCOURSE_REF
        const otherEnhancedRef = 'R004'
        const saveEncroachments = async (featureRef, watercourse, riparian) => {
          await openPiFeatureDetails(page, projectId, 'watercourse', featureRef)
          await details.watercourseEncroachmentSelect.selectOption(watercourse)
          await details.riparianEncroachmentSelect.selectOption(riparian)
          await details.saveButton.click()
          await expectOnPiPage(page, projectId, 'watercourse')
          await openPiFeatureDetails(page, projectId, 'watercourse', featureRef)
        }

        await openPiFeatureDetails(page, projectId, 'watercourse', ref)
        await expect(details.errorItems).toHaveText([
          WATERCOURSE_UNIT_LOSS_ERROR
        ])

        // With no encroachment it delivers 1.54 units, more than its
        // baseline's 0.77: the error goes from its page and the summary.
        await saveEncroachments(
          ref,
          'No Encroachment',
          'No Encroachment/No Encroachment'
        )
        await expect(details.habitatUnitsValue).toHaveText('1.54')
        await expect(details.errorsPanel).toBeHidden()
        await projectSummaryPage.open(projectId)
        await expect(projectSummaryPage.actionsTable).toBeVisible()
        expect(await projectSummaryPage.actionDescriptions()).not.toContain(
          WATERCOURSE_UNIT_LOSS_ACTION
        )
        await expect(
          projectSummaryPage.actionLink(watercourseUnitLossActionLink(ref))
        ).toHaveCount(0)

        // Its uploaded encroachments back: 0.69 units, and the error again.
        await saveEncroachments(ref, 'Major', 'Moderate/Minor')
        await expect(details.habitatUnitsValue).toHaveText('0.69')
        await expect(details.errorItems).toHaveText([
          WATERCOURSE_UNIT_LOSS_ERROR
        ])
        await projectSummaryPage.open(projectId)
        expect(await projectSummaryPage.actionDescriptions()).toContain(
          WATERCOURSE_UNIT_LOSS_ACTION
        )
        await expect(
          projectSummaryPage.actionLink(watercourseUnitLossActionLink(ref))
        ).toBeVisible()

        // BMD-1229 AC1: R004, uploaded without the error, raises it once saved
        // with Major encroachment (0.38 units against 0.66). Each watercourse
        // holding it has a row of its own, first in the table, by reference.
        await saveEncroachments(otherEnhancedRef, 'Major', 'Major/Major')
        await expect(details.habitatUnitsValue).toHaveText('0.38')
        await expect(details.errorItems).toHaveText([
          WATERCOURSE_UNIT_LOSS_ERROR
        ])
        await projectSummaryPage.open(projectId)
        await expect(projectSummaryPage.unitLossActionLinks).toHaveText([
          watercourseUnitLossActionLink(otherEnhancedRef),
          watercourseUnitLossActionLink(ref)
        ])
        expect(
          (await projectSummaryPage.actionDescriptions()).slice(0, 3)
        ).toEqual([
          WATERCOURSE_UNIT_LOSS_ACTION,
          WATERCOURSE_UNIT_LOSS_ACTION,
          expect.not.stringMatching(WATERCOURSE_UNIT_LOSS_ACTION)
        ])

        // BMD-1228 AC3 Scenario C: R006 saved with its riparian encroachment
        // cleared is Incomplete, so its units cannot be worked out and the
        // check is not run. The error goes with them: no panel, and its
        // Actions row gives way to the incomplete-habitat row (BMD-1111), which
        // R004's unit loss row still comes before (BMD-1229 AC1).
        await saveEncroachments(ref, 'Major', {
          label: 'Choose riparian encroachment'
        })
        await expect(details.habitatUnitsValue).toHaveText('0.00')
        await expect(details.errorsPanel).toBeHidden()
        expect(await watercourseRowByRef(page, projectId, ref)).toMatchObject({
          Status: STATUS_INCOMPLETE
        })
        await projectSummaryPage.open(projectId)
        await expect(projectSummaryPage.unitLossActionLinks).toHaveText([
          watercourseUnitLossActionLink(otherEnhancedRef)
        ])
        expect(
          (await projectSummaryPage.actionDescriptions()).slice(0, 2)
        ).toEqual([
          WATERCOURSE_UNIT_LOSS_ACTION,
          expect.stringMatching(
            /^1 incomplete enhanced watercourse habitat record\./
          )
        ])
      })
    }
  )

  // ─── Flags panel (BMD-1133) ────────────────────────────────────────────────

  // The orange flags saved against a Created or Enhanced habitat, on its
  // post-intervention details page (frontend PR#595, restyled by #596/#598).
  // It is the baseline page's panel (BMD-1114): below the <h1>, above the
  // "Post-intervention habitat details" section, plain text only. Harness
  // every-orange-flag.gpkg raises FLAG1-FLAG10 between its Created and
  // Enhanced habitats. FLAG10 is only ever raised alone, so "FLAG7 before
  // FLAG10" has no real-data shape and is left to the frontend's
  // orange-flags.test.js.
  test.describe('Post-intervention habitat details — flags', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
    test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

    // Read-only tests share one upload; the save test below builds its own.
    function getEveryOrangeFlagProject(browser) {
      return getSharedProject(
        browser,
        EVERY_ORANGE_FLAG,
        { piFile: EVERY_ORANGE_FLAG },
        async () => ({})
      )
    }

    // Each Created or Enhanced page shape that can show the panel, with the
    // flags its habitat saves on import: between them, every flag code. The backend works the flags out per
    // layer, and the frontend renders them through the area, hedgerow and
    // watercourse forms and the read-only vertical habitat page.
    const FLAGGED_HABITATS = [
      { type: 'area', ref: 'H003', flags: [FLAG8_TEXT] }, // Enhanced area
      { type: 'area', ref: 'H001', flags: [FLAG10_TEXT] }, // Created area
      // Enhanced vertical habitat (read-only page)
      {
        type: 'area',
        ref: 'V002',
        flags: [FLAG5_TEXT, FLAG7_TEXT, FLAG9_TEXT]
      },
      { type: 'area', ref: 'V001', flags: [FLAG2_TEXT] }, // Created vertical habitat
      { type: 'area', ref: 'T005', flags: [FLAG3_TEXT, FLAG9_TEXT] }, // Created tree
      // Enhanced tree: FLAG4 shares FLAG3's wording, so this is the only
      // witness that the frontend maps FLAG4 at all.
      { type: 'area', ref: 'T003', flags: [FLAG3_TEXT] },
      { type: 'hedgerow', ref: 'HG001', flags: [FLAG5_TEXT, FLAG9_TEXT] }, // Enhanced
      { type: 'hedgerow', ref: 'HG004', flags: [FLAG1_TEXT, FLAG6_TEXT] }, // Created
      { type: 'watercourse', ref: 'R002', flags: [FLAG5_TEXT, FLAG9_TEXT] }, // Enhanced
      { type: 'watercourse', ref: 'R003', flags: [FLAG1_TEXT, FLAG6_TEXT] } // Created
    ]

    // The panel sits below the <h1> and above the details section.
    async function expectPanelBetweenHeadingAndDetails(details, ref) {
      const heading = await details.headingTitle.boundingBox()
      const panel = await details.flagsPanel.boundingBox()
      const section = await details.viewOnlyHeading.boundingBox()
      expect(panel.y, ref).toBeGreaterThanOrEqual(heading.y + heading.height)
      expect(section.y, ref).toBeGreaterThanOrEqual(panel.y + panel.height)
    }

    async function expectFlags(details, ref, flags) {
      await expect(details.flagsHeading, ref).toBeVisible()
      await expect(details.flagItems, ref).toHaveText(flags)
      await expect(details.flagsPanelControls, ref).toHaveCount(0)
    }

    async function expectNoFlagsPanel(details, ref) {
      await expect(details.headingTitle, ref).toHaveText(new RegExp(`${ref}$`))
      await expect(details.flagsPanel, ref).toHaveCount(0)
      await expect(details.viewOnlyHeading, ref).toBeVisible()
    }

    test(
      "shows each Created or Enhanced habitat's saved flags as plain text, in Flag ref order, between the heading and the details",
      { tag: '@smoke' },
      async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const { id: projectId } = await getEveryOrangeFlagProject(browser)
        for (const { type, ref, flags } of FLAGGED_HABITATS) {
          await openPiFeatureDetails(page, projectId, type, ref)
          await expectFlags(details, ref, flags)
          await expectPanelBetweenHeadingAndDetails(details, ref)
        }
      }
    )

    // AC3 and AC4: no saved flags, or a Retained habitat, means no panel,
    // even where the baseline habitat a Retained one keeps has flags (H002,
    // R006 and T004 each keep a FLAG7 baseline habitat).
    //
    // Also the sole witness of a baseline page's panel with two flags, in Flag
    // ref order (BMD-1114 AC2, BMD-1244 AC4 and AC7): R005 is the only fixture
    // baseline habitat with more than one. The frontend's
    // controller-flags.test.js mocks the backend.
    test(
      'shows no Flags panel on a Created habitat with no flags or on a Retained habitat over a flagged baseline, whose own page lists every flag it has',
      { tag: '@regression' },
      async ({
        browser,
        page,
        areaBaselinePage,
        watercoursesBaselinePage,
        baselineHabitatDetailsPage,
        postInterventionHabitatDetailsPage: details
      }) => {
        const { id: projectId } = await getEveryOrangeFlagProject(browser)
        await areaBaselinePage.open(projectId)
        await areaBaselinePage.refLink('H002').click()
        await expect(baselineHabitatDetailsPage.flagItems).toHaveText([
          FLAG7_TEXT
        ])
        await watercoursesBaselinePage.open(projectId)
        await watercoursesBaselinePage.refLink('R005').click()
        await expect(baselineHabitatDetailsPage.flagItems).toHaveText([
          FLAG7_TEXT,
          FLAG11_TEXT
        ])

        for (const [type, ref] of [
          ['watercourse', 'R004'],
          ['area', 'H002'],
          ['watercourse', 'R006'],
          ['area', 'T004']
        ]) {
          await openPiFeatureDetails(page, projectId, type, ref)
          await expectNoFlagsPanel(details, ref)
        }
      }
    )

    // AC6: the panel reads the saved habitat, so neither a changed value nor
    // a refused save moves it, and neither is saved.
    test(
      'keeps the Flags panel as saved through an unsaved change and a refused save',
      { tag: '@regression' },
      async ({
        browser,
        page,
        postInterventionHabitatDetailsPage: details
      }) => {
        const { id: projectId } = await getEveryOrangeFlagProject(browser)
        const saved = [FLAG1_TEXT, FLAG6_TEXT]
        await openPiFeatureDetails(page, projectId, 'hedgerow', 'HG004')
        await expect(details.advanceYearsSelect).toHaveValue('30')
        await expect(details.targetConditionSelect).toHaveValue('Poor')

        await details.advanceYearsSelect.selectOption('0')
        await details.targetConditionSelect.selectOption('Good')
        await expectFlags(details, 'unsaved change', saved)

        await details.habitatReferenceInput.fill('')
        await details.saveButton.click()
        await expect(details.errorSummary).toBeVisible()
        await expectFlags(details, 'refused save', saved)

        await openPiFeatureDetails(page, projectId, 'hedgerow', 'HG004')
        await expect(details.advanceYearsSelect).toHaveValue('30')
        await expect(details.targetConditionSelect).toHaveValue('Poor')
        await expectFlags(details, 'reopened', saved)
      }
    )

    // The real-data witness that a post-intervention save re-derives the
    // habitat's flags, and that the details panel (BMD-1133 AC5) and the
    // Flags page (BMD-1136 AC11) both show the new set. The rule itself, for
    // every flag code, other habitats and refused saves, is covered by the
    // backend's integration-tests/post-intervention-edit-rules.test.js
    // (BMD-1136, PR #783) against seeded projects. The frontend's
    // controller-flags and orange-flags tests mock the backend. Deleting this
    // leaves no test that a real save reaches either page.
    //
    // BMD-1244: also the sole witness that Check lengths (FLAG11) stacks with
    // another flag on one Baseline row (AC4, AC6), is not raised where the
    // enhanced length equals the baseline's (AC2), and is still held once the
    // linked Enhanced watercourse is saved. The backend's
    // baseline-check-lengths-flag.test.js tests the rule on fabricated
    // documents, and its integration tests never mention FLAG11.
    test(
      'shows the flags worked out again after a save, on the details page and the Flags page: one removed and one added, then every flag removed',
      { tag: '@regression' },
      async ({
        browser,
        page,
        flagsPage,
        postInterventionHabitatDetailsPage: details
      }) => {
        const { id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          EVERY_ORANGE_FLAG
        )

        // Baseline R005 is wholly enhanced onto a longer route. Baseline R002
        // is enhanced at its own length, and no Enhanced row takes the flag.
        const baselineR005Flags = [FLAG7_TEXT, FLAG11_TEXT]
        await flagsPage.open(projectId)
        expect(await flagsPage.rowsWithFlag(FLAG11_TEXT)).toEqual([
          'Baseline R005'
        ])
        expect((await flagsPage.row('Baseline', 'R005'))?.Flag).toEqual(
          baselineR005Flags
        )
        // R002's Enhanced row is listed, so the comparison did run.
        expect((await flagsPage.row('Enhanced', 'R002'))?.Flag).toEqual([
          FLAG5_TEXT,
          FLAG9_TEXT
        ])

        // R005 (Enhanced Ditches): Fairly Good raises FLAG7. Good drops it,
        // and a delay in starting raises FLAG5.
        await openPiFeatureDetails(page, projectId, 'watercourse', 'R005')
        await expectFlags(details, 'R005 imported', [FLAG7_TEXT])
        await details.targetConditionSelect.selectOption('Good')
        await details.delayYearsSelect.selectOption('5')
        await details.saveButton.click()
        await expectOnPiPage(page, projectId, 'watercourse')
        await openPiFeatureDetails(page, projectId, 'watercourse', 'R005')
        await expect(details.targetConditionSelect).toHaveValue('Good')
        await expectFlags(details, 'R005 saved', [FLAG5_TEXT])
        await expectPanelBetweenHeadingAndDetails(details, 'R005')
        // BMD-1136 AC11: the Flags page lists R005 with only its new flag.
        await flagsPage.open(projectId)
        expect((await flagsPage.row('Enhanced', 'R005'))?.Flag).toEqual([
          FLAG5_TEXT
        ])

        // The save leaves its baseline watercourse's flags as they were.
        expect((await flagsPage.row('Baseline', 'R005'))?.Flag).toEqual(
          baselineR005Flags
        )

        // R002 (Enhanced Ditches): a 30+ year delay raises FLAG5 and FLAG9.
        // No delay drops both, so the panel goes.
        await openPiFeatureDetails(page, projectId, 'watercourse', 'R002')
        await expectFlags(details, 'R002 imported', [FLAG5_TEXT, FLAG9_TEXT])
        await details.delayYearsSelect.selectOption('0')
        await details.saveButton.click()
        await expectOnPiPage(page, projectId, 'watercourse')
        await openPiFeatureDetails(page, projectId, 'watercourse', 'R002')
        await expect(details.delayYearsSelect).toHaveValue('0')
        await expectNoFlagsPanel(details, 'R002')
        // ...and with no flag left, its row leaves the Flags page.
        await flagsPage.open(projectId)
        expect((await flagsPage.row('Enhanced', 'R005'))?.Flag).toEqual([
          FLAG5_TEXT
        ])
        expect(await flagsPage.row('Enhanced', 'R002')).toBeUndefined()
      }
    )
  })

  // ─── Save re-runs the trading rules (BMD-1136) ─────────────────────────────

  // A post-intervention save rewrites the stored trading rules figures and
  // statuses (backend refreshPostInterventionFigures, which runs the same area,
  // hedgerow and watercourse enrichers as the upload). The fixture's area
  // Medium band is Not met (-153.69): one Created habitat saved as a Medium
  // grassland at target condition from the start covers the loss.
  test.describe('Post-intervention habitat details — save re-runs the trading rules', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
    test.describe.configure({ timeout: SHARED_BUILD_TEST_TIMEOUT })

    // Each band's status and section, as rendered: the hedgerow results a
    // save to an area habitat must leave alone.
    async function readHedgerowTrading(summary) {
      const bands = await summary.bandNames()
      return Promise.all([
        summary.statusSection.innerText(),
        ...bands.map((band) => summary.bandSection(band).innerText())
      ])
    }

    // Sole journey witness that a save, not only an upload, changes the
    // stored trading rules results and that the tile and the trading summary
    // show the re-derived status (BMD-1136 AC8/AC12). The rule, for all three
    // unit types and for refused saves, is in the backend's
    // integration-tests/post-intervention-edit-rules.test.js (PR #783). The
    // frontend's trading-summary controller tests mock the backend. Deleting
    // this leaves no test that a real save reaches these pages.
    test(
      'a save that covers the Medium loss turns the area trading rules from Not met to Met, and leaves the hedgerow trading rules alone',
      { tag: '@regression' },
      async ({
        browser,
        page,
        areaPostInterventionPage: areaPage,
        areaTradingSummaryPage: areaTrading,
        hedgerowsTradingSummaryPage: hedgerowTrading,
        postInterventionHabitatDetailsPage: details
      }) => {
        const { id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          AREA_TRADING_DEFICIT
        )
        await hedgerowTrading.open(projectId)
        const hedgerowsBefore = await readHedgerowTrading(hedgerowTrading)

        await areaPage.open(projectId)
        expect(await areaPage.tileValue(TILE_TRADING_RULES)).toBe(
          STATUS_NOT_MET
        )
        await areaPage.areaTradingRulesLink().click()
        await expect(areaTrading.statusTag('Medium')).toHaveText(STATUS_NOT_MET)
        expect(await areaTrading.mediumDeficitValue()).toBe('-153.69 units')

        await openPiFeatureDetails(page, projectId, 'area', 'H001')
        await details.broadHabitatSelect.selectOption({ label: 'Grassland' })
        await details.habitatTypeSelect.selectOption({
          label: 'Other lowland acid grassland'
        })
        await details.targetConditionSelect.selectOption('Good')
        await details.advanceYearsSelect.selectOption('10')
        await details.saveButton.click()
        await expectOnPiPage(page, projectId, 'area')

        expect(await areaPage.tileValue(TILE_TRADING_RULES)).toBe(STATUS_MET)
        await areaPage.areaTradingRulesLink().click()
        await expect(areaTrading.statusTag('Medium')).toHaveText(STATUS_MET)
        expect(await areaTrading.mediumDeficitValue()).toBe('0.00 units')
        // The Grassland grid now nets the Created Medium grassland against
        // the lost one.
        const grassland = await areaTrading.readGridContaining(
          areaTrading.mediumSection,
          'Other lowland acid grassland'
        )
        expect(grassland.rows).toEqual([
          ['Other lowland acid grassland', '192.92'],
          ['Other neutral grassland', '-153.69'],
          ['Total broad habitat change', '39.23']
        ])

        await hedgerowTrading.open(projectId)
        expect(await readHedgerowTrading(hedgerowTrading)).toEqual(
          hedgerowsBefore
        )
      }
    )
  })
})
