import { test, expect } from '@fixtures'
import {
  STORAGE_STATE,
  NO_ROLE_STORAGE_STATE,
  skipInE2e,
  runMode
} from '@utils/env.js'
import { setupProject } from '@utils/project-helpers.js'
import { AreaBaselinePage } from '@pages/area-baseline.page.js'
import {
  BaselineHabitatDetailsPage,
  TREE_SIZE_OPTION_TEXTS
} from '@pages/baseline-habitat-details.page.js'
import { HedgerowsBaselinePage } from '@pages/hedgerows-baseline.page.js'
import { WatercoursesBaselinePage } from '@pages/watercourses-baseline.page.js'
import {
  HEDGEROW_REFS_BASELINE_FILE,
  HEDGEROWS_MIXED_RETENTION_PI_FILE,
  LONG_PADDED_REFS,
  buildBaselineOnlyProject,
  buildPostInterventionOnlyProject,
  getLongPaddedRefsProject
} from '@utils/summary-projects.js'
import { gridRefName } from '@utils/habitat-ref-display.js'
import { FLAG7_TEXT, FLAG10_TEXT } from '@utils/orange-flag-texts.js'
import {
  findPiRef,
  openPiTabFor,
  piPageUrl
} from '@utils/post-intervention-grid.js'
import { UNITS_TWO_DP_PATTERN } from '@pages/post-intervention-habitat-details.page.js'
import { STATUS_COMPLETE, STATUS_INCOMPLETE } from '@utils/unit-type-labels.js'
import {
  UNITS_DIFFERENCE_TOLERANCE,
  hectares,
  score,
  unitsTolerance
} from '@utils/grid-values.js'
import {
  getRunAllUnitTypesProject,
  getRunAllUnitTypesPostInterventionProject
} from '@utils/run-projects.js'
import {
  DEFAULT_SITE,
  DEFAULT_SITE_BASELINE,
  LONG_PADDED_REFS_BASELINE,
  SMALL_SITE,
  SMALL_SITE_BASELINE
} from '@utils/service-template-files.js'
import {
  LEGACY_ONLY,
  SERVICE_TEMPLATE_ONLY,
  isServiceTemplateRun
} from '@utils/template-run.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'
// The edit/save describes each run their own real-CDP upload; under e2e load the
// real uploader can exceed the frontend's 120s polling budget (MAX_WAIT_SECONDS),
// which is an environment/timing flake, not a functional failure. Full coverage
// runs in github (stub uploader); skip these in e2e to keep the daily run green.
const E2E_UPLOAD_SKIP_REASON =
  'Real CDP upload exceeds the frontend 120s budget under e2e load — covered in github (stub uploader)'
// Create + baseline upload + post-intervention upload, run in beforeAll.
const SHARED_PAIR_BUILD_TIMEOUT = 180_000
const HTTP_OK = 200
const HTTP_BAD_REQUEST = 400
const HTTP_NOT_FOUND = 404
const STUB_UUID = '00000000-0000-0000-0000-000000000000'
const VALID_UUID_V4 = 'aaaaaaaa-bbbb-4ccc-bddd-eeeeeeeeeeee'
const STUB_HABITAT_TYPE = 'Grassland - Modified grassland'
const STUB_HEDGEROW_HABITAT_TYPE = 'Native hedgerow'
const STUB_WATERCOURSE_HABITAT_TYPE = 'Ditches'
// Culvert handling (BMD-597): culverts carry a single "N/A - Culvert" value on
// both encroachment dropdowns; every other watercourse type excludes it and
// shows the graded options (engine order).
const CULVERT_TYPE = 'Culvert'
const CULVERT_ENCROACHMENT = 'N/A - Culvert'
const WATERCOURSE_ENCROACHMENT_PLACEHOLDER = 'Choose watercourse encroachment'
const RIPARIAN_ENCROACHMENT_PLACEHOLDER = 'Choose riparian encroachment'
const NON_CULVERT_WATERCOURSE_ENCROACHMENTS = [
  'No Encroachment',
  'Minor',
  'Major'
]
const NON_CULVERT_RIPARIAN_ENCROACHMENTS = [
  'Major/Major',
  'Major/Moderate',
  'Major/Minor',
  'Major/No Encroachment',
  'Moderate/Moderate',
  'Moderate/Minor',
  'Moderate/No Encroachment',
  'Minor/Minor',
  'Minor/No Encroachment',
  'No Encroachment/No Encroachment'
]
// Distinctiveness scope (BMD-597): the Habitat type dropdown is filtered to
// the in-scope V.Low/Low/Medium bands; High/V.High engine types are excluded
// (bng-metric-engine/src/reference/watercourse-distinctiveness-categories.json).
const OUT_OF_SCOPE_WATERCOURSE_TYPES = [
  'Priority habitat',
  'Other rivers and streams'
]
const IN_SCOPE_WATERCOURSE_TYPES = ['Canals', 'Culvert', 'Ditches']
// The baseline every edit and content describe uploads, and picks its area
// habitat, hedgerow and watercourse from. BNG Service template: the default
// site's baseline-stage file, whose area grid also lists its vertical area
// habitats and trees.
const COMPLETE_BASELINE_FILE = isServiceTemplateRun()
  ? DEFAULT_SITE_BASELINE
  : 'Baseline - complete with area refs.gpkg'
const PROJECT_LABEL = 'Habitat details test'

// BMD-1112 — the habitat's comment, shown as "Supporting information". Harness
// valid/ (BMD-1100). Only Retained and Lost rows put the file's comment on the
// baseline habitat: area H2-2 (Retained, padded in the file) and hedgerow H2
// (Lost). Area H3 is Enhanced, so its comment stays on its post-intervention
// habitat and its baseline box is empty. No baseline watercourse has one.
const COMMENTS_FILE = 'Post-intervention - comments are valid.gpkg'
// Harness PR#235, made for BMD-1112: the all-unit-types pair with trees whose
// baseline edits can be saved.
const TREES_COMMENT_FILE =
  'Post-intervention - all unit and intervention types with valid trees.gpkg'
const COMMENT_HINT =
  'Add information to help the Local Planning Authority understand the baseline metric.'
const AREA_H2_2_COMMENT =
  'This comment has both leading and trailing spaces in the geopackage.'
const HEDGEROW_H2_COMMENT = 'This hedge needs to be removed.'
const MAX_COMMENT_LENGTH = 999

// BMD-1187 — a Retained habitat has no comment of its own. Its
// post-intervention page shows its baseline habitat's comment, read-only,
// under "Supporting information", or "No data" when there is none.
const NO_DATA = 'No data'
const NO_SUPPORTING_INFORMATION = NO_DATA
const RETAINED_SECTION_LABELS = [
  'Intervention',
  'Size (hectares)',
  'Broad habitat',
  'Habitat type',
  'Distinctiveness',
  'Condition',
  'Strategic significance',
  'Supporting information'
]
const RETAINED = 'Retained'
const RETAINED_HEDGEROW_REF = 'H5'
const COMMENT_TOO_LONG_SUMMARY = 'The supporting information is too long.'
const COMMENT_TOO_LONG_INLINE =
  'Supporting information must be 999 characters or less.'
const COMMENT_INVALID_SUMMARY =
  'The supporting information uses invalid characters.'
const COMMENT_INVALID_INLINE =
  'The supporting information can only use UTF-8 characters.'

// BMD-1153 — a Created habitat's own comment, edited in a box on its
// post-intervention edit form. In COMMENTS_FILE, watercourse R4 is Created
// with an imported comment, and hedgerow H3 is Created without one.
const CREATED = 'Created'
const ENHANCED = 'Enhanced'
const CREATED_COMMENT_HINT =
  'Add any information that will help support your submission.'
const WATERCOURSE_R4_COMMENT =
  'This is a new ditch. See design for further details.'
const CREATED_HEDGEROW_REF = 'H3'
// BMD-1190 — an Enhanced habitat's own comment, edited in the same box. In
// COMMENTS_FILE, area H3 is Enhanced with an imported comment, and area H2-3
// and hedgerow H1 are Enhanced without one.
const AREA_H3_COMMENT =
  'Enhancement of this area is required. See design for further details.'
const ENHANCED_AREA_REF = 'H2-3'
const ENHANCED_HEDGEROW_REF = 'H1'
// A Complete Enhanced tree in TREES_COMMENT_FILE, with no comment.
const ENHANCED_TREE_REF = 'T005'
// GOV.UK's character count message, which the box must not have.
const CHARACTER_COUNT_PATTERN = /You (can enter up to|have) \d+ characters?/
const POST_INTERVENTION_TILE = 'On-site post-intervention'

// The blank-reference refusal's project and area habitat: legacy, the
// hedgerow refs baseline; BNG Service template, the default site's
// baseline-stage file.
const REF_REFUSALS_FILE = isServiceTemplateRun()
  ? DEFAULT_SITE_BASELINE
  : HEDGEROW_REFS_BASELINE_FILE
const BLANK_REF_AREA = isServiceTemplateRun() ? 'H001' : 'H2'
// Its saved orange flags (BMD-1114): the default site's H001 is Fairly Poor
// (FLAG7); the legacy H2 is Moderate, so it has none and shows no panel.
const BLANK_REF_AREA_FLAGS = isServiceTemplateRun() ? [FLAG7_TEXT] : []

// The default site's baseline area habitats the Flags panel tests use
// (BMD-1114): H001 is Fairly Poor (FLAG7), H003 is Good (no flags).
const FAIRLY_POOR_AREA = 'H001'
const UNFLAGGED_AREA = 'H003'
// H004 is Sparsely vegetated land / Ruderal/Ephemeral / Poor (no flags); it is
// retyped to a Watercourse footprint (FLAG10) and back.
const RETYPED_AREA = 'H004'
const RETYPED_AREA_IMPORTED_SELECTIONS = {
  broadHabitat: 'Sparsely vegetated land',
  habitatType: 'Ruderal/Ephemeral',
  condition: 'Poor'
}
const WATERCOURSE_FOOTPRINT_SELECTIONS = {
  broadHabitat: 'Watercourse footprint',
  habitatType: 'Watercourse footprint',
  condition: 'N/A - Other'
}

// BNG Service template: the default site's baseline comments. H003, HG002 and
// T003 carry one; H001 and the watercourses carry none.
const SERVICE_TEMPLATE_BASELINE_COMMENTS = [
  ['area', 'H003', 'Grazed by sheep'],
  ['hedgerow', 'HG002', 'Gappy at the eastern end'],
  ['area', 'T003', 'Crown lifted'],
  ['area', 'H001', ''],
  ['watercourse', 'R002', '']
]
// The default site's Retained woodland, whose baseline habitat a
// post-intervention upload locks.
const SERVICE_TEMPLATE_RETAINED_AREA_REF = 'H002'
// The default site's locked baseline parents, one per feature type, each with
// its values as the file gives them (BMD-1194). H003 and HG010 carry a
// comment; R006 has none, and is the only parent here with encroachments.
const SERVICE_TEMPLATE_LOCKED_PARENTS = [
  {
    type: 'area',
    ref: 'H003',
    heading: 'Habitat H003',
    size: 'Size (hectares)',
    values: {
      'Broad habitat': 'Heathland and shrub',
      'Habitat type': 'Mixed scrub',
      Condition: 'Good'
    },
    comment: 'Grazed by sheep'
  },
  // BMD-1117 AC6: a locked tree shows its size class as text, between its
  // reference and its size. Its broad habitat and type are fixed (BMD-1172).
  {
    type: 'area',
    ref: 'T010',
    heading: 'Habitat T010',
    size: 'Size (hectares)',
    values: {
      'Tree size': 'Very large',
      'Broad habitat': 'Individual trees',
      'Habitat type': 'Rural tree',
      Condition: 'Moderate'
    },
    comment: 'Ivy on the trunk',
    isTree: true
  },
  {
    type: 'hedgerow',
    ref: 'HG010',
    heading: 'Hedgerow HG010',
    size: 'Length (km)',
    values: {
      'Habitat type': 'Native hedgerow with trees',
      Condition: 'Moderate'
    },
    comment: 'Cut annually'
  },
  {
    type: 'watercourse',
    ref: 'R006',
    heading: 'Watercourse R006',
    size: 'Length (km)',
    values: {
      'Habitat type': 'Canals',
      Condition: 'Fairly Poor',
      'Watercourse encroachment': 'Major',
      'Riparian encroachment': 'Moderate/Minor'
    },
    comment: NO_SUPPORTING_INFORMATION
  }
]
// BMD-1117: the values behind TREE_SIZE_OPTION_TEXTS.
const TREE_SIZE_OPTION_VALUES = ['', 'Small', 'Medium', 'Large', 'Very large']
const SMALL_TREE_HECTARES = 0.0041
// A tree's area habitat units are its size times its distinctiveness,
// condition and strategic significance scores, read from its grid row.
const treeUnits = (row) =>
  hectares(row.size) *
  score(row.distinctiveness) *
  score(row.condition) *
  score(row.strategicSignificance)

// What a locked page must not show: a message saying why it cannot be edited.
const LOCK_MESSAGE_TEXT = /locked|cannot be (changed|edited)/i
// A hedgerow renamed onto a watercourse's ref on the default site's baseline,
// which a BNG Service template project allows: its features are joined by
// parent, not by ref.
const SERVICE_TEMPLATE_RENAMED_HEDGEROW = 'HG001'
const SERVICE_TEMPLATE_WATERCOURSE_REF = 'R001'
// A baseline area habitat renamed by typing, padded and then at the limit.
const SERVICE_TEMPLATE_TYPED_REF_AREA = 'H004'
const MAX_REF_LENGTH = 99
// The padded and 99-character refs the reference cleaning describe uploads,
// as the backend should store them. Legacy: the long-and-padded pair's
// ('  H001  ' in the baseline file). BNG Service template:
// LONG_PADDED_REFS_BASELINE's, '   H034   ' in the file, and H050 padded with
// x to the limit.
const UPLOADED_REFS = isServiceTemplateRun()
  ? { padded: 'H034', long: 'H050-'.padEnd(MAX_REF_LENGTH, 'x') }
  : LONG_PADDED_REFS

// The project holding UPLOADED_REFS: the legacy pair, shared with the
// post-intervention spec, or the BNG Service template baseline-stage file.
function getUploadedRefsProject(browser) {
  return isServiceTemplateRun()
    ? buildBaselineOnlyProject(browser, LONG_PADDED_REFS_BASELINE)
    : getLongPaddedRefsProject(browser)
}

// The default site's features the supporting information tests read and edit.
// A Retained feature's page shows its baseline parent's comment, never the
// copy the file gave the Retained feature itself: HG010's baseline comment is
// "Cut annually" and its own "Gaps planted up"; T010's "Ivy on the trunk" and
// its own "Guarded and staked"; T008 and R007 have none at baseline and their
// own "Guarded and staked" and "Shorter: …".
const ST_RETAINED_HEDGEROW = 'HG010'
const ST_RETAINED_HEDGEROW_BASELINE_COMMENT = 'Cut annually'
const ST_RETAINED_TREE = 'T008'
const ST_RETAINED_TREE_WITH_COMMENT = 'T010'
const ST_RETAINED_TREE_BASELINE_COMMENT = 'Ivy on the trunk'
// The small site's Retained R001, whose baseline watercourse has a comment
// and which has none of its own: the default site has no such watercourse.
const ST_SMALL_SITE_RETAINED_WATERCOURSE = 'R001'
const ST_SMALL_SITE_WATERCOURSE_COMMENT = 'Banks poached by livestock'
const ST_RETAINED_WATERCOURSE = 'R007'
const ST_RETAINED_WATERCOURSE_NO_COMMENT = 'R001'
// H003 is Retained in two pieces, each showing its parent's imported comment.
// H039's parent has none; its own copy in the file is "Seeded with a local
// mix".
const ST_RETAINED_AREA = 'H003'
const ST_RETAINED_AREA_PIECES = 2
const ST_RETAINED_AREA_BASELINE_COMMENT = 'Grazed by sheep'
const ST_RETAINED_AREA_NO_COMMENT = 'H039'
// Baseline features with no comment: H001 (Enhanced) for the refusal, R002
// (Lost) for the 999-character comment.
const ST_REFUSED_COMMENT_AREA = 'H001'
const ST_LONG_COMMENT_WATERCOURSE = 'R002'
// Created and Enhanced features, whose own comment is the file's. R004 and
// R006 carry one; HG009, H007 and HG005 do not. H006 has no comment on either
// side. T013's own is "Crown works …" and its baseline tree's "Ivy on the
// trunk".
const ST_CREATED_WATERCOURSE = 'R004'
const ST_CREATED_WATERCOURSE_COMMENT =
  'Encroachment increases, with no other impact'
const ST_CREATED_HEDGEROW = 'HG009'
const ST_CREATED_AREA = 'H007'
const ST_ENHANCED_WATERCOURSE = 'R006'
const ST_ENHANCED_WATERCOURSE_COMMENT =
  'Re-meandered: the channel moves onto a longer route'
const ST_ENHANCED_HEDGEROW = 'HG005'
const ST_ENHANCED_AREA = 'H006'
const ST_ENHANCED_TREE = 'T013'
const ST_ENHANCED_TREE_COMMENT =
  'Crown works and mulching to raise the condition'
const ST_ENHANCED_TREE_BASELINE_COMMENT = 'Ivy on the trunk'

// BMD-1061 — editing the habitat reference. All wording is interim
// (error-text.yaml `wording: interim`).
const REF_INVALID_SUMMARY = 'You have entered an invalid habitat reference.'
const REF_INVALID_INLINE = 'Enter a valid habitat reference.'
const REF_IN_USE_SUMMARY = 'Another habitat already has this habitat reference.'
const REF_IN_USE_INLINE = 'Enter a habitat reference that no other habitat has.'

// BMD-1043 (frontend PR#352) removed the baseline habitat list. Each feature
// type's grid now lives on its own unit-type baseline page, and that page is
// where the details page's Back, Cancel and Save all lead. Cells are read by
// column name through each page object's COLUMN map, so the grid's column
// order lives in one place. The Status column (BMD-1101) shows whether a save
// left the habitat Complete or Incomplete.
const BASELINE_PAGES = {
  area: {
    path: 'area-baseline',
    Page: AreaBaselinePage
  },
  hedgerow: {
    path: 'hedgerows-baseline',
    Page: HedgerowsBaselinePage
  },
  watercourse: {
    path: 'watercourses-baseline-summary',
    Page: WatercoursesBaselinePage
  }
}

function baselinePagePath(projectId, type) {
  return `/projects/${projectId}/${BASELINE_PAGES[type].path}`
}

// Anchored so `area-baseline` cannot match a longer path.
function baselinePageUrl(projectId, type) {
  return new RegExp(`${baselinePagePath(projectId, type)}(?:[?#]|$)`)
}

function baselineGridPage(page, type) {
  return new BASELINE_PAGES[type].Page(page)
}

async function openBaselineGrid(page, projectId, type) {
  await page.goto(baselinePagePath(projectId, type))
  return baselineGridPage(page, type)
}

// A Retained habitat's post-intervention page, reached as a user does: from
// the Retained tab of its unit-type post-intervention page.
async function openRetainedPiDetails(page, projectId, type, ref) {
  await openPiDetails(page, projectId, type, ref, RETAINED)
}

// Any habitat's post-intervention page, from the tab holding it, which must be
// the one named.
async function openPiDetails(page, projectId, type, ref, tabLabel) {
  const { unitPage, label } = await openPiTabFor(page, projectId, type, ref)
  expect(label).toBe(tabLabel)
  await unitPage.refLink(label, ref).click()
  await expect(page).toHaveURL(/\/post-intervention-habitat-details/)
}

// A baseline habitat's details page, reached from its unit-type grid.
async function openBaselineDetailsFromGrid(page, projectId, type, ref) {
  const grid = await openBaselineGrid(page, projectId, type)
  await grid.refLink(ref).click()
  await expect(page).toHaveURL(/\/baseline-habitat-details/)
}

// A long Supporting information value shown in full: it wraps inside the
// content column, an unbroken word included, over several lines, with
// nothing cut off. A line clamp or a fixed height hides text that toHaveText
// still reads, so the box must be as tall as its content.
async function expectWrapsWithinColumn(value) {
  const layout = await value.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return {
      overflow: element.scrollWidth - element.clientWidth,
      clipped: element.scrollHeight - element.clientHeight,
      right: rect.right,
      columnRight: element
        .closest('.govuk-grid-column-two-thirds')
        .getBoundingClientRect().right,
      lines:
        rect.height /
        Number.parseFloat(globalThis.getComputedStyle(element).lineHeight)
    }
  })
  expect(layout.overflow).toBeLessThanOrEqual(0)
  expect(layout.clipped).toBeLessThanOrEqual(0)
  expect(layout.right).toBeLessThanOrEqual(layout.columnRight)
  expect(layout.lines).toBeGreaterThan(3)
}

async function retainedPiRow(page, projectId, type, ref) {
  const { unitPage } = await openPiTabFor(page, projectId, type, ref)
  return unitPage.rowByRef(RETAINED, ref)
}

// A post-intervention row's Status and Units, from whichever tab holds it. The
// unit-type page is left open, so its tiles can be read next.
async function piRowUnits(page, projectId, type, ref) {
  const { unitPage, label } = await openPiTabFor(page, projectId, type, ref)
  const { Status, Units } = await unitPage.rowByRef(label, ref)
  return { Status, Units }
}

function gridRow(page, type, ref) {
  return baselineGridPage(page, type)
    .featureRows()
    .filter({ has: page.getByRole('link', { name: ref, exact: true }) })
}

function gridCell(page, type, ref, column) {
  return gridRow(page, type, ref)
    .locator('td')
    .nth(BASELINE_PAGES[type].Page.COLUMN[column])
}

// The grid renders condition as label and score — "Good (3)" — where the
// details page's select holds the bare label.
function gridConditionPattern(condition) {
  const escaped = condition.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${escaped} \\([\\d.]+\\)$`)
}

function gridUnitsTotal(page, type) {
  return baselineGridPage(page, type).totalsCell('units')
}

// Habitat units render to two decimal places (formatHabitatUnits); a saved
// (Complete) habitat shows a non-empty value. Since BMD-1070 (backend PR #498)
// an Incomplete habitat is saved with null units, which renders as an empty
// cell (it used to be 0.00).
const HABITAT_UNITS_PATTERN = /^\d+\.\d{2}$/
const NO_UNITS = ''

// Distinctiveness renders the band abbreviated (e.g. "V.Low") followed by its
// score in brackets.
const DISTINCTIVENESS_PATTERN =
  /^(V\.High|High|Medium|Low|V\.Low) \(\d+(\.\d+)?\)$/

async function uploadAndGetProject(
  createProjectFlow,
  projectDashboardPage,
  uploadBaselineFileFlow
) {
  const project = await setupProject(
    createProjectFlow,
    projectDashboardPage,
    PROJECT_LABEL
  )
  await uploadBaselineFileFlow.uploadFileAndWaitForSummary(
    project.id,
    COMPLETE_BASELINE_FILE
  )
  return project
}

async function uploadAndGetProjectId(...args) {
  const { id } = await uploadAndGetProject(...args)
  return id
}

async function refAndFeatureIdFromLink(link) {
  const href = await link.getAttribute('href')
  return {
    ref: (await link.textContent()).trim(),
    featureId: new URL(href, 'http://localhost').searchParams.get('featureId')
  }
}

async function firstGridFeature(page, projectId, type) {
  const grid = await openBaselineGrid(page, projectId, type)
  return refAndFeatureIdFromLink(grid.table().getByRole('link').first())
}

function conditionsProxyUrl(habitatType, featureType) {
  let url = `/api/reference/conditions?habitatType=${encodeURIComponent(habitatType)}`
  if (featureType) {
    url += `&featureType=${featureType}`
  }
  return url
}

async function expectConditionsProxyOk(page, habitatType, featureType) {
  const response = await page.goto(conditionsProxyUrl(habitatType, featureType))
  expect(response.status()).toBe(HTTP_OK)
  const body = await response.json()
  expect(Array.isArray(body)).toBe(true)
  expect(body.length).toBeGreaterThan(0)
}

async function optionTexts(select) {
  return (await select.getByRole('option').allTextContents()).map((t) =>
    t.trim()
  )
}

function isSortedAscending(values) {
  const sorted = [...values].sort((a, b) => a.localeCompare(b))
  return JSON.stringify(values) === JSON.stringify(sorted)
}

// Condition option text is "Label (score)" — pull the trailing bracketed score.
function conditionScores(texts) {
  return texts
    .map((t) => t.match(/\(([\d.]+)\)\s*$/))
    .filter(Boolean)
    .map((m) => Number(m[1]))
}

async function expectConditionOptionsOrderedByScore(conditionSelect) {
  const texts = await optionTexts(conditionSelect)
  expect(texts[0]).toBe('Choose condition')
  const scores = conditionScores(texts.slice(1))
  expect(scores.length).toBeGreaterThan(0)
  expect(scores).toEqual([...scores].sort((a, b) => b - a))
}

async function expectDerivedValuesHidden(detailsPage) {
  await expect(detailsPage.distinctivenessDisplay).toHaveText('')
  await expect(detailsPage.tradingRuleDisplay).toHaveText('')
}

// Read every linked row of a baseline grid. A linear size cell carries a "km"
// suffix ("0.123km") that the details page drops under its "Length (km)" label,
// so strip it to compare like-for-like; area size reads "1.36ha" on both.
async function readGridFeatures(page, projectId, type) {
  const grid = await openBaselineGrid(page, projectId, type)
  const columns = BASELINE_PAGES[type].Page.COLUMN
  const features = []
  for (const row of await grid.featureRows().all()) {
    const link = row.getByRole('link').first()
    if ((await link.count()) === 0) {
      continue
    }
    const cells = row.locator('td')
    const text = async (column) =>
      (await cells.nth(columns[column]).textContent()).trim()
    features.push({
      ...(await refAndFeatureIdFromLink(link)),
      size: (await text('size')).replace(/km$/, ''),
      habitatType: await text('habitatType'),
      distinctiveness: await text('distinctiveness'),
      condition: await text('condition')
    })
  }
  return features
}

// Pick the first area habitat above V.Low distinctiveness so the content ACs
// exercise a fully-populated habitat (real broad/type/condition data); fall
// back to the first area habitat.
async function pickRichAreaHabitat(page, projectId) {
  const features = await readGridFeatures(page, projectId, 'area')
  const { ref, featureId, size } =
    features.find(
      (f) => f.distinctiveness && !f.distinctiveness.startsWith('V.Low')
    ) ?? features[0]
  return { ref, featureId, size }
}

// Pick a linear feature (hedgerow or watercourse) for the content ACs,
// preferring one with a saved condition so AC8a's "selected" value can be
// verified; fall back to the first. Never a Culvert: the watercourse content
// tests expect the graded encroachment options, which a Culvert does not
// offer, and the default site's first watercourse is one.
async function pickLinearFeature(page, projectId, type) {
  const features = (await readGridFeatures(page, projectId, type)).filter(
    (f) => f.habitatType !== CULVERT_TYPE
  )
  const { ref, featureId, size } =
    features.find((f) => f.condition) ?? features[0]
  return { ref, featureId, length: size }
}

// Some area habitats (e.g. the baseline's "N/A - Other" type) have a single
// condition option, so once the saved condition is pre-selected there is no
// alternative to choose. Walk the area habitats and return the first one that
// offers an alternative condition, so the edit-and-persist path can run. Hrefs
// are collected up front because opening each detail page navigates away from
// the grid.
async function findEditableAreaHabitat(
  page,
  baselineHabitatDetailsPage,
  projectId
) {
  const habitats = (await readGridFeatures(page, projectId, 'area')).filter(
    (habitat) => habitat.featureId
  )

  for (const habitat of habitats) {
    await baselineHabitatDetailsPage.open(projectId, habitat.featureId)
    const conditions = (
      await baselineHabitatDetailsPage.conditionOptionValues()
    ).filter(Boolean)
    if (conditions.length >= 2) {
      return habitat
    }
  }
  throw new Error('No area habitat with multiple condition options found')
}

// The read-only display / content-AC describes don't mutate the baseline, so
// they share a single uploaded project (and its picked area / hedgerow /
// watercourse features) rather than each running a fresh real-CDP upload. Those
// per-describe uploads were the bottleneck: in e2e they overload the shared CDP
// uploader and individual uploads tip past the frontend's 120 s budget. Edit /
// save describes still upload their own project so their mutations stay isolated.
//
// Memoised per worker: the first read-only test pays the upload + picks; the
// rest reuse the returned ids. A failed build is not cached, so a transient
// upload failure can retry on the next caller.
let sharedBaselinePromise = null

function getSharedBaseline(deps) {
  if (!sharedBaselinePromise) {
    sharedBaselinePromise = buildSharedBaseline(deps).catch((err) => {
      sharedBaselinePromise = null
      throw err
    })
  }
  return sharedBaselinePromise
}

async function buildSharedBaseline({
  createProjectFlow,
  projectDashboardPage,
  uploadBaselineFileFlow,
  page
}) {
  const project = await uploadAndGetProject(
    createProjectFlow,
    projectDashboardPage,
    uploadBaselineFileFlow
  )
  const area = await pickRichAreaHabitat(page, project.id)
  const hedgerow = await pickLinearFeature(page, project.id, 'hedgerow')
  const watercourse = await pickLinearFeature(page, project.id, 'watercourse')
  return { id: project.id, name: project.name, area, hedgerow, watercourse }
}

async function expectBackAndCancelReturnToBaseline(
  page,
  detailsPage,
  { projectId, featureId, type }
) {
  for (const link of [detailsPage.backLink, detailsPage.cancelLink]) {
    await detailsPage.open(projectId, featureId)
    await link.click()
    await expect(page).toHaveURL(baselinePageUrl(projectId, type))
    await expect(baselineGridPage(page, type).table()).toBeVisible()
  }
}

test.describe('habitat-details', { tag: '@habitat-details' }, () => {
  // ─── Query parameter validation ───────────────────────────────────────────────

  test.describe(
    'Baseline habitat details — query parameter validation',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      // Four route-level Joi rejections, merged into one test — each is a bare
      // goto + status check with no shared setup, so running them separately
      // bought nothing. The featureId cases are also unit-tested
      // (../bng-metric-frontend/src/server/baseline-habitat-details/controller.test.js,
      // "#baselineHabitatDetails - validation"); the projectId cases are not,
      // so all four are asserted here.
      test('missing or non-UUID projectId/featureId query params return 400', async ({
        page
      }) => {
        const badUrls = [
          `/baseline-habitat-details?projectId=${STUB_UUID}`,
          `/baseline-habitat-details?featureId=${STUB_UUID}`,
          `/baseline-habitat-details?projectId=${STUB_UUID}&featureId=not-a-uuid`,
          `/baseline-habitat-details?projectId=not-a-uuid&featureId=${STUB_UUID}`
        ]

        for (const url of badUrls) {
          const response = await page.goto(url)
          expect(response.status(), url).toBe(HTTP_BAD_REQUEST)
        }
      })
    }
  )

  // ─── Habitat not found ───────────────────────────────────────────────────────

  test.describe(
    'Baseline habitat details — habitat not found',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('valid UUIDs for non-existent habitat returns 404', async ({
        page
      }) => {
        const response = await page.goto(
          `/baseline-habitat-details?projectId=${VALID_UUID_V4}&featureId=${VALID_UUID_V4}`
        )
        expect(response.status()).toBe(HTTP_NOT_FOUND)
      })
    }
  )

  // ─── Role enforcement ────────────────────────────────────────────────────────

  test.describe('Baseline habitat details — role enforcement', () => {
    test.use({ storageState: NO_ROLE_STORAGE_STATE })
    test.skip(skipInE2e(NO_ROLE_STORAGE_STATE), E2E_SKIP_REASON)

    test(
      'authenticated user without BNG Completer role is redirected to /auth/forbidden',
      { tag: '@smoke' },
      async ({ page }) => {
        await page.goto(
          `/baseline-habitat-details?projectId=${STUB_UUID}&featureId=${STUB_UUID}`
        )
        await expect(page).toHaveURL(/\/auth\/forbidden/)
      }
    )
  })

  // ─── Unauthenticated access ──────────────────────────────────────────────────

  test.describe('Baseline habitat details — unauthenticated access', () => {
    test(
      'GET /baseline-habitat-details redirects to access denied',
      { tag: '@smoke' },
      async ({ page }) => {
        await page.goto(
          `/baseline-habitat-details?projectId=${STUB_UUID}&featureId=${STUB_UUID}`
        )
        await expect(page).not.toHaveURL(/\/baseline-habitat-details/)
        await expect(page).toHaveURL(/\/auth\/forbidden$/)
      }
    )
  })

  // ─── Conditions proxy — query parameter validation ───────────────────────────

  test.describe(
    'Conditions proxy — query parameter validation',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('missing habitatType query param returns 400', async ({ page }) => {
        const response = await page.goto('/api/reference/conditions')
        expect(response.status()).toBe(HTTP_BAD_REQUEST)
      })
    }
  )

  // ─── Conditions proxy — happy path ───────────────────────────────────────────

  test.describe('Conditions proxy — happy path', { tag: '@regression' }, () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

    test('valid habitatType returns 200 with condition options', async ({
      page
    }) => {
      await expectConditionsProxyOk(page, STUB_HABITAT_TYPE)
    })

    test('valid hedgerow habitatType with featureType=hedgerow returns 200 with condition options', async ({
      page
    }) => {
      await expectConditionsProxyOk(
        page,
        STUB_HEDGEROW_HABITAT_TYPE,
        'hedgerow'
      )
    })

    test('valid watercourse habitatType with featureType=watercourse returns 200 with condition options', async ({
      page
    }) => {
      await expectConditionsProxyOk(
        page,
        STUB_WATERCOURSE_HABITAT_TYPE,
        'watercourse'
      )
    })
  })

  // ─── Conditions proxy — role enforcement ─────────────────────────────────────

  test.describe('Conditions proxy — role enforcement', () => {
    test.use({ storageState: NO_ROLE_STORAGE_STATE })
    test.skip(skipInE2e(NO_ROLE_STORAGE_STATE), E2E_SKIP_REASON)

    test(
      'authenticated user without BNG Completer role is redirected to /auth/forbidden',
      { tag: '@smoke' },
      async ({ page }) => {
        await page.goto(conditionsProxyUrl(STUB_HABITAT_TYPE))
        await expect(page).toHaveURL(/\/auth\/forbidden/)
      }
    )
  })

  // ─── Conditions proxy — unauthenticated access ───────────────────────────────

  test.describe('Conditions proxy — unauthenticated access', () => {
    test(
      'GET /api/reference/conditions redirects to access denied',
      { tag: '@smoke' },
      async ({ page }) => {
        await page.goto(conditionsProxyUrl(STUB_HABITAT_TYPE))
        await expect(page).not.toHaveURL(/\/api\/reference\/conditions/)
        await expect(page).toHaveURL(/\/auth\/forbidden$/)
      }
    )
  })

  // ─── Conditions proxy — featureType validation ────────────────────────────────

  test.describe(
    'Conditions proxy — featureType validation',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)

      test('invalid featureType query param returns 400', async ({ page }) => {
        const response = await page.goto(
          conditionsProxyUrl(STUB_HABITAT_TYPE, 'invalid')
        )
        expect(response.status()).toBe(HTTP_BAD_REQUEST)
      })
    }
  )

  // ─── Area habitat details — page display and save ─────────────────────────────
  // The rendered page is asserted by "area habitat content › AC2–AC11" and the
  // save-and-redirect by "area habitat edit › AC6 Scenario A" (both @smoke).

  // ─── Area habitat details — edit and recompute ───────────────────────────────

  test.describe('Baseline habitat details — area habitat edit', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
    test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
    test.describe.configure({ mode: 'serial' })

    let projectId
    let areaFeatureId
    let areaRef

    // AC6 (Scenario A — all options selected): saving a changed selection
    // persists it, recalculates the habitat units, and returns to the area
    // habitats baseline with the row and the grid total reflecting the new
    // calculation, and its Status cell showing Complete (BMD-1101).
    test(
      'AC6 Scenario A — saving with all options selected recalculates units',
      { tag: ['@smoke', '@cross-browser'] },
      async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        baselineHabitatDetailsPage,
        page
      }) => {
        projectId = await uploadAndGetProjectId(
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow
        )
        const area = await findEditableAreaHabitat(
          page,
          baselineHabitatDetailsPage,
          projectId
        )
        areaFeatureId = area.featureId
        areaRef = area.ref

        // The units before the edit, so the assertions below catch a Save that
        // persists the condition but skips the recalculation.
        await openBaselineGrid(page, projectId, 'area')
        const rowUnitsBefore = await gridCell(
          page,
          'area',
          areaRef,
          'units'
        ).textContent()
        const totalUnitsBefore = await gridUnitsTotal(
          page,
          'area'
        ).textContent()

        await baselineHabitatDetailsPage.open(projectId, areaFeatureId)
        const newCondition =
          await baselineHabitatDetailsPage.selectDifferentCondition()
        await baselineHabitatDetailsPage.saveButton.click()
        await page.waitForURL(baselinePageUrl(projectId, 'area'))

        await expect(gridCell(page, 'area', areaRef, 'condition')).toHaveText(
          gridConditionPattern(newCondition)
        )
        // Units recalculated for the row and reflected in the grid total.
        const rowUnits = gridCell(page, 'area', areaRef, 'units')
        await expect(rowUnits).toHaveText(HABITAT_UNITS_PATTERN)
        await expect(rowUnits).not.toHaveText(rowUnitsBefore.trim())
        const totalUnits = gridUnitsTotal(page, 'area')
        await expect(totalUnits).toHaveText(HABITAT_UNITS_PATTERN)
        await expect(totalUnits).not.toHaveText(totalUnitsBefore.trim())
        await expect(gridCell(page, 'area', areaRef, 'status')).toHaveText(
          STATUS_COMPLETE
        )
      }
    )

    // AC2: selecting a different valid habitat type updates the derived
    // distinctiveness + trading-rules displays, refreshes and resets the
    // condition options to "Choose condition", and leaves units untouched
    // (recalculation only happens on Save).
    test(
      'AC2 — selecting a valid habitat type updates derived values and resets condition',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage }) => {
        await baselineHabitatDetailsPage.open(projectId, areaFeatureId)
        const before = await baselineHabitatDetailsPage.conditionOptionValues()
        const unitsBefore = await baselineHabitatDetailsPage.habitatUnitsText()

        const newType =
          await baselineHabitatDetailsPage.selectDifferentHabitatType()

        // The client JS fetches conditions for the new type via the proxy and
        // repopulates the Condition select, so the option set changes and the
        // selection resets to the placeholder.
        await expect
          .poll(() => baselineHabitatDetailsPage.conditionOptionValues())
          .not.toEqual(before)
        expect(
          await baselineHabitatDetailsPage.habitatTypeSelect.inputValue()
        ).toBe(newType)
        expect(
          await baselineHabitatDetailsPage.conditionSelect.inputValue()
        ).toBe('')
        await expect(
          baselineHabitatDetailsPage.distinctivenessDisplay
        ).not.toHaveText('')
        await expect(
          baselineHabitatDetailsPage.tradingRuleDisplay
        ).not.toHaveText('')
        await expect(baselineHabitatDetailsPage.habitatUnitsValue).toHaveText(
          unitsBefore
        )
      }
    )

    // AC1: changing the condition shows the new value as the (collapsed)
    // selection with no DB write and no unit recalculation.
    test(
      'AC1 — selecting a new condition shows it without recalculating units',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage }) => {
        await baselineHabitatDetailsPage.open(projectId, areaFeatureId)
        const unitsBefore = await baselineHabitatDetailsPage.habitatUnitsText()
        const distinctivenessBefore = (
          await baselineHabitatDetailsPage.distinctivenessDisplay.textContent()
        ).trim()

        const newCondition =
          await baselineHabitatDetailsPage.selectDifferentCondition()

        expect(
          await baselineHabitatDetailsPage.conditionSelect.inputValue()
        ).toBe(newCondition)
        // A condition change touches nothing else — derived values and units
        // are unchanged.
        await expect(
          baselineHabitatDetailsPage.distinctivenessDisplay
        ).toHaveText(distinctivenessBefore)
        await expect(baselineHabitatDetailsPage.habitatUnitsValue).toHaveText(
          unitsBefore
        )
      }
    )

    // AC3: deselecting the habitat type ("Choose habitat type") hides the
    // derived displays, resets the condition, and leaves units untouched.
    test(
      'AC3 — deselecting the habitat type hides derived values and resets condition',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage }) => {
        await baselineHabitatDetailsPage.open(projectId, areaFeatureId)
        const unitsBefore = await baselineHabitatDetailsPage.habitatUnitsText()

        await baselineHabitatDetailsPage.habitatTypeSelect.selectOption('')
        await expect
          .poll(() => baselineHabitatDetailsPage.conditionSelect.inputValue())
          .toBe('')

        expect(
          await baselineHabitatDetailsPage.habitatTypeSelect.inputValue()
        ).toBe('')
        await expectDerivedValuesHidden(baselineHabitatDetailsPage)
        await expect(baselineHabitatDetailsPage.habitatUnitsValue).toHaveText(
          unitsBefore
        )
      }
    )

    // AC4: selecting a new broad habitat hides the derived displays and
    // reverts both the habitat type and condition to their defaults, without
    // recalculating units.
    test(
      'AC4 — selecting a new broad habitat reverts type and condition and hides derived values',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage }) => {
        await baselineHabitatDetailsPage.open(projectId, areaFeatureId)
        const unitsBefore = await baselineHabitatDetailsPage.habitatUnitsText()

        const newBroad =
          await baselineHabitatDetailsPage.selectDifferentBroadHabitat()

        expect(
          await baselineHabitatDetailsPage.broadHabitatSelect.inputValue()
        ).toBe(newBroad)
        await expectDerivedValuesHidden(baselineHabitatDetailsPage)
        expect(
          await baselineHabitatDetailsPage.habitatTypeSelect.inputValue()
        ).toBe('')
        expect(
          await baselineHabitatDetailsPage.conditionSelect.inputValue()
        ).toBe('')
        await expect(baselineHabitatDetailsPage.habitatUnitsValue).toHaveText(
          unitsBefore
        )
      }
    )

    // AC5: deselecting the broad habitat ("Choose broad habitat") hides the
    // derived displays and reverts the habitat type and condition to their
    // defaults, without recalculating units.
    test(
      'AC5 — deselecting the broad habitat reverts type and condition and hides derived values',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage }) => {
        await baselineHabitatDetailsPage.open(projectId, areaFeatureId)
        const unitsBefore = await baselineHabitatDetailsPage.habitatUnitsText()

        await baselineHabitatDetailsPage.broadHabitatSelect.selectOption('')

        expect(
          await baselineHabitatDetailsPage.broadHabitatSelect.inputValue()
        ).toBe('')
        await expectDerivedValuesHidden(baselineHabitatDetailsPage)
        expect(
          await baselineHabitatDetailsPage.habitatTypeSelect.inputValue()
        ).toBe('')
        expect(
          await baselineHabitatDetailsPage.conditionSelect.inputValue()
        ).toBe('')
        await expect(baselineHabitatDetailsPage.habitatUnitsValue).toHaveText(
          unitsBefore
        )
      }
    )

    // AC7: changing a dropdown then clicking Cancel discards the change —
    // the user returns to the area habitats baseline and the row's condition
    // + units are unchanged from before the edit (no UI or DB update).
    test(
      'AC7 — cancelling after a change discards it and leaves the row unchanged',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage, page }) => {
        // Capture the currently-persisted row state fresh from the grid.
        await openBaselineGrid(page, projectId, 'area')
        const conditionBefore = (
          await gridCell(page, 'area', areaRef, 'condition').textContent()
        ).trim()
        const unitsBefore = (
          await gridCell(page, 'area', areaRef, 'units').textContent()
        ).trim()

        await baselineHabitatDetailsPage.open(projectId, areaFeatureId)
        await baselineHabitatDetailsPage.selectDifferentCondition()
        await baselineHabitatDetailsPage.cancelLink.click()
        await page.waitForURL(baselinePageUrl(projectId, 'area'))

        await expect(gridCell(page, 'area', areaRef, 'condition')).toHaveText(
          conditionBefore
        )
        await expect(gridCell(page, 'area', areaRef, 'units')).toHaveText(
          unitsBefore
        )
      }
    )

    // AC6 (Scenario B — not all options selected): saving with a dropdown
    // deselected clears the units — null + Incomplete since BMD-1070, shown
    // in the Status column (BMD-1101). Runs last in the serial block because
    // it leaves the shared habitat Incomplete.
    test(
      'AC6 Scenario B — saving with a deselected dropdown clears units',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage, page }) => {
        await baselineHabitatDetailsPage.open(projectId, areaFeatureId)
        await baselineHabitatDetailsPage.conditionSelect.selectOption('')
        await baselineHabitatDetailsPage.saveButton.click()
        await page.waitForURL(baselinePageUrl(projectId, 'area'))

        await expect(gridCell(page, 'area', areaRef, 'units')).toHaveText(
          NO_UNITS
        )
        await expect(gridCell(page, 'area', areaRef, 'status')).toHaveText(
          STATUS_INCOMPLETE
        )
      }
    )
  })

  // ─── Area habitat details — page content (ACs) ───────────────────────────────

  test.describe('Baseline habitat details — area habitat content', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
    test.describe.configure({ mode: 'serial' })

    let projectId
    let projectName
    let areaFeatureId
    let areaRef
    let areaSize

    test(
      'AC1 — page pathname is /baseline-habitat-details after click-through, and Back returns to the area habitats baseline',
      { tag: '@regression' },
      async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        baselineHabitatDetailsPage,
        page
      }) => {
        const shared = await getSharedBaseline({
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow,
          page
        })
        projectId = shared.id
        projectName = shared.name
        areaFeatureId = shared.area.featureId
        areaRef = shared.area.ref
        areaSize = shared.area.size

        const grid = await openBaselineGrid(page, projectId, 'area')
        await grid.refLink(areaRef).click()
        await expect(page).toHaveURL(/\/baseline-habitat-details/)

        // BMD-878 AC2, arrived-from-the-grid route. The referrer here is the
        // area habitats baseline: same-host, but not a post-intervention page,
        // so the Back link still falls back to the baseline grid. This is a
        // different branch from the no-referrer case the AC14 tests cover — a
        // referrer that parses and then fails the path/projectId checks, rather
        // than a missing one that throws. The hedgerow and watercourse
        // click-throughs below share this back-link logic, so one feature type
        // covers it.
        await expect(baselineHabitatDetailsPage.backLink).toHaveAttribute(
          'href',
          new RegExp(`^${baselinePagePath(projectId, 'area')}$`)
        )
        await baselineHabitatDetailsPage.backLink.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'area'))
        await expect(grid.table()).toBeVisible()
      }
    )

    // AC2–AC11, consolidated. These were nine separate page loads asserting one
    // label or value each; merged into one panel assertion so the rendered page
    // is described in one place. No assertion was dropped in the merge. The
    // frontend controller unit tests cover the same rows against mocked backend
    // data (../bng-metric-frontend/src/server/baseline-habitat-details/controller.test.js,
    // "#baselineHabitatDetails - GET"); this test's distinct job is to prove the
    // rows render from a *real* uploaded GeoPackage.
    test(
      'AC2–AC11 — renders every field and saved value',
      { tag: '@smoke' },
      async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        baselineHabitatDetailsPage,
        page
      }) => {
        // PROFILE=@smoke selects this test without AC1, so it harvests the
        // shared ids itself. getSharedBaseline is memoised: no extra upload.
        const shared = await getSharedBaseline({
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow,
          page
        })
        projectId = shared.id
        projectName = shared.name
        areaFeatureId = shared.area.featureId
        areaRef = shared.area.ref
        areaSize = shared.area.size

        await baselineHabitatDetailsPage.open(projectId, areaFeatureId)

        // AC2 — header
        await expect.soft(baselineHabitatDetailsPage.backLink).toBeVisible()
        await expect.soft(page.getByText(projectName)).toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.heading)
          .toHaveText(`Habitat ${areaRef}`)
        await expect
          .soft(baselineHabitatDetailsPage.baselineDetailsHeading)
          .toBeVisible()

        // AC3 — the labelled reference input contains the saved value.
        await expect
          .soft(baselineHabitatDetailsPage.habitatReferenceInput)
          .toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.habitatReferenceInput)
          .toHaveValue(areaRef)

        // AC4 — area label + value carried from the baseline grid
        await expect
          .soft(
            page.getByRole('heading', { name: 'Size (hectares)', exact: true })
          )
          .toBeVisible()
        await expect
          .soft(page.getByText(areaSize, { exact: true }))
          .toBeVisible()

        // AC5a / AC6a / AC8a — dropdowns show the saved values
        await expect
          .soft(baselineHabitatDetailsPage.broadHabitatSelect)
          .toBeVisible()
        expect
          .soft(
            await baselineHabitatDetailsPage.broadHabitatSelect.inputValue()
          )
          .not.toBe('')
        await expect
          .soft(baselineHabitatDetailsPage.habitatTypeSelect)
          .toBeVisible()
        expect
          .soft(await baselineHabitatDetailsPage.habitatTypeSelect.inputValue())
          .not.toBe('')
        await expect
          .soft(baselineHabitatDetailsPage.conditionSelect)
          .toBeVisible()
        expect
          .soft(await baselineHabitatDetailsPage.conditionSelect.inputValue())
          .not.toBe('')

        // AC7 — distinctiveness band and score
        await expect
          .soft(baselineHabitatDetailsPage.distinctivenessKey)
          .toBeVisible()
        await expect
          .soft(page.getByText(DISTINCTIVENESS_PATTERN).first())
          .toBeVisible()

        // Fixed "Low (1)" strategic significance applied in MVS
        await expect
          .soft(baselineHabitatDetailsPage.strategicSignificanceKey)
          .toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.strategicSignificanceValue)
          .toBeVisible()

        // AC10 / AC11 — trading rules and units labels
        await expect
          .soft(baselineHabitatDetailsPage.tradingRulesKey)
          .toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.habitatUnitsKey)
          .toBeVisible()

        // Form controls
        await expect.soft(baselineHabitatDetailsPage.saveButton).toBeVisible()
        await expect.soft(baselineHabitatDetailsPage.cancelLink).toBeVisible()
      }
    )

    // AC5b, AC6b and AC8b consolidated: every dropdown's option list on one
    // page load.
    test(
      'AC5b/AC6b/AC8b — dropdowns offer correctly ordered options',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage }) => {
        await baselineHabitatDetailsPage.open(projectId, areaFeatureId)

        const broadTexts = await optionTexts(
          baselineHabitatDetailsPage.broadHabitatSelect
        )
        expect(broadTexts[0]).toBe('Choose broad habitat')
        expect(isSortedAscending(broadTexts.slice(1))).toBe(true)

        const typeTexts = await optionTexts(
          baselineHabitatDetailsPage.habitatTypeSelect
        )
        expect(typeTexts[0]).toBe('Choose habitat type')
        expect(typeTexts.length).toBeGreaterThan(1)
        expect(isSortedAscending(typeTexts.slice(1))).toBe(true)

        await expectConditionOptionsOrderedByScore(
          baselineHabitatDetailsPage.conditionSelect
        )
      }
    )

    test(
      'AC10 — trading-rule guidance value is shown and tracks the distinctiveness band',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage }) => {
        await baselineHabitatDetailsPage.open(projectId, areaFeatureId)

        // Beyond the AC10 label: the saved habitat shows a populated guidance
        // value for its band on load. The exact wording is owned by the engine
        // reference data, so assert a non-empty guidance string (not a hard-coded
        // sentence) alongside the band.
        await expect(
          baselineHabitatDetailsPage.distinctivenessDisplay
        ).toHaveText(DISTINCTIVENESS_PATTERN)
        const bandBefore = (
          await baselineHabitatDetailsPage.distinctivenessDisplay.textContent()
        ).trim()
        const guidanceBefore = (
          await baselineHabitatDetailsPage.tradingRuleDisplay.textContent()
        ).trim()
        expect(guidanceBefore).not.toBe('')

        // Selecting a habitat type in a different band updates the guidance, proving
        // it is derived per distinctiveness band rather than static.
        await baselineHabitatDetailsPage.selectDifferentHabitatType()
        await expect(
          baselineHabitatDetailsPage.tradingRuleDisplay
        ).not.toHaveText('')
        const bandAfter = (
          await baselineHabitatDetailsPage.distinctivenessDisplay.textContent()
        ).trim()
        const guidanceAfter = (
          await baselineHabitatDetailsPage.tradingRuleDisplay.textContent()
        ).trim()
        if (bandAfter !== bandBefore) {
          expect(guidanceAfter).not.toBe(guidanceBefore)
        }
      }
    )

    // BMD-878 AC2, bookmark route: open() deep-links via page.goto(), which
    // sends no Referer, so the Back link falls back to the area habitats
    // baseline (BMD-1043; it was the habitat list). Do not "improve" this to
    // click through from a post-intervention habitat details page — that
    // sends a Referer and the link would correctly point back there instead,
    // which is AC1, not this test.
    test(
      'AC14/AC15 — Back and Cancel return to the area habitats baseline',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage, page }) => {
        // Since BMD-1043 Cancel and Back share one destination — the row
        // anchor Cancel used to carry went with the habitat list.
        await expectBackAndCancelReturnToBaseline(
          page,
          baselineHabitatDetailsPage,
          { projectId, featureId: areaFeatureId, type: 'area' }
        )
      }
    )
  })

  // ─── Hedgerow details — page display and save ─────────────────────────────────
  // The rendered page is asserted by "hedgerow content › AC2–AC11" and the
  // save-and-redirect by "hedgerow edit › AC6 Scenario A" (both @smoke).

  // ─── Hedgerow details — edit and recompute ────────────────────────────────────

  test.describe('Baseline habitat details — hedgerow edit', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
    test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
    test.describe.configure({ mode: 'serial' })

    let projectId
    let hedgerowFeatureId
    let hedgerowRef

    // AC6 (Scenario A — all options selected): saving a changed selection
    // persists it, recalculates the hedgerow units, and returns to the
    // hedgerows baseline with the row and the grid total reflecting the new
    // calculation, and its Status cell showing Complete (BMD-1101).
    test(
      'AC6 Scenario A — saving with all options selected recalculates units',
      { tag: '@smoke' },
      async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        baselineHabitatDetailsPage,
        page
      }) => {
        projectId = await uploadAndGetProjectId(
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow
        )
        const hedgerow = await firstGridFeature(page, projectId, 'hedgerow')
        hedgerowFeatureId = hedgerow.featureId
        hedgerowRef = hedgerow.ref

        await baselineHabitatDetailsPage.open(projectId, hedgerowFeatureId)
        const newCondition =
          await baselineHabitatDetailsPage.selectDifferentCondition()
        await baselineHabitatDetailsPage.saveButton.click()
        await page.waitForURL(baselinePageUrl(projectId, 'hedgerow'))

        await expect(
          gridCell(page, 'hedgerow', hedgerowRef, 'condition')
        ).toHaveText(gridConditionPattern(newCondition))
        // Units recalculated for the row and reflected in the grid total.
        await expect(
          gridCell(page, 'hedgerow', hedgerowRef, 'units')
        ).toHaveText(HABITAT_UNITS_PATTERN)
        await expect(gridUnitsTotal(page, 'hedgerow')).toHaveText(
          HABITAT_UNITS_PATTERN
        )
        await expect(
          gridCell(page, 'hedgerow', hedgerowRef, 'status')
        ).toHaveText(STATUS_COMPLETE)
      }
    )

    // AC2: selecting a different valid habitat type updates the derived
    // distinctiveness + trading-rules displays and resets the condition to
    // "Choose condition", without recalculating units. (Hedgerow types share
    // the same condition set, so the options are unchanged but the selection
    // still resets.)
    test(
      'AC2 — selecting a habitat type updates derived values and resets condition',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage }) => {
        await baselineHabitatDetailsPage.open(projectId, hedgerowFeatureId)
        const unitsBefore = await baselineHabitatDetailsPage.habitatUnitsText()

        // Switching from Low to Medium exercises the full client-side update
        // path (showDistinctiveness + showTradingRule + loadConditions).
        await baselineHabitatDetailsPage.habitatTypeSelect.selectOption(
          'Native hedgerow'
        )
        await expect(
          baselineHabitatDetailsPage.distinctivenessDisplay
        ).toContainText('Low (2)')

        await baselineHabitatDetailsPage.habitatTypeSelect.selectOption(
          'Native hedgerow with trees'
        )
        await expect(
          baselineHabitatDetailsPage.distinctivenessDisplay
        ).toContainText('Medium (4)')
        await expect(
          baselineHabitatDetailsPage.tradingRuleDisplay
        ).not.toHaveText('')
        await expect
          .poll(() => baselineHabitatDetailsPage.conditionSelect.inputValue())
          .toBe('')
        await expect(baselineHabitatDetailsPage.habitatUnitsValue).toHaveText(
          unitsBefore
        )
      }
    )

    // AC1: changing the condition shows the new value as the selection with no
    // DB write and no unit recalculation.
    test(
      'AC1 — selecting a new condition shows it without recalculating units',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage }) => {
        await baselineHabitatDetailsPage.open(projectId, hedgerowFeatureId)
        const unitsBefore = await baselineHabitatDetailsPage.habitatUnitsText()
        const distinctivenessBefore = (
          await baselineHabitatDetailsPage.distinctivenessDisplay.textContent()
        ).trim()

        const newCondition =
          await baselineHabitatDetailsPage.selectDifferentCondition()

        expect(
          await baselineHabitatDetailsPage.conditionSelect.inputValue()
        ).toBe(newCondition)
        // A condition change touches nothing else.
        await expect(
          baselineHabitatDetailsPage.distinctivenessDisplay
        ).toHaveText(distinctivenessBefore)
        await expect(baselineHabitatDetailsPage.habitatUnitsValue).toHaveText(
          unitsBefore
        )
      }
    )

    // AC3: deselecting the habitat type ("Choose habitat type") hides the
    // derived displays, resets the condition, and leaves units untouched.
    test(
      'AC3 — deselecting the habitat type hides derived values and resets condition',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage }) => {
        await baselineHabitatDetailsPage.open(projectId, hedgerowFeatureId)
        const unitsBefore = await baselineHabitatDetailsPage.habitatUnitsText()

        await baselineHabitatDetailsPage.habitatTypeSelect.selectOption('')
        await expect
          .poll(() => baselineHabitatDetailsPage.conditionSelect.inputValue())
          .toBe('')

        expect(
          await baselineHabitatDetailsPage.habitatTypeSelect.inputValue()
        ).toBe('')
        await expectDerivedValuesHidden(baselineHabitatDetailsPage)
        await expect(baselineHabitatDetailsPage.habitatUnitsValue).toHaveText(
          unitsBefore
        )
      }
    )

    // AC7: changing a dropdown then clicking Cancel discards the change — the
    // user returns to the hedgerows baseline and the row's condition + units
    // are unchanged from before the edit (no UI or DB update).
    test(
      'AC7 — cancelling after a change discards it and leaves the row unchanged',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage, page }) => {
        // Capture the currently-persisted row state fresh from the grid.
        await openBaselineGrid(page, projectId, 'hedgerow')
        const conditionBefore = (
          await gridCell(
            page,
            'hedgerow',
            hedgerowRef,
            'condition'
          ).textContent()
        ).trim()
        const unitsBefore = (
          await gridCell(page, 'hedgerow', hedgerowRef, 'units').textContent()
        ).trim()

        await baselineHabitatDetailsPage.open(projectId, hedgerowFeatureId)
        await baselineHabitatDetailsPage.selectDifferentCondition()
        await baselineHabitatDetailsPage.cancelLink.click()
        await page.waitForURL(baselinePageUrl(projectId, 'hedgerow'))

        await expect(
          gridCell(page, 'hedgerow', hedgerowRef, 'condition')
        ).toHaveText(conditionBefore)
        await expect(
          gridCell(page, 'hedgerow', hedgerowRef, 'units')
        ).toHaveText(unitsBefore)
      }
    )

    // AC6 (Scenario B — not all options selected): saving with the condition
    // deselected clears the units — null + Incomplete since BMD-1070, shown
    // in the Status column (BMD-1101). Runs last in the serial block because
    // it leaves the shared hedgerow Incomplete.
    test(
      'AC6 Scenario B — saving with a deselected dropdown clears units',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage, page }) => {
        await baselineHabitatDetailsPage.open(projectId, hedgerowFeatureId)
        await baselineHabitatDetailsPage.conditionSelect.selectOption('')
        await baselineHabitatDetailsPage.saveButton.click()
        await page.waitForURL(baselinePageUrl(projectId, 'hedgerow'))

        await expect(
          gridCell(page, 'hedgerow', hedgerowRef, 'units')
        ).toHaveText(NO_UNITS)
        await expect(
          gridCell(page, 'hedgerow', hedgerowRef, 'status')
        ).toHaveText(STATUS_INCOMPLETE)
      }
    )
  })

  // ─── Hedgerow details — page content (ACs) ───────────────────────────────────

  test.describe('Baseline habitat details — hedgerow content', () => {
    test.use({ storageState: STORAGE_STATE })
    test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
    test.describe.configure({ mode: 'serial' })

    let projectId
    let projectName
    let hedgerowFeatureId
    let hedgerowRef
    let hedgerowLength

    test(
      'AC1 — page pathname is /baseline-habitat-details after click-through',
      { tag: '@regression' },
      async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        page
      }) => {
        const shared = await getSharedBaseline({
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow,
          page
        })
        projectId = shared.id
        projectName = shared.name
        hedgerowFeatureId = shared.hedgerow.featureId
        hedgerowRef = shared.hedgerow.ref
        hedgerowLength = shared.hedgerow.length

        const grid = await openBaselineGrid(page, projectId, 'hedgerow')
        await grid.refLink(hedgerowRef).click()
        await expect(page).toHaveURL(/\/baseline-habitat-details/)
      }
    )

    // AC2–AC11, consolidated. These were nine separate page loads asserting one
    // label or value each; merged into one panel assertion so the rendered page
    // is described in one place. No assertion was dropped in the merge. The
    // hedgerow strategy has partial unit coverage
    // (../bng-metric-frontend/src/server/baseline-habitat-details/controller.test.js,
    // "#baselineHabitatDetails - GET (hedgerow strategy)" — heading, Length row,
    // omitted Broad row, conditions source, back/cancel), all against mocked
    // backend data; this test proves the rows render from a real GeoPackage.
    test(
      'AC2–AC11 — renders every field and saved value',
      { tag: '@smoke' },
      async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        baselineHabitatDetailsPage,
        page
      }) => {
        // PROFILE=@smoke selects this test without AC1, so it harvests the
        // shared ids itself. getSharedBaseline is memoised: no extra upload.
        const shared = await getSharedBaseline({
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow,
          page
        })
        projectId = shared.id
        projectName = shared.name
        hedgerowFeatureId = shared.hedgerow.featureId
        hedgerowRef = shared.hedgerow.ref
        hedgerowLength = shared.hedgerow.length

        await baselineHabitatDetailsPage.open(projectId, hedgerowFeatureId)

        // AC2 — header
        await expect.soft(baselineHabitatDetailsPage.backLink).toBeVisible()
        await expect.soft(page.getByText(projectName)).toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.heading)
          .toHaveText(`Hedgerow ${hedgerowRef}`)
        await expect
          .soft(baselineHabitatDetailsPage.baselineDetailsHeading)
          .toBeVisible()

        // AC3 — the labelled reference input contains the saved value
        await expect
          .soft(baselineHabitatDetailsPage.habitatReferenceInput)
          .toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.habitatReferenceInput)
          .toHaveValue(hedgerowRef)

        // AC4 — length label + value carried from the baseline grid
        await expect
          .soft(page.getByText('Length (km)', { exact: true }))
          .toBeVisible()
        await expect
          .soft(page.getByText(hedgerowLength, { exact: true }))
          .toBeVisible()

        // No Broad habitat dropdown — hedgerows have no broad-habitat dimension
        await expect
          .soft(baselineHabitatDetailsPage.broadHabitatSelect)
          .toHaveCount(0)

        // AC6a / AC8a — dropdowns show the saved values
        await expect
          .soft(baselineHabitatDetailsPage.habitatTypeSelect)
          .toBeVisible()
        expect
          .soft(await baselineHabitatDetailsPage.habitatTypeSelect.inputValue())
          .not.toBe('')
        await expect
          .soft(baselineHabitatDetailsPage.conditionSelect)
          .toBeVisible()
        expect
          .soft(await baselineHabitatDetailsPage.conditionSelect.inputValue())
          .not.toBe('')

        // AC7 — distinctiveness band and score
        await expect
          .soft(baselineHabitatDetailsPage.distinctivenessKey)
          .toBeVisible()
        await expect
          .soft(page.getByText(DISTINCTIVENESS_PATTERN).first())
          .toBeVisible()

        // AC9 — fixed strategic significance
        await expect
          .soft(baselineHabitatDetailsPage.strategicSignificanceKey)
          .toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.strategicSignificanceValue)
          .toBeVisible()

        // AC10 / AC11 — trading rules and units labels
        await expect
          .soft(baselineHabitatDetailsPage.tradingRulesKey)
          .toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.habitatUnitsKey)
          .toBeVisible()

        // Form controls
        await expect.soft(baselineHabitatDetailsPage.saveButton).toBeVisible()
        await expect.soft(baselineHabitatDetailsPage.cancelLink).toBeVisible()
      }
    )

    // AC6b and AC8b consolidated: both dropdowns' option lists on one page load.
    test(
      'AC6b/AC8b — dropdowns offer correctly ordered options',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage }) => {
        await baselineHabitatDetailsPage.open(projectId, hedgerowFeatureId)

        const typeTexts = await optionTexts(
          baselineHabitatDetailsPage.habitatTypeSelect
        )
        expect(typeTexts[0]).toBe('Choose habitat type')
        expect(typeTexts.length).toBeGreaterThan(1)
        expect(isSortedAscending(typeTexts.slice(1))).toBe(true)

        await expectConditionOptionsOrderedByScore(
          baselineHabitatDetailsPage.conditionSelect
        )
      }
    )

    // BMD-878 AC2, bookmark route — see the Areas-tab AC14 test for why these
    // must keep reaching the page via open()/page.goto() (no Referer).
    test(
      'AC14/AC15 — Back and Cancel return to the hedgerows baseline',
      { tag: '@regression' },
      async ({ baselineHabitatDetailsPage, page }) => {
        await expectBackAndCancelReturnToBaseline(
          page,
          baselineHabitatDetailsPage,
          { projectId, featureId: hedgerowFeatureId, type: 'hedgerow' }
        )
      }
    )
  })

  // ─── Watercourse details — edit and recompute (BMD-597) ──────────────────────

  test.describe(
    'Baseline habitat details — watercourse edit',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
      test.describe.configure({ mode: 'serial' })

      let projectId
      let watercourseFeatureId
      let watercourseRef

      // AC8/AC8c (Scenario A — all options selected): saving with habitat type,
      // condition and both encroachments set persists them, recalculates the
      // watercourse units, and returns to the watercourses baseline with the
      // row and the grid total reflecting the new calculation, and its Status
      // cell showing Complete (BMD-1101).
      test('Scenario A — saving with all options selected recalculates units', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        baselineHabitatDetailsPage,
        page
      }) => {
        projectId = await uploadAndGetProjectId(
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow
        )
        const watercourse = await firstGridFeature(
          page,
          projectId,
          'watercourse'
        )
        watercourseFeatureId = watercourse.featureId
        watercourseRef = watercourse.ref

        await baselineHabitatDetailsPage.open(projectId, watercourseFeatureId)
        // Selecting the type resets condition + encroachments, so set all four
        // explicitly. The condition options repopulate asynchronously from the
        // conditions proxy after the type change — a condition selected before
        // that response lands is wiped by the repopulation (the option set may
        // be identical when the saved type is reselected, so option-list polls
        // cannot detect it) — so wait for the proxy response itself.
        await Promise.all([
          page.waitForResponse((response) =>
            response.url().includes('/api/reference/conditions')
          ),
          baselineHabitatDetailsPage.habitatTypeSelect.selectOption(
            STUB_WATERCOURSE_HABITAT_TYPE
          )
        ])
        await expect
          .poll(
            async () =>
              (await baselineHabitatDetailsPage.conditionOptionValues()).length
          )
          .toBeGreaterThan(1)
        const newCondition =
          await baselineHabitatDetailsPage.selectDifferentCondition()
        await baselineHabitatDetailsPage.watercourseEncroachmentSelect.selectOption(
          'Minor'
        )
        await baselineHabitatDetailsPage.riparianEncroachmentSelect.selectOption(
          'Minor/Minor'
        )
        await baselineHabitatDetailsPage.saveButton.click()
        await page.waitForURL(baselinePageUrl(projectId, 'watercourse'))

        await expect(
          gridCell(page, 'watercourse', watercourseRef, 'condition')
        ).toHaveText(gridConditionPattern(newCondition))
        // Units recalculated for the row and reflected in the grid total.
        await expect(
          gridCell(page, 'watercourse', watercourseRef, 'units')
        ).toHaveText(HABITAT_UNITS_PATTERN)
        await expect(gridUnitsTotal(page, 'watercourse')).toHaveText(
          HABITAT_UNITS_PATTERN
        )
        await expect(
          gridCell(page, 'watercourse', watercourseRef, 'status')
        ).toHaveText(STATUS_COMPLETE)
      })

      // AC (change condition): changing the condition shows the new value as
      // the selection with no DB write and no unit recalculation.
      test('changing the condition shows it without recalculating units', async ({
        baselineHabitatDetailsPage
      }) => {
        await baselineHabitatDetailsPage.open(projectId, watercourseFeatureId)
        const unitsBefore = await baselineHabitatDetailsPage.habitatUnitsText()
        const distinctivenessBefore = (
          await baselineHabitatDetailsPage.distinctivenessDisplay.textContent()
        ).trim()

        const newCondition =
          await baselineHabitatDetailsPage.selectDifferentCondition()

        expect(
          await baselineHabitatDetailsPage.conditionSelect.inputValue()
        ).toBe(newCondition)
        // A condition change touches nothing else.
        await expect(
          baselineHabitatDetailsPage.distinctivenessDisplay
        ).toHaveText(distinctivenessBefore)
        await expect(baselineHabitatDetailsPage.habitatUnitsValue).toHaveText(
          unitsBefore
        )
      })

      // AC (select a valid habitat type): the derived displays update and the
      // condition + both encroachment dropdowns reset to their placeholders,
      // without recalculating units.
      test('selecting a habitat type updates derived values and resets condition and encroachments', async ({
        baselineHabitatDetailsPage
      }) => {
        await baselineHabitatDetailsPage.open(projectId, watercourseFeatureId)
        const unitsBefore = await baselineHabitatDetailsPage.habitatUnitsText()

        await baselineHabitatDetailsPage.habitatTypeSelect.selectOption(
          'Canals'
        )
        await expect
          .poll(() => baselineHabitatDetailsPage.conditionSelect.inputValue())
          .toBe('')

        await expect(
          baselineHabitatDetailsPage.distinctivenessDisplay
        ).not.toHaveText('')
        await expect(
          baselineHabitatDetailsPage.tradingRuleDisplay
        ).not.toHaveText('')
        await expect(
          baselineHabitatDetailsPage.watercourseEncroachmentSelect
        ).toHaveValue('')
        await expect(
          baselineHabitatDetailsPage.riparianEncroachmentSelect
        ).toHaveValue('')
        await expect(baselineHabitatDetailsPage.habitatUnitsValue).toHaveText(
          unitsBefore
        )
      })

      // AC (deselect habitat type): the derived displays are hidden and the
      // condition + both encroachment dropdowns reset, without recalculating
      // units.
      test('deselecting the habitat type hides derived values and resets condition and encroachments', async ({
        baselineHabitatDetailsPage
      }) => {
        await baselineHabitatDetailsPage.open(projectId, watercourseFeatureId)
        const unitsBefore = await baselineHabitatDetailsPage.habitatUnitsText()

        await baselineHabitatDetailsPage.habitatTypeSelect.selectOption('')
        await expect
          .poll(() => baselineHabitatDetailsPage.conditionSelect.inputValue())
          .toBe('')

        expect(
          await baselineHabitatDetailsPage.habitatTypeSelect.inputValue()
        ).toBe('')
        await expectDerivedValuesHidden(baselineHabitatDetailsPage)
        await expect(
          baselineHabitatDetailsPage.watercourseEncroachmentSelect
        ).toHaveValue('')
        await expect(
          baselineHabitatDetailsPage.riparianEncroachmentSelect
        ).toHaveValue('')
        await expect(baselineHabitatDetailsPage.habitatUnitsValue).toHaveText(
          unitsBefore
        )
      })

      // AC (cancel): changing dropdowns then clicking Cancel discards the
      // changes — the user returns to the watercourses baseline with the row's
      // condition, units and the grid total unchanged.
      test('cancelling after changes discards them and leaves the row and total unchanged', async ({
        baselineHabitatDetailsPage,
        page
      }) => {
        // Capture the currently-persisted state fresh from the grid.
        await openBaselineGrid(page, projectId, 'watercourse')
        const conditionBefore = (
          await gridCell(
            page,
            'watercourse',
            watercourseRef,
            'condition'
          ).textContent()
        ).trim()
        const unitsBefore = (
          await gridCell(
            page,
            'watercourse',
            watercourseRef,
            'units'
          ).textContent()
        ).trim()
        const totalBefore = (
          await gridUnitsTotal(page, 'watercourse').textContent()
        ).trim()

        await baselineHabitatDetailsPage.open(projectId, watercourseFeatureId)
        await baselineHabitatDetailsPage.selectDifferentCondition()
        await baselineHabitatDetailsPage.watercourseEncroachmentSelect.selectOption(
          'Major'
        )
        await baselineHabitatDetailsPage.cancelLink.click()
        await page.waitForURL(baselinePageUrl(projectId, 'watercourse'))

        await expect(
          gridCell(page, 'watercourse', watercourseRef, 'condition')
        ).toHaveText(conditionBefore)
        await expect(
          gridCell(page, 'watercourse', watercourseRef, 'units')
        ).toHaveText(unitsBefore)
        await expect(gridUnitsTotal(page, 'watercourse')).toHaveText(
          totalBefore
        )
      })

      // AC8 (Scenario B — not all options selected): saving with the condition
      // deselected clears the units — null + Incomplete since BMD-1070, shown
      // in the Status column (BMD-1101). Runs last in the serial block because
      // it leaves the shared watercourse Incomplete.
      test('Scenario B — saving with a deselected dropdown clears units', async ({
        baselineHabitatDetailsPage,
        page
      }) => {
        await baselineHabitatDetailsPage.open(projectId, watercourseFeatureId)
        await baselineHabitatDetailsPage.conditionSelect.selectOption('')
        await baselineHabitatDetailsPage.saveButton.click()
        await page.waitForURL(baselinePageUrl(projectId, 'watercourse'))

        await expect(
          gridCell(page, 'watercourse', watercourseRef, 'units')
        ).toHaveText(NO_UNITS)
        await expect(
          gridCell(page, 'watercourse', watercourseRef, 'status')
        ).toHaveText(STATUS_INCOMPLETE)
      })
    }
  )

  // ─── Watercourse details — page content (ACs) ────────────────────────────────

  test.describe(
    'Baseline habitat details — watercourse content',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.describe.configure({ mode: 'serial' })

      let projectId
      let projectName
      let watercourseFeatureId
      let watercourseRef
      let watercourseLength

      // @happy-path: the user's route onto a watercourse's details page. It
      // harvests its own ids, so it runs on its own under PROFILE=@happy-path.
      test(
        'AC1 — page pathname is /baseline-habitat-details after click-through',
        { tag: '@happy-path' },
        async ({
          createProjectFlow,
          projectDashboardPage,
          uploadBaselineFileFlow,
          page
        }) => {
          const shared = await getSharedBaseline({
            createProjectFlow,
            projectDashboardPage,
            uploadBaselineFileFlow,
            page
          })
          projectId = shared.id
          projectName = shared.name
          watercourseFeatureId = shared.watercourse.featureId
          watercourseRef = shared.watercourse.ref
          watercourseLength = shared.watercourse.length

          const grid = await openBaselineGrid(page, projectId, 'watercourse')
          await grid.refLink(watercourseRef).click()
          await expect(page).toHaveURL(/\/baseline-habitat-details/)
        }
      )

      // AC2–AC13 + encroachment row order, consolidated. These were 13 separate
      // uploads-shared page loads asserting one label or value each; merged into
      // one panel assertion so the whole rendered page is described in one place.
      // No assertion was dropped in the merge. NOTE: the baseline *watercourse*
      // detail page has no frontend unit coverage at all
      // (../bng-metric-frontend/src/server/baseline-habitat-details/controller.test.js
      // has GET describes for area and hedgerow only), so this test is the sole
      // witness for the whole page — keep it exhaustive.
      test('AC2–AC13 — renders every field, saved value and control', async ({
        baselineHabitatDetailsPage,
        page
      }) => {
        await baselineHabitatDetailsPage.open(projectId, watercourseFeatureId)

        // AC2 — header
        await expect.soft(baselineHabitatDetailsPage.backLink).toBeVisible()
        await expect.soft(page.getByText(projectName)).toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.heading)
          .toHaveText(`Watercourse ${watercourseRef}`)
        await expect
          .soft(baselineHabitatDetailsPage.baselineDetailsHeading)
          .toBeVisible()

        // AC3 — the labelled reference input contains the saved value
        await expect
          .soft(baselineHabitatDetailsPage.habitatReferenceInput)
          .toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.habitatReferenceInput)
          .toHaveValue(watercourseRef)

        // AC4 — length label + value carried from the baseline grid
        await expect
          .soft(page.getByText('Length (km)', { exact: true }))
          .toBeVisible()
        await expect
          .soft(page.getByText(watercourseLength, { exact: true }))
          .toBeVisible()

        // AC5 — no Broad habitat dropdown for watercourses
        await expect
          .soft(baselineHabitatDetailsPage.broadHabitatSelect)
          .toHaveCount(0)

        // AC6a / AC8a — habitat type and condition show the saved values
        await expect
          .soft(baselineHabitatDetailsPage.habitatTypeSelect)
          .toBeVisible()
        expect
          .soft(await baselineHabitatDetailsPage.habitatTypeSelect.inputValue())
          .not.toBe('')
        await expect
          .soft(baselineHabitatDetailsPage.conditionSelect)
          .toBeVisible()
        expect
          .soft(await baselineHabitatDetailsPage.conditionSelect.inputValue())
          .not.toBe('')

        // AC7 — distinctiveness band and score
        await expect
          .soft(baselineHabitatDetailsPage.distinctivenessKey)
          .toBeVisible()
        await expect
          .soft(page.getByText(DISTINCTIVENESS_PATTERN).first())
          .toBeVisible()

        // AC9 — fixed strategic significance
        await expect
          .soft(baselineHabitatDetailsPage.strategicSignificanceKey)
          .toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.strategicSignificanceValue)
          .toBeVisible()

        // AC10 / AC11 — trading rules and units labels
        await expect
          .soft(baselineHabitatDetailsPage.tradingRulesKey)
          .toBeVisible()
        await expect
          .soft(baselineHabitatDetailsPage.habitatUnitsKey)
          .toBeVisible()

        // The stacked form's controls appear watercourse before riparian.
        const controlNames = await Promise.all(
          (await page.getByRole('combobox').all()).map((select) =>
            select.getAttribute('name')
          )
        )
        const watercourseIdx = controlNames.indexOf('watercourseEncroachment')
        const riparianIdx = controlNames.indexOf('riparianEncroachment')
        expect.soft(watercourseIdx).toBeGreaterThan(-1)
        expect.soft(riparianIdx).toBeGreaterThan(-1)
        expect.soft(watercourseIdx).toBeLessThan(riparianIdx)

        // AC12 / AC13 — form controls
        await expect.soft(baselineHabitatDetailsPage.saveButton).toBeVisible()
        await expect.soft(baselineHabitatDetailsPage.cancelLink).toBeVisible()
      })

      // AC6b, AC8b, ACW, ACR and the BMD-597 distinctiveness-scope filter,
      // consolidated: every dropdown's option list on one page load.
      test('AC6b/AC8b/ACW/ACR — dropdowns offer correctly filtered and ordered options', async ({
        baselineHabitatDetailsPage
      }) => {
        await baselineHabitatDetailsPage.open(projectId, watercourseFeatureId)

        // AC6b — habitat type: default first, rest sorted ascending
        const typeTexts = await optionTexts(
          baselineHabitatDetailsPage.habitatTypeSelect
        )
        expect(typeTexts[0]).toBe('Choose habitat type')
        expect(typeTexts.length).toBeGreaterThan(1)
        expect(isSortedAscending(typeTexts.slice(1))).toBe(true)

        // BMD-597 retest fix (PR #146): the type list is filtered to the in-scope
        // V.Low/Low/Medium bands, so High ("Other rivers and streams") and V.High
        // ("Priority habitat") engine types must never appear.
        for (const outOfScopeType of OUT_OF_SCOPE_WATERCOURSE_TYPES) {
          expect(typeTexts).not.toContain(outOfScopeType)
        }
        for (const inScopeType of IN_SCOPE_WATERCOURSE_TYPES) {
          expect(typeTexts).toContain(inScopeType)
        }

        // AC8b — condition: default first, rest ordered by score descending
        await expectConditionOptionsOrderedByScore(
          baselineHabitatDetailsPage.conditionSelect
        )

        // BMD-597 AC set 1: a non-culvert type gets the graded encroachment
        // options without "N/A - Culvert" (the shared watercourse's saved type is
        // never Culvert, so the server-side filter takes this branch).
        await expect(
          baselineHabitatDetailsPage.watercourseEncroachmentSelect
        ).toBeVisible()
        const watercourseTexts = await optionTexts(
          baselineHabitatDetailsPage.watercourseEncroachmentSelect
        )
        expect(watercourseTexts).toEqual([
          WATERCOURSE_ENCROACHMENT_PLACEHOLDER,
          ...NON_CULVERT_WATERCOURSE_ENCROACHMENTS
        ])
        expect(watercourseTexts).not.toContain(CULVERT_ENCROACHMENT)

        await expect(
          baselineHabitatDetailsPage.riparianEncroachmentSelect
        ).toBeVisible()
        const riparianTexts = await optionTexts(
          baselineHabitatDetailsPage.riparianEncroachmentSelect
        )
        expect(riparianTexts).toEqual([
          RIPARIAN_ENCROACHMENT_PLACEHOLDER,
          ...NON_CULVERT_RIPARIAN_ENCROACHMENTS
        ])
        expect(riparianTexts).not.toContain(CULVERT_ENCROACHMENT)
      })

      // BMD-597 AC set 1 (culverts): selecting the Culvert type repopulates both
      // encroachment dropdowns client-side with the single culvert value. Kept as
      // its own test — this is client-side JS behaviour, not page render, and it
      // mutates the form so it cannot share a page load with the assertions above.
      test('ACW/ACR-culvert — selecting the Culvert type narrows both encroachments to N/A - Culvert', async ({
        baselineHabitatDetailsPage
      }) => {
        await baselineHabitatDetailsPage.open(projectId, watercourseFeatureId)
        await baselineHabitatDetailsPage.habitatTypeSelect.selectOption(
          CULVERT_TYPE
        )

        await expect
          .poll(() =>
            optionTexts(
              baselineHabitatDetailsPage.watercourseEncroachmentSelect
            )
          )
          .toEqual([WATERCOURSE_ENCROACHMENT_PLACEHOLDER, CULVERT_ENCROACHMENT])
        await expect
          .poll(() =>
            optionTexts(baselineHabitatDetailsPage.riparianEncroachmentSelect)
          )
          .toEqual([RIPARIAN_ENCROACHMENT_PLACEHOLDER, CULVERT_ENCROACHMENT])
      })

      // BMD-878 AC2, bookmark route — see the Areas-tab AC14 test for why these
      // must keep reaching the page via open()/page.goto() (no Referer). Each link
      // is clicked from its own page load, so they stay in one test only because
      // the second re-opens the page.
      test('AC14/AC15 — Back and Cancel return to the watercourses baseline', async ({
        baselineHabitatDetailsPage,
        page
      }) => {
        await expectBackAndCancelReturnToBaseline(
          page,
          baselineHabitatDetailsPage,
          { projectId, featureId: watercourseFeatureId, type: 'watercourse' }
        )
      })

      test('save watercourse selections redirects to the watercourses baseline', async ({
        baselineHabitatDetailsPage,
        page
      }) => {
        await baselineHabitatDetailsPage.open(projectId, watercourseFeatureId)
        await baselineHabitatDetailsPage.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'watercourse'))
      })
    }
  )

  // BMD-1058 AC3/AC5. The backend cleans a ref before it is saved: it trims the
  // padding. Since BMD-1175 (backend #615) a ref over 99 characters is refused
  // at upload instead of cut, so one at the limit is saved whole (AC8). The
  // grids trim refs when they display them, so they cannot show what was
  // saved; this page's <h1> can, because it prints the stored ref as it is.
  //
  // Runs in both template runs, each uploading its own file (UPLOADED_REFS).
  // The only check that a real upload is cleaned on save. The rule is covered by
  // backend extract-habitat-data.test.js:1339, but only against made-up features,
  // and no integration test reads back a stored ref. Do not delete without a
  // backend integration test that uploads a padded ref and asserts
  // the stored value.
  test.describe(
    'Baseline habitat details — habitat reference cleaning',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
      // The budget sits here because the pair is built in beforeAll, where a
      // per-test setTimeout() comes too late.
      test.describe.configure({
        mode: 'serial',
        timeout: SHARED_PAIR_BUILD_TIMEOUT
      })

      let projectId

      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await getUploadedRefsProject(browser))
      })

      test('saves a padded ref without its leading and trailing spaces', async ({
        areaBaselinePage,
        baselineHabitatDetailsPage
      }) => {
        await areaBaselinePage.open(projectId)
        await areaBaselinePage.refLink(UPLOADED_REFS.padded).click()

        expect(await baselineHabitatDetailsPage.rawHeadingText()).toBe(
          `Habitat ${UPLOADED_REFS.padded}`
        )
      })

      test('saves a ref at the 99-character limit whole', async ({
        areaBaselinePage,
        baselineHabitatDetailsPage
      }) => {
        expect(Array.from(UPLOADED_REFS.long)).toHaveLength(MAX_REF_LENGTH)
        await areaBaselinePage.open(projectId)
        await areaBaselinePage.refLink(gridRefName(UPLOADED_REFS.long)).click()

        expect(await baselineHabitatDetailsPage.rawHeadingText()).toBe(
          `Habitat ${UPLOADED_REFS.long}`
        )
      })
    }
  )

  // BMD-1061 AC4 and AC6. Both refusals save nothing, so they share one
  // legacy-template upload. Sole real-data witnesses that the baseline page
  // refuses a reference: the frontend controller tests mock the backend, the
  // backend's rename rules are tested only in apply-feature-update.test.js
  // against made-up documents, and no integration test sends `ref` on the
  // baseline PUT. Do not delete without integration tests that send a blank
  // ref (400) and a ref another baseline habitat carries on a legacy project
  // (422 HABITAT_REF_IN_USE) to PUT /projects/{id}/features/{featureId}.
  test.describe(
    'Baseline habitat details — habitat reference refusals',
    { tag: '@regression' },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
      test.describe.configure({
        mode: 'serial',
        timeout: SHARED_PAIR_BUILD_TIMEOUT
      })

      let projectId

      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildBaselineOnlyProject(
          browser,
          REF_REFUSALS_FILE
        ))
      })

      const openFromGrid = (page, type, ref) =>
        openBaselineDetailsFromGrid(page, projectId, type, ref)

      // A refusal saves nothing: the other fields changed in the same submit
      // are kept on the error page and absent once the habitat is reopened.
      // Returns what was stored and what was submitted.
      async function changeOtherFields(details) {
        const saved = {
          condition: await details.conditionSelect.inputValue(),
          comment: await details.commentInput.inputValue()
        }
        const submitted = {
          condition: await details.selectDifferentCondition(),
          comment: 'Not saved with a refused reference'
        }
        await details.commentInput.fill(submitted.comment)
        return { saved, submitted }
      }

      async function expectFields(details, { condition, comment }) {
        await expect(details.conditionSelect).toHaveValue(condition)
        await expect(details.commentInput).toHaveValue(comment)
      }

      test('refuses a blank reference, keeping the saved one', async ({
        baselineHabitatDetailsPage,
        page
      }) => {
        await openFromGrid(page, 'area', BLANK_REF_AREA)
        const { saved, submitted } = await changeOtherFields(
          baselineHabitatDetailsPage
        )
        await baselineHabitatDetailsPage.habitatReferenceInput.clear()
        await baselineHabitatDetailsPage.saveButton.click()

        await expect(page).toHaveTitle(/^Error:/)
        await expect(
          baselineHabitatDetailsPage.errorSummaryLink(REF_INVALID_SUMMARY)
        ).toHaveAttribute('href', '#habitatRef')
        await expect(
          baselineHabitatDetailsPage.inlineError(REF_INVALID_INLINE)
        ).toBeVisible()
        await expect(baselineHabitatDetailsPage.heading).toHaveText(
          `Habitat ${BLANK_REF_AREA}`
        )
        await expectFields(baselineHabitatDetailsPage, submitted)
        // A refused save leaves the saved flags as they were (BMD-1114 AC5),
        // whatever the submitted condition would raise.
        await expect(baselineHabitatDetailsPage.flagItems).toHaveText(
          BLANK_REF_AREA_FLAGS
        )

        await baselineHabitatDetailsPage.cancelLink.click()
        await openFromGrid(page, 'area', BLANK_REF_AREA)
        await expect(
          baselineHabitatDetailsPage.habitatReferenceInput
        ).toHaveValue(BLANK_REF_AREA)
        await expectFields(baselineHabitatDetailsPage, saved)
        await expect(baselineHabitatDetailsPage.flagItems).toHaveText(
          BLANK_REF_AREA_FLAGS
        )
      })

      // Hedgerows and watercourses share one reference scope, so a hedgerow
      // cannot take the watercourse's ref either.
      // Legacy only: the backend checks a rename against the other baseline
      // references only for a legacy project. A BNG Service template feature
      // is joined to its post-intervention features by its id, not its ref.
      test(
        "refuses a hedgerow taking a watercourse's reference on a legacy project",
        {
          tag: LEGACY_ONLY
        },
        async ({ baselineHabitatDetailsPage, page }) => {
          await openFromGrid(page, 'hedgerow', 'HR1')
          const { saved, submitted } = await changeOtherFields(
            baselineHabitatDetailsPage
          )
          await baselineHabitatDetailsPage.habitatReferenceInput.fill('R1')
          await baselineHabitatDetailsPage.saveButton.click()

          await expect(page).toHaveTitle(/^Error:/)
          await expect(
            baselineHabitatDetailsPage.errorSummaryLink(REF_IN_USE_SUMMARY)
          ).toHaveAttribute('href', '#habitatRef')
          await expect(
            baselineHabitatDetailsPage.inlineError(REF_IN_USE_INLINE)
          ).toBeVisible()
          await expect(
            baselineHabitatDetailsPage.habitatReferenceInput
          ).toHaveValue('R1')
          await expect(baselineHabitatDetailsPage.heading).toHaveText(
            'Hedgerow HR1'
          )
          await expectFields(baselineHabitatDetailsPage, submitted)

          await baselineHabitatDetailsPage.cancelLink.click()
          await openFromGrid(page, 'hedgerow', 'HR1')
          await expect(
            baselineHabitatDetailsPage.habitatReferenceInput
          ).toHaveValue('HR1')
          await expectFields(baselineHabitatDetailsPage, saved)
        }
      )
    }
  )

  // BMD-1061 AC5. Sole real-data witness that a baseline rename is saved and
  // carried onto the post-intervention row joined to it by ref: the backend
  // covers the rename (apply-feature-update.test.js) and the carry
  // (resync-post-intervention-baseline.test.js) only against made-up
  // documents, and no integration test sends `ref` on the baseline PUT. Do
  // not delete without one that renames a baseline habitat with a Retained
  // row and reads both back. Its own upload, because it renames.
  test.describe(
    'Baseline habitat details — habitat reference rename',
    // Legacy only: a legacy Retained row takes its baseline habitat's ref. The
    // BNG Service template's version is below.
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_PAIR_BUILD_TIMEOUT })

      test('saves a new reference and carries it onto the Retained post-intervention row', async ({
        browser,
        baselineHabitatDetailsPage,
        page
      }) => {
        const newRef = 'H1-RENAMED'
        // One file holding both stages: H1 is Retained.
        const { id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          HEDGEROWS_MIXED_RETENTION_PI_FILE
        )

        const grid = await openBaselineGrid(page, projectId, 'area')
        await grid.refLink('H1').click()
        await baselineHabitatDetailsPage.habitatReferenceInput.fill(newRef)
        await baselineHabitatDetailsPage.saveButton.click()

        await expect(page).toHaveURL(baselinePageUrl(projectId, 'area'))
        await expect(grid.refLink(newRef)).toBeVisible()
        await expect(grid.refLink('H1')).toHaveCount(0)
        await grid.refLink(newRef).click()
        expect(await baselineHabitatDetailsPage.rawHeadingText()).toBe(
          `Habitat ${newRef}`
        )

        expect((await findPiRef(page, projectId, 'area', newRef))?.label).toBe(
          RETAINED
        )
        expect(await findPiRef(page, projectId, 'area', 'H1')).toBeNull()
      })
    }
  )

  test.describe(
    'Baseline habitat details — supporting information',
    // Legacy only: these refs and comments are COMMENTS_FILE's, and a BNG
    // Service template Retained habitat carries a comment of its own. The
    // BNG Service template's baseline comments are checked below.
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
      // Serial pins the edits to one worker. Each test uses its own habitats,
      // except hedgerow H5, the file's only Retained hedgerow, Created
      // hedgerow H3 and Enhanced hedgerow H1: for each, one test reads its
      // empty comment and another edits it, ending with the comment cleared,
      // so the read holds whichever runs first.
      test.describe.configure({
        mode: 'serial',
        timeout: SHARED_PAIR_BUILD_TIMEOUT
      })

      let projectId

      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          COMMENTS_FILE
        ))
      })

      const openFromGrid = (page, type, ref) =>
        openBaselineDetailsFromGrid(page, projectId, type, ref)

      test('shows an imported comment on Retained and Lost habitats, and an empty box otherwise', async ({
        baselineHabitatDetailsPage,
        page
      }) => {
        await openFromGrid(page, 'area', 'H2-2')
        // The textbox is named by its label.
        await expect(baselineHabitatDetailsPage.commentInput).toBeVisible()
        await expect(baselineHabitatDetailsPage.commentHint).toHaveText(
          COMMENT_HINT
        )
        // Padded in the file; trimmed on import (BMD-1100).
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue(
          AREA_H2_2_COMMENT
        )

        await openFromGrid(page, 'hedgerow', 'H2')
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue(
          HEDGEROW_H2_COMMENT
        )

        // Enhanced: the file's comment belongs to the post-intervention habitat.
        await openFromGrid(page, 'area', 'H3')
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue('')

        await openFromGrid(page, 'watercourse', 'R2')
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue('')
      })

      // Sole witness for a comment typed in a real browser. A browser submits a
      // textarea's line breaks as CRLF, so a 999-character comment over several
      // lines arrives longer than 999. The frontend turns CRLF back into LF
      // before counting (habitat-comment.js cleanComment). Its unit tests post
      // CRLF strings to the route directly, and the backend never sees CRLF, so
      // neither can show that a browser's own submission is counted as the user
      // sees it. Saving it again unchanged is the regression the developer
      // flagged (BMD-1112 QA notes): it must not suddenly be refused as too long.
      test('saves a 999-character comment over several lines trimmed, and saves it again unchanged', async ({
        baselineHabitatDetailsPage,
        page
      }) => {
        const comment = Array.from({ length: 10 }, (_, line) =>
          `Line ${line}: `.padEnd(99, 'x')
        ).join('\n')
        expect(Array.from(comment)).toHaveLength(MAX_COMMENT_LENGTH)

        await openFromGrid(page, 'watercourse', 'R3')
        await baselineHabitatDetailsPage.commentInput.fill(`  ${comment}  `)
        await baselineHabitatDetailsPage.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'watercourse'))

        await openFromGrid(page, 'watercourse', 'R3')
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue(
          comment
        )
        await baselineHabitatDetailsPage.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'watercourse'))

        await openFromGrid(page, 'watercourse', 'R3')
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue(
          comment
        )
      })

      test('refuses a comment that is too long and holds an invalid character, saving nothing on the page', async ({
        baselineHabitatDetailsPage,
        page
      }) => {
        const comment = `\uFFFD${'c'.repeat(MAX_COMMENT_LENGTH)}`

        await openFromGrid(page, 'area', 'H2-6')
        const savedCondition =
          await baselineHabitatDetailsPage.conditionSelect.inputValue()
        const newCondition =
          await baselineHabitatDetailsPage.selectDifferentCondition()
        await baselineHabitatDetailsPage.commentInput.fill(comment)
        await baselineHabitatDetailsPage.saveButton.click()

        await expect(page).toHaveURL(/\/baseline-habitat-details/)
        await expect(page).toHaveTitle(/^Error:/)
        // Characters first, then length, and nothing else.
        await expect(baselineHabitatDetailsPage.errorSummaryLinks).toHaveText([
          COMMENT_INVALID_SUMMARY,
          COMMENT_TOO_LONG_SUMMARY
        ])
        for (const summary of [
          COMMENT_INVALID_SUMMARY,
          COMMENT_TOO_LONG_SUMMARY
        ]) {
          await expect(
            baselineHabitatDetailsPage.errorSummaryLink(summary)
          ).toHaveAttribute('href', '#comment')
        }
        await expect(
          baselineHabitatDetailsPage.inlineError(COMMENT_INVALID_INLINE)
        ).toBeVisible()
        await expect(
          baselineHabitatDetailsPage.inlineError(COMMENT_TOO_LONG_INLINE)
        ).toBeVisible()
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue(
          comment
        )
        await expect(baselineHabitatDetailsPage.conditionSelect).toHaveValue(
          newCondition
        )

        await baselineHabitatDetailsPage.cancelLink.click()
        await openFromGrid(page, 'area', 'H2-6')
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue('')
        await expect(baselineHabitatDetailsPage.conditionSelect).toHaveValue(
          savedCondition
        )
      })

      // BMD-1187. With the two Retained tests in the tree describe below, the
      // sole witness that a baseline comment reaches a Retained habitat's
      // page. The backend integration tests (features.test.js, "returns a
      // Retained hedgerow's baseline comment") seed their documents rather
      // than upload a file, and the frontend controller tests
      // (controller-retained-supporting-information.test.js) mock the
      // backend. Without these, nothing proves an imported or edited comment
      // shows on the page, or that a habitat without one shows "No data".
      test("shows a Retained habitat's baseline comment read-only, and No data without one", async ({
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        // H2-2's comment was imported onto its baseline habitat (BMD-1100).
        await openRetainedPiDetails(page, projectId, 'area', 'H2-2')
        await expect(details.supportingInformationValue).toHaveText(
          AREA_H2_2_COMMENT
        )
        await expect(details.commentInput).toHaveCount(0)
        // The rest of the page is as BMD-608/BMD-1180 left it, with the new
        // row last in the section, above the "View baseline details" link.
        await expect(details.stackedFieldLabels).toHaveText(
          RETAINED_SECTION_LABELS
        )
        await details.assertRetainedRefForm({ ref: 'H2-2' })
        await expect(details.habitatUnitsValue).toHaveText(UNITS_TWO_DP_PATTERN)
        const valueBox = await details.supportingInformationValue.boundingBox()
        const linkBox = await details.viewBaselineLink.boundingBox()
        expect(valueBox.y).toBeLessThan(linkBox.y)

        await openRetainedPiDetails(page, projectId, 'area', 'H1')
        await expect(details.supportingInformationValue).toHaveText(
          NO_SUPPORTING_INFORMATION
        )

        await openRetainedPiDetails(
          page,
          projectId,
          'hedgerow',
          RETAINED_HEDGEROW_REF
        )
        await expect(details.supportingInformationValue).toHaveText(
          NO_SUPPORTING_INFORMATION
        )
        await expect(details.commentInput).toHaveCount(0)
      })

      // Ends with H5's comment cleared, so the test above holds whichever
      // runs first.
      test('shows an edited comment on the Retained habitat with its line breaks, and No data once cleared', async ({
        baselineHabitatDetailsPage,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const comment = [
          'Hedgerow retained along the northern boundary.',
          'Gaps to be planted up in winter 2027.',
          '',
          'See the landscape plan, drawing LP-04.'
        ].join('\n')
        const rowBefore = await retainedPiRow(
          page,
          projectId,
          'hedgerow',
          RETAINED_HEDGEROW_REF
        )
        expect(rowBefore.Status).toBe(STATUS_COMPLETE)

        await openFromGrid(page, 'hedgerow', RETAINED_HEDGEROW_REF)
        await baselineHabitatDetailsPage.commentInput.fill(comment)
        await baselineHabitatDetailsPage.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'hedgerow'))

        await openRetainedPiDetails(
          page,
          projectId,
          'hedgerow',
          RETAINED_HEDGEROW_REF
        )
        // innerText follows the rendered white-space, so it holds the line
        // breaks, blank line included, only if the page shows them.
        expect(await details.supportingInformationValue.innerText()).toBe(
          comment
        )

        await openFromGrid(page, 'hedgerow', RETAINED_HEDGEROW_REF)
        await baselineHabitatDetailsPage.commentInput.fill('')
        await baselineHabitatDetailsPage.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'hedgerow'))

        // A comment, or its absence, leaves status and units alone.
        expect(
          await retainedPiRow(
            page,
            projectId,
            'hedgerow',
            RETAINED_HEDGEROW_REF
          )
        ).toEqual(rowBefore)
        await openRetainedPiDetails(
          page,
          projectId,
          'hedgerow',
          RETAINED_HEDGEROW_REF
        )
        await expect(details.supportingInformationValue).toHaveText(
          NO_SUPPORTING_INFORMATION
        )
      })

      // BMD-1153 AC1 and AC2, and BMD-1190 AC1 and AC2. Sole real-data
      // witness for a Created or Enhanced habitat's own comment box. The
      // frontend controller tests (controller-supporting-information.test.js)
      // mock the backend, and the backend integration test
      // (comment-import.test.js) never renders. Without this, nothing proves
      // that a Created or Enhanced row's imported comment reaches its edit
      // form, or that a Lost area imported as Created gets the box too.
      test("shows a Created or Enhanced habitat's own comment in an editable box, and an empty box without one", async ({
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        await openPiDetails(page, projectId, 'watercourse', 'R4', CREATED)
        await expect(details.commentInput).toHaveValue(WATERCOURSE_R4_COMMENT)
        await expect(details.commentHint).toHaveText(CREATED_COMMENT_HINT)
        await expect(page.getByText(CHARACTER_COUNT_PATTERN)).toHaveCount(0)
        // Below the units, above Save and Cancel.
        const unitsBox = await details.habitatUnitsValue.boundingBox()
        const commentBox = await details.commentInput.boundingBox()
        const saveBox = await details.saveButton.boundingBox()
        expect(commentBox.y).toBeGreaterThan(unitsBox.y)
        expect(saveBox.y).toBeGreaterThan(commentBox.y)
        await expect(details.cancelLink).toBeVisible()
        await expect(details.uploadFileButton).toBeVisible()

        // No comment: an empty box, and the units the list shows.
        const row = await piRowUnits(
          page,
          projectId,
          'hedgerow',
          CREATED_HEDGEROW_REF
        )
        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          CREATED_HEDGEROW_REF,
          CREATED
        )
        await expect(details.commentInput).toHaveValue('')
        await expect(details.commentHint).toHaveText(CREATED_COMMENT_HINT)
        await expect(details.habitatUnitsValue).toHaveText(row.Units)

        await openPiDetails(page, projectId, 'area', 'H2-1', CREATED)
        await expect(details.commentInput).toHaveValue('')

        // Enhanced: H3's imported comment is its own, so its baseline box is
        // empty (the first test). H1 has none, which leaves its units alone.
        await openPiDetails(page, projectId, 'area', 'H3', ENHANCED)
        await expect(details.commentInput).toHaveValue(AREA_H3_COMMENT)
        await expect(details.commentHint).toHaveText(CREATED_COMMENT_HINT)

        const enhancedRow = await piRowUnits(
          page,
          projectId,
          'hedgerow',
          ENHANCED_HEDGEROW_REF
        )
        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          ENHANCED_HEDGEROW_REF,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue('')
        await expect(details.habitatUnitsValue).toHaveText(enhancedRow.Units)
      })

      // BMD-1190 AC2 and AC4. Sole witness for an Enhanced area's comment
      // saved through the areas route and shown again. The backend
      // integration test (comment-import.test.js, "saves an Enhanced area,
      // tree and hedgerow comment…") saves through the API and never renders,
      // and the frontend controller tests post to a mocked backend. Without
      // this, nothing proves the Enhanced form sends its comment, or that its
      // baseline habitat's comment stays out of the Enhanced box. Ends with
      // both comments cleared.
      test("saves an Enhanced area's own comment trimmed, apart from its baseline habitat's comment", async ({
        baselineHabitatDetailsPage,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const baselineComment = 'Grassland mown twice a year.'
        const comment = [
          'Enhancement agreed with the ecologist.',
          '  Indented line kept as typed.',
          '',
          'Monitoring report due in year 5.'
        ].join('\n')

        await openFromGrid(page, 'area', ENHANCED_AREA_REF)
        await baselineHabitatDetailsPage.commentInput.fill(baselineComment)
        await baselineHabitatDetailsPage.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'area'))

        const rowBefore = await piRowUnits(
          page,
          projectId,
          'area',
          ENHANCED_AREA_REF
        )
        await openPiDetails(
          page,
          projectId,
          'area',
          ENHANCED_AREA_REF,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue('')
        await details.commentInput.fill(`  \n ${comment}\n\n  `)
        await details.saveButton.click()
        await expect(page).toHaveURL(piPageUrl(projectId, 'area'))
        expect(
          await piRowUnits(page, projectId, 'area', ENHANCED_AREA_REF)
        ).toEqual(rowBefore)

        await openPiDetails(
          page,
          projectId,
          'area',
          ENHANCED_AREA_REF,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue(comment)
        await details.viewBaselineLink.click()
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue(
          baselineComment
        )

        // Whitespace alone saves as no comment.
        await openPiDetails(
          page,
          projectId,
          'area',
          ENHANCED_AREA_REF,
          ENHANCED
        )
        await details.commentInput.fill('  \n \n  ')
        await details.saveButton.click()
        await expect(page).toHaveURL(piPageUrl(projectId, 'area'))
        await openPiDetails(
          page,
          projectId,
          'area',
          ENHANCED_AREA_REF,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue('')

        await openFromGrid(page, 'area', ENHANCED_AREA_REF)
        await baselineHabitatDetailsPage.commentInput.fill('')
        await baselineHabitatDetailsPage.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'area'))
      })

      // BMD-1190 AC4. Sole witness for an Enhanced hedgerow's comment saved
      // through the hedgerows route, for the reasons given above. Ends with
      // H1's comment cleared, so the read in the box test holds whichever
      // runs first.
      test("saves an Enhanced hedgerow's own comment, leaving units and status alone, and clears it when blank", async ({
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const comment = 'Hedgerow laid in winter 2027; gaps planted with hazel.'
        const rowBefore = await piRowUnits(
          page,
          projectId,
          'hedgerow',
          ENHANCED_HEDGEROW_REF
        )

        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          ENHANCED_HEDGEROW_REF,
          ENHANCED
        )
        await details.commentInput.fill(comment)
        await details.saveButton.click()
        await expect(page).toHaveURL(piPageUrl(projectId, 'hedgerow'))
        expect(
          await piRowUnits(page, projectId, 'hedgerow', ENHANCED_HEDGEROW_REF)
        ).toEqual(rowBefore)

        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          ENHANCED_HEDGEROW_REF,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue(comment)
        await details.commentInput.fill('   ')
        await details.saveButton.click()
        await expect(page).toHaveURL(piPageUrl(projectId, 'hedgerow'))

        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          ENHANCED_HEDGEROW_REF,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue('')
      })

      // BMD-1153 AC1 and AC4. Sole witness for a Created habitat's comment
      // typed in a real browser and shown again. The backend integration test
      // (comment-import.test.js) saves through the API, and the frontend
      // controller tests post to a mocked backend, so neither shows the CRLF
      // a browser submits being saved as typed, or the saved text filling the
      // box. Ends with H3's comment cleared, so the test above holds
      // whichever runs first.
      test("saves a Created hedgerow's comment trimmed with its line breaks, leaving units and status alone, and clears it when blank", async ({
        hedgerowsPostInterventionPage: hedgerowsPage,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const comment = [
          ...Array.from(
            { length: 8 },
            (_, line) =>
              `Line ${line + 1}: gaps planted up with hawthorn, blackthorn and hazel.`
          ),
          '',
          'Café naïve façade – “quotes” £20 ½ °C'
        ].join('\n')
        const rowBefore = await piRowUnits(
          page,
          projectId,
          'hedgerow',
          CREATED_HEDGEROW_REF
        )
        const totalBefore = await hedgerowsPage.tileUnits(
          POST_INTERVENTION_TILE
        )

        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          CREATED_HEDGEROW_REF,
          CREATED
        )
        await details.commentInput.fill(`  \n ${comment}\n\n  `)
        await details.saveButton.click()
        await expect(page).toHaveURL(piPageUrl(projectId, 'hedgerow'))
        expect(
          await piRowUnits(page, projectId, 'hedgerow', CREATED_HEDGEROW_REF)
        ).toEqual(rowBefore)
        expect(await hedgerowsPage.tileUnits(POST_INTERVENTION_TILE)).toBe(
          totalBefore
        )

        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          CREATED_HEDGEROW_REF,
          CREATED
        )
        await expect(details.commentInput).toHaveValue(comment)
        // AC1: taller than the box, so it scrolls within it.
        const scroll = await details.commentInput.evaluate((element) => {
          element.scrollTop = element.scrollHeight
          return {
            hidden: element.scrollHeight - element.clientHeight,
            scrollTop: element.scrollTop
          }
        })
        expect(scroll.hidden).toBeGreaterThan(0)
        expect(scroll.scrollTop).toBeGreaterThan(0)

        // Whitespace alone saves as no comment.
        await details.commentInput.fill('  \n \n  ')
        await details.saveButton.click()
        await expect(page).toHaveURL(piPageUrl(projectId, 'hedgerow'))
        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          CREATED_HEDGEROW_REF,
          CREATED
        )
        await expect(details.commentInput).toHaveValue('')
      })
    }
  )

  test.describe(
    'Baseline habitat details — supporting information on a tree',
    // Legacy only: these refs are TREES_COMMENT_FILE's.
    { tag: ['@regression', LEGACY_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
      test.describe.configure({
        mode: 'serial',
        timeout: SHARED_PAIR_BUILD_TIMEOUT
      })

      let projectId

      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          TREES_COMMENT_FILE
        ))
      })

      // The only journey save of a baseline tree. Until backend PR #629 the
      // backend refused a tree edit as an unknown layer, which the frontend's
      // mocked tests could not see.
      // Also BMD-1187's only witness for the tree layer: backend integration
      // reads a Retained row's comment from the habitats and hedgerows layers
      // alone (features.test.js), and the frontend's tree page test mocks it.
      test("saves an individual tree's comment trimmed, and shows it on the Retained tree", async ({
        baselineHabitatDetailsPage,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const comment = 'Veteran features noted on the north side.'
        const grid = await openBaselineGrid(page, projectId, 'area')
        await grid.refLink('T001').click()
        await baselineHabitatDetailsPage.commentInput.fill(`  ${comment}  `)
        await baselineHabitatDetailsPage.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'area'))

        await grid.refLink('T001').click()
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue(
          comment
        )

        await openRetainedPiDetails(page, projectId, 'area', 'T001')
        await expect(details.supportingInformationValue).toHaveText(comment)
        await expect(details.commentInput).toHaveCount(0)
      })

      // BMD-1187, the only witness for the watercourse layer (see above) and
      // for the layout: a long comment wraps inside the content column,
      // unbroken word included, with nothing cut off. Frontend tests check
      // the text and the class, and cannot see the layout.
      test('shows a long comment in full on a Retained watercourse, wrapping within the column, and No data without one', async ({
        baselineHabitatDetailsPage,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const longWord = 'Supercalifragilisticexpialidocious'.repeat(4)
        const comment = `${'The watercourse is retained in full and protected by a ten metre buffer throughout construction. '.repeat(8)}Reference ${longWord} ends here.`
        expect(comment.length).toBeLessThanOrEqual(MAX_COMMENT_LENGTH)

        const grid = await openBaselineGrid(page, projectId, 'watercourse')
        await grid.refLink('R003').click()
        await baselineHabitatDetailsPage.commentInput.fill(comment)
        await baselineHabitatDetailsPage.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'watercourse'))

        await openRetainedPiDetails(page, projectId, 'watercourse', 'R003')
        await expect(details.supportingInformationValue).toHaveText(comment)
        await expectWrapsWithinColumn(details.supportingInformationValue)

        await openRetainedPiDetails(page, projectId, 'watercourse', 'R005')
        await expect(details.supportingInformationValue).toHaveText(
          NO_SUPPORTING_INFORMATION
        )
      })

      // BMD-1190, for the Enhanced tree the developer added to the ticket's
      // scope. Sole witness for an Enhanced tree's comment saved through the
      // trees route: comment-import.test.js saves through the API, and the
      // frontend tests mock the backend. Its baseline tree is read from the
      // grid, though the form links to it with "View baseline details". T005 is
      // Complete: saving an Incomplete Enhanced tree, comment or not, turns
      // its blank units into 0.00, which would hide what the comment does.
      test("saves an Enhanced tree's own comment trimmed, apart from its baseline tree", async ({
        baselineHabitatDetailsPage,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const comment = 'Crown lifted and deadwood retained for habitat value.'
        const rowBefore = await piRowUnits(
          page,
          projectId,
          'area',
          ENHANCED_TREE_REF
        )

        await openPiDetails(
          page,
          projectId,
          'area',
          ENHANCED_TREE_REF,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue('')
        await expect(details.viewBaselineLink).toBeVisible()
        await details.commentInput.fill(`  ${comment}  `)
        await details.saveButton.click()
        await expect(page).toHaveURL(piPageUrl(projectId, 'area'))
        expect(
          await piRowUnits(page, projectId, 'area', ENHANCED_TREE_REF)
        ).toEqual(rowBefore)

        await openPiDetails(
          page,
          projectId,
          'area',
          ENHANCED_TREE_REF,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue(comment)

        const grid = await openBaselineGrid(page, projectId, 'area')
        await grid.refLink(ENHANCED_TREE_REF).click()
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue('')
      })
    }
  )

  // ─── BNG Service template references and comments (BMD-1088) ─────────────────
  //
  // What a BNG Service template project does where the legacy describes above
  // are legacy only: the baseline comments its file carries, and a baseline
  // rename, which leaves the post-intervention features' own refs alone.

  test.describe(
    'Baseline habitat details — BNG Service template references and comments',
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_PAIR_BUILD_TIMEOUT })

      test("shows each baseline habitat's imported comment, a tree's among them, and an empty box without one", async ({
        browser,
        baselineHabitatDetailsPage,
        page
      }) => {
        const { id: projectId } = await getRunAllUnitTypesProject(browser)

        for (const [type, ref, comment] of SERVICE_TEMPLATE_BASELINE_COMMENTS) {
          const grid = await openBaselineGrid(page, projectId, type)
          await grid.refLink(ref).click()
          await expect(page).toHaveURL(/\/baseline-habitat-details/)
          await expect(
            baselineHabitatDetailsPage.commentInput,
            ref
          ).toHaveValue(comment)
        }
      })

      // Once a project has post-intervention data its baseline is locked
      // (BMD-1194): the page shows each value as text, with no form, and a
      // save from a page opened before the upload changes nothing.
      test('locks a baseline habitat once post-intervention data is uploaded, saving nothing from a page opened before it', async ({
        createProjectFlow,
        projectDashboardPage,
        uploadBaselineFileFlow,
        uploadPostInterventionFileFlow,
        baselineHabitatDetailsPage,
        page
      }) => {
        // Ten characters at most, so the grids would show it whole.
        const newRef = `${SERVICE_TEMPLATE_RETAINED_AREA_REF}-NEW`
        const { id: projectId } = await setupProject(
          createProjectFlow,
          projectDashboardPage,
          PROJECT_LABEL
        )
        await uploadBaselineFileFlow.uploadFileAndWaitForSummary(
          projectId,
          DEFAULT_SITE_BASELINE
        )

        // A page opened while the baseline could still be edited.
        const stalePage = await page.context().newPage()
        const stale = new BaselineHabitatDetailsPage(stalePage)
        await openBaselineDetailsFromGrid(
          stalePage,
          projectId,
          'area',
          SERVICE_TEMPLATE_RETAINED_AREA_REF
        )
        await expect(stale.habitatReferenceInput).toHaveValue(
          SERVICE_TEMPLATE_RETAINED_AREA_REF
        )

        await uploadPostInterventionFileFlow.uploadFileAndWaitForSummary(
          projectId,
          DEFAULT_SITE
        )

        await stale.habitatReferenceInput.fill(newRef)
        await stale.saveButton.click()
        await expect(stale.lockedValue('Habitat reference')).toHaveText(
          SERVICE_TEMPLATE_RETAINED_AREA_REF
        )
        await expect(stale.saveButton).toHaveCount(0)
        await stalePage.close()

        const grid = await openBaselineGrid(page, projectId, 'area')
        await expect(
          grid.refLink(SERVICE_TEMPLATE_RETAINED_AREA_REF)
        ).toBeVisible()
        await expect(grid.refLink(newRef)).toHaveCount(0)

        await grid.refLink(SERVICE_TEMPLATE_RETAINED_AREA_REF).click()
        await expect(page).toHaveURL(/\/baseline-habitat-details/)
        await expect(
          baselineHabitatDetailsPage.lockedValue('Habitat reference')
        ).toHaveText(SERVICE_TEMPLATE_RETAINED_AREA_REF)
        await expect(
          baselineHabitatDetailsPage.habitatReferenceInput
        ).toHaveCount(0)
        await expect(baselineHabitatDetailsPage.conditionSelect).toHaveCount(0)
        await expect(baselineHabitatDetailsPage.commentInput).toHaveCount(0)
        await expect(baselineHabitatDetailsPage.lockedComment).toHaveText(
          NO_SUPPORTING_INFORMATION
        )
        await expect(baselineHabitatDetailsPage.saveButton).toHaveCount(0)
        await expect(baselineHabitatDetailsPage.backLink).toBeVisible()
        await expect(baselineHabitatDetailsPage.cancelLink).toBeVisible()
      })

      // The locked page for each feature type (BMD-1194 AC2–AC4), on the
      // shared default site, which this test only reads. Every field the
      // type locks is text under its label, the display-only values are
      // still shown, the comment is shown in full without its hint, and
      // nothing on the page can be changed or says why. Back and Cancel keep
      // their targets: both return to the grid the page was opened from.
      // The tree (BMD-1117 AC6) shows its size class as text in the place its
      // dropdown takes on an editable page: between its reference and size.
      test('shows a locked area, tree, hedgerow and watercourse as text, with no form, hint or message', async ({
        browser,
        baselineHabitatDetailsPage: details,
        page
      }) => {
        const { id: projectId } =
          await getRunAllUnitTypesPostInterventionProject(browser)
        const main = page.getByRole('main')

        for (const parent of SERVICE_TEMPLATE_LOCKED_PARENTS) {
          const { type, ref } = parent
          await openBaselineDetailsFromGrid(page, projectId, type, ref)
          await expect(details.headingTitle, ref).toHaveText(parent.heading)

          await expect(
            details.lockedValue('Habitat reference'),
            ref
          ).toHaveText(ref)
          for (const [label, value] of Object.entries(parent.values)) {
            await expect(
              details.lockedValue(label),
              `${ref} ${label}`
            ).toContainText(value)
          }
          if (parent.isTree) {
            const [refTop, treeSizeTop, sizeTop] =
              await details.verticalPositions(
                details.habitatReferenceKey,
                details.treeSizeKey,
                details.areaSizeKey
              )
            expect(treeSizeTop, ref).toBeGreaterThan(refTop)
            expect(treeSizeTop, ref).toBeLessThan(sizeTop)
            await expect(details.numberOfTreesKey, ref).toHaveCount(0)
          }
          for (const label of [
            parent.size,
            'Distinctiveness',
            'Strategic significance',
            'Required action to meet trading rules'
          ]) {
            await expect(
              details.lockedValue(label),
              `${ref} ${label}`
            ).not.toBeEmpty()
          }
          await expect(details.habitatUnitsKey, ref).toBeVisible()

          await expect(details.lockedComment, ref).toHaveText(parent.comment)
          await expect(details.commentInput, ref).toHaveCount(0)
          await expect(main.getByText(COMMENT_HINT), ref).toHaveCount(0)

          await expect(main.getByRole('textbox'), ref).toHaveCount(0)
          await expect(main.getByRole('combobox'), ref).toHaveCount(0)
          await expect(details.saveButton, ref).toHaveCount(0)
          await expect(main.getByRole('alert'), ref).toHaveCount(0)
          await expect(main.getByText(LOCK_MESSAGE_TEXT), ref).toHaveCount(0)

          const gridPath = baselinePagePath(projectId, type)
          await expect(details.backLink, ref).toHaveAttribute(
            'href',
            new RegExp(`^${gridPath}(?:[?#]|$)`)
          )
          await details.cancelLink.click()
          await expect(page, ref).toHaveURL(baselinePageUrl(projectId, type))
        }
      })

      // The edit route cleans a typed ref as an upload does: it trims the
      // padding, and keeps one at the limit whole. The grids trim and cut refs
      // when they show them, so the <h1>, which prints the stored ref as it
      // is, is read instead.
      test('saves a typed reference without its padding, and one at the 99-character limit whole', async ({
        browser,
        baselineHabitatDetailsPage,
        page
      }) => {
        const paddedRef = `${SERVICE_TEMPLATE_TYPED_REF_AREA}-NEW`
        const longRef = `${SERVICE_TEMPLATE_TYPED_REF_AREA}-`.padEnd(
          MAX_REF_LENGTH,
          'ABCDEFGHIJ'
        )
        expect(Array.from(longRef)).toHaveLength(MAX_REF_LENGTH)
        // Its own project: the saves rename a habitat.
        const { id: projectId } = await buildBaselineOnlyProject(
          browser,
          DEFAULT_SITE_BASELINE
        )

        const grid = await openBaselineGrid(page, projectId, 'area')
        await grid.refLink(SERVICE_TEMPLATE_TYPED_REF_AREA).click()
        await baselineHabitatDetailsPage.habitatReferenceInput.fill(
          `  ${paddedRef}  `
        )
        await baselineHabitatDetailsPage.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'area'))
        await grid.refLink(paddedRef).click()
        expect(await baselineHabitatDetailsPage.rawHeadingText()).toBe(
          `Habitat ${paddedRef}`
        )

        await baselineHabitatDetailsPage.habitatReferenceInput.fill(longRef)
        await baselineHabitatDetailsPage.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'area'))
        await grid.refLink(gridRefName(longRef)).click()
        expect(await baselineHabitatDetailsPage.rawHeadingText()).toBe(
          `Habitat ${longRef}`
        )
      })

      // A legacy project refuses this rename (the refusals describe above).
      // A BNG Service template project allows it: each post-intervention
      // feature names its baseline parent by id, so a repeated ref joins no
      // feature to another's parent. The rename is made on a baseline-stage
      // project, as a post-intervention upload locks the baseline (BMD-1194).
      test("lets a hedgerow take a watercourse's reference", async ({
        browser,
        baselineHabitatDetailsPage,
        page
      }) => {
        // Its own project: the save renames a hedgerow.
        const { id: projectId } = await buildBaselineOnlyProject(
          browser,
          DEFAULT_SITE_BASELINE
        )

        const grid = await openBaselineGrid(page, projectId, 'hedgerow')
        await grid.refLink(SERVICE_TEMPLATE_RENAMED_HEDGEROW).click()
        await baselineHabitatDetailsPage.habitatReferenceInput.fill(
          SERVICE_TEMPLATE_WATERCOURSE_REF
        )
        await baselineHabitatDetailsPage.saveButton.click()

        await expect(page).toHaveURL(baselinePageUrl(projectId, 'hedgerow'))
        await expect(
          grid.refLink(SERVICE_TEMPLATE_WATERCOURSE_REF)
        ).toBeVisible()
        await expect(
          grid.refLink(SERVICE_TEMPLATE_RENAMED_HEDGEROW)
        ).toHaveCount(0)
        const watercourses = await openBaselineGrid(
          page,
          projectId,
          'watercourse'
        )
        await expect(
          watercourses.refLink(SERVICE_TEMPLATE_WATERCOURSE_REF)
        ).toBeVisible()
      })
    }
  )

  // BMD-1117: a BNG Service template tree's size class on its baseline page,
  // before any post-intervention upload. The small site's baseline-stage file
  // holds one tree per size class (T001 Small … T004 Very large), each Medium
  // distinctiveness. Its own upload, as two tests save trees and read the
  // area totals; serial pins them to one worker and one copy. Each test uses
  // its own tree and reads the totals before and after its own save.
  test.describe(
    'Baseline habitat details — BNG Service template tree size',
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
      test.describe.configure({
        mode: 'serial',
        timeout: SHARED_PAIR_BUILD_TIMEOUT
      })

      let projectId

      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildBaselineOnlyProject(
          browser,
          SMALL_SITE_BASELINE
        ))
      })

      async function readAreaGrid(page, ref) {
        const grid = await openBaselineGrid(page, projectId, 'area')
        return {
          grid,
          row: await grid.rowValues(ref),
          sizeTotal: hectares(await grid.totalsCell('size').innerText()),
          unitsTotal: Number(await grid.totalsCell('units').innerText())
        }
      }

      async function expectTreeSizeBetweenRefAndSize(details) {
        const [refTop, treeSizeTop, sizeTop] = await details.verticalPositions(
          details.habitatReferenceInput,
          details.treeSizeSelect,
          details.areaSizeKey
        )
        expect(treeSizeTop).toBeGreaterThan(refTop)
        expect(treeSizeTop).toBeLessThan(sizeTop)
      }

      // AC1. Sole real-data witness of the Tree size dropdown: the frontend's
      // controller.test.js (tree size describe) renders it from a mocked
      // feature, so nothing else proves the backend's stored treeSize reaches
      // it. Also BMD-1172 AC10/AC12's only baseline-page check: Broad habitat
      // fixed, Habitat type narrowed to the two tree types.
      test("shows a tree's saved size class in a Tree size dropdown between its reference and size, with no number of trees", async ({
        baselineHabitatDetailsPage: details,
        page
      }) => {
        const { row } = await readAreaGrid(page, 'T001')
        await openBaselineDetailsFromGrid(page, projectId, 'area', 'T001')

        await expect(details.treeSizeSelect).toHaveValue('Small')
        expect(await details.optionTexts(details.treeSizeSelect)).toEqual(
          TREE_SIZE_OPTION_TEXTS
        )
        expect(await details.optionValues(details.treeSizeSelect)).toEqual(
          TREE_SIZE_OPTION_VALUES
        )
        await expectTreeSizeBetweenRefAndSize(details)
        await expect(details.numberOfTreesKey).toHaveCount(0)

        await expect(details.lockedValue('Size (hectares)')).toHaveText(
          row.size
        )
        expect(await details.habitatUnitsText()).toBe(row.units)
        await expect(details.lockedValue('Broad habitat')).toHaveText(
          'Individual trees'
        )
        await expect(details.broadHabitatSelect).toHaveCount(0)
        expect(
          (await details.optionTexts(details.habitatTypeSelect)).sort()
        ).toEqual(['Rural tree', 'Urban tree'])
      })

      // AC4 Scenario A, with AC3 Scenario A before the save. Sole witness for
      // a baseline tree's size class saved through the browser: backend
      // features.test.js:659 and apply-feature-update.test.js:3623/3638 cover
      // the re-pricing as unit tests, and no integration test sends treeSize.
      // Also the only check that choosing a size recalculates nothing before
      // Save: the client script's tests never change #treeSize. Redundant
      // once an integration test saves a new size class and the client test
      // changes #treeSize.
      test('saves a new size class, re-pricing the tree Complete and moving the area totals, with nothing recalculated before Save', async ({
        baselineHabitatDetailsPage: details,
        page
      }) => {
        const before = await readAreaGrid(page, 'T004')
        await openBaselineDetailsFromGrid(page, projectId, 'area', 'T004')
        await expect(details.treeSizeSelect).toHaveValue('Very large')
        const type = await details.habitatTypeSelect.inputValue()
        const condition = await details.conditionSelect.inputValue()

        await details.treeSizeSelect.selectOption('Small')
        await expect(details.habitatTypeSelect).toHaveValue(type)
        await expect(details.conditionSelect).toHaveValue(condition)
        await expect(details.lockedValue('Size (hectares)')).toHaveText(
          before.row.size
        )
        expect(await details.habitatUnitsText()).toBe(before.row.units)

        await details.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'area'))

        const after = await readAreaGrid(page, 'T004')
        expect(hectares(after.row.size)).toBe(SMALL_TREE_HECTARES)
        // Only the size, units and status move: priced from the tree's
        // multipliers before the save, a save that also changed one fails.
        expect(after.row).toEqual({
          ...before.row,
          size: after.row.size,
          units: after.row.units,
          status: STATUS_COMPLETE
        })
        const units = treeUnits({
          ...before.row,
          size: `${SMALL_TREE_HECTARES}ha`
        })
        expect(Math.abs(Number(after.row.units) - units)).toBeLessThanOrEqual(
          unitsTolerance(units)
        )
        expect(before.sizeTotal - after.sizeTotal).toBeCloseTo(
          hectares(before.row.size) - SMALL_TREE_HECTARES,
          6
        )
        expect(
          Math.abs(
            before.unitsTotal -
              after.unitsTotal -
              (Number(before.row.units) - Number(after.row.units))
          )
        ).toBeLessThanOrEqual(UNITS_DIFFERENCE_TOLERANCE)

        await after.grid.refLink('T004').click()
        await expect(details.treeSizeSelect).toHaveValue('Small')
      })

      // AC4 Scenario B, AC3 Scenario B before the save, and AC2 once saved.
      // Sole witness for a cleared size class end to end: backend
      // required-attribute-completeness.test.js:29 and
      // apply-feature-update.test.js:3973 are unit tests, the frontend's
      // "No data" tests mock the feature, and no fixture holds a tree with no
      // size class, so this save is the only way the suite reaches AC2.
      // Redundant once an integration test sends treeSize: null and a fixture
      // carries an unsized tree.
      test('saves a cleared size class as Incomplete with no units and its size kept, then shows No data with the blank choice', async ({
        baselineHabitatDetailsPage: details,
        page
      }) => {
        const before = await readAreaGrid(page, 'T003')
        await openBaselineDetailsFromGrid(page, projectId, 'area', 'T003')
        await expect(details.treeSizeSelect).toHaveValue('Large')
        const type = await details.habitatTypeSelect.inputValue()
        const condition = await details.conditionSelect.inputValue()

        await details.treeSizeSelect.selectOption('')
        await expect(details.habitatTypeSelect).toHaveValue(type)
        await expect(details.conditionSelect).toHaveValue(condition)
        await expect(details.lockedValue('Size (hectares)')).toHaveText(
          before.row.size
        )
        expect(await details.habitatUnitsText()).toBe(before.row.units)

        await details.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'area'))
        await expect(details.errorSummary).toHaveCount(0)

        // Incomplete rows show a blank Units cell (BMD-1070: units saved
        // null). The saved area still counts towards the size total.
        // Only units and status move, so a save that also changed the tree's
        // type or condition fails. With no units, its condition shows without
        // its score.
        const after = await readAreaGrid(page, 'T003')
        expect(after.row).toEqual({
          ...before.row,
          units: '',
          status: STATUS_INCOMPLETE,
          condition: before.row.condition.replace(/ \([\d.]+\)$/, '')
        })
        expect(after.sizeTotal).toBe(before.sizeTotal)
        expect(
          Math.abs(
            before.unitsTotal - after.unitsTotal - Number(before.row.units)
          )
        ).toBeLessThanOrEqual(UNITS_DIFFERENCE_TOLERANCE)

        await after.grid.refLink('T003').click()
        await expect(details.treeSizeSelect).toHaveValue('')
        expect(await details.optionTexts(details.treeSizeSelect)).toEqual(
          TREE_SIZE_OPTION_TEXTS
        )
        await expectTreeSizeBetweenRefAndSize(details)
        await expect(details.lockedValue('Size (hectares)')).toHaveText(NO_DATA)
        expect(await details.habitatUnitsText()).toBe(NO_DATA)
        await expect(details.saveButton).toBeVisible()

        // Saved Large again, the tree with no size class is priced as before.
        await details.treeSizeSelect.selectOption('Large')
        await details.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(projectId, 'area'))
        const restored = await readAreaGrid(page, 'T003')
        expect(restored.row).toEqual(before.row)
        expect(restored.sizeTotal).toBe(before.sizeTotal)
        expect(restored.unitsTotal).toBe(before.unitsTotal)
      })
    }
  )

  // What the legacy supporting information describes check, on a BNG Service
  // template project. Its files carry a Comment on every table, so a Created
  // or Enhanced feature's own comment is the file's, and a Retained feature
  // keeps a copy of its own that its page never shows: the page shows the
  // comment of the baseline parent it names.
  //
  // A post-intervention upload locks the baseline (BMD-1194), so the baseline
  // comments are edited on the default site's baseline-stage file, and the
  // post-intervention pages read on the default site, where each baseline
  // comment is the file's.
  //
  // Serial pins the edits to one worker, on one copy of each.
  // Each test uses its own features, except HG009 and HG005: the box test
  // reads their empty comment and a later test edits it, ending with the
  // comment cleared, so the read holds whichever runs first.
  test.describe(
    'Baseline habitat details — BNG Service template supporting information',
    { tag: ['@regression', SERVICE_TEMPLATE_ONLY] },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
      test.describe.configure({
        mode: 'serial',
        timeout: SHARED_PAIR_BUILD_TIMEOUT
      })

      // The default site, with both stages, and its baseline-stage file.
      let projectId
      let baselineProjectId

      test.beforeAll(async ({ browser }) => {
        ;({ id: projectId } = await buildPostInterventionOnlyProject(
          browser,
          DEFAULT_SITE
        ))
        ;({ id: baselineProjectId } = await buildBaselineOnlyProject(
          browser,
          DEFAULT_SITE_BASELINE
        ))
      })

      // A baseline habitat's page on the baseline-stage project, which can
      // still be edited.
      const openFromGrid = (page, type, ref) =>
        openBaselineDetailsFromGrid(page, baselineProjectId, type, ref)

      async function saveBaselineComment(page, details, type, ref, comment) {
        await openFromGrid(page, type, ref)
        await details.commentInput.fill(comment)
        await details.saveButton.click()
        await expect(page).toHaveURL(baselinePageUrl(baselineProjectId, type))
      }

      // Save a post-intervention feature's own comment from its edit page,
      // reached from the tab holding it.
      async function savePiComment(page, details, { type, ref, tab }, comment) {
        await openPiDetails(page, projectId, type, ref, tab)
        await details.commentInput.fill(comment)
        await details.saveButton.click()
        await expect(page).toHaveURL(piPageUrl(projectId, type))
      }

      test('refuses a comment that is too long and holds an invalid character, saving nothing on the page', async ({
        baselineHabitatDetailsPage: details,
        page
      }) => {
        const comment = `�${'c'.repeat(MAX_COMMENT_LENGTH)}`

        await openFromGrid(page, 'area', ST_REFUSED_COMMENT_AREA)
        const savedCondition = await details.conditionSelect.inputValue()
        const newCondition = await details.selectDifferentCondition()
        await details.commentInput.fill(comment)
        await details.saveButton.click()

        await expect(page).toHaveURL(/\/baseline-habitat-details/)
        await expect(page).toHaveTitle(/^Error:/)
        // Characters first, then length, and nothing else.
        await expect(details.errorSummaryLinks).toHaveText([
          COMMENT_INVALID_SUMMARY,
          COMMENT_TOO_LONG_SUMMARY
        ])
        for (const summary of [
          COMMENT_INVALID_SUMMARY,
          COMMENT_TOO_LONG_SUMMARY
        ]) {
          await expect(details.errorSummaryLink(summary)).toHaveAttribute(
            'href',
            '#comment'
          )
        }
        await expect(details.inlineError(COMMENT_INVALID_INLINE)).toBeVisible()
        await expect(details.inlineError(COMMENT_TOO_LONG_INLINE)).toBeVisible()
        await expect(details.commentInput).toHaveValue(comment)
        await expect(details.conditionSelect).toHaveValue(newCondition)

        await details.cancelLink.click()
        await openFromGrid(page, 'area', ST_REFUSED_COMMENT_AREA)
        await expect(details.commentInput).toHaveValue('')
        await expect(details.conditionSelect).toHaveValue(savedCondition)
      })

      // A browser submits a textarea's line breaks as CRLF, so a
      // 999-character comment over several lines arrives longer than 999;
      // it must be counted as the user sees it, and saved again unchanged.
      test('saves a 999-character comment over several lines trimmed, and saves it again unchanged', async ({
        baselineHabitatDetailsPage: details,
        page
      }) => {
        const comment = Array.from({ length: 10 }, (_, line) =>
          `Line ${line}: `.padEnd(99, 'x')
        ).join('\n')
        expect(Array.from(comment)).toHaveLength(MAX_COMMENT_LENGTH)

        await saveBaselineComment(
          page,
          details,
          'watercourse',
          ST_LONG_COMMENT_WATERCOURSE,
          `  ${comment}  `
        )
        await openFromGrid(page, 'watercourse', ST_LONG_COMMENT_WATERCOURSE)
        await expect(details.commentInput).toHaveValue(comment)
        await details.saveButton.click()
        await expect(page).toHaveURL(
          baselinePageUrl(baselineProjectId, 'watercourse')
        )

        await openFromGrid(page, 'watercourse', ST_LONG_COMMENT_WATERCOURSE)
        await expect(details.commentInput).toHaveValue(comment)
      })

      // The area habitat layer's witness, and the Retained page's layout: the
      // imported comment is the last row of the section, above the "View
      // baseline details" link.
      test("shows a Retained area habitat's imported baseline comment read-only, and No data without one, never its own", async ({
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        // Each of H003's two pieces shows its parent's comment. The first's
        // page is the one whose layout is checked below.
        for (const piece of [1, 0]) {
          const { unitPage, label } = await openPiTabFor(
            page,
            projectId,
            'area',
            ST_RETAINED_AREA
          )
          expect(label).toBe(RETAINED)
          const pieces = unitPage.refLink(RETAINED, ST_RETAINED_AREA)
          await expect(pieces).toHaveCount(ST_RETAINED_AREA_PIECES)
          await pieces.nth(piece).click()
          await expect(page).toHaveURL(/\/post-intervention-habitat-details/)
          await expect(
            details.supportingInformationValue,
            `piece ${piece}`
          ).toHaveText(ST_RETAINED_AREA_BASELINE_COMMENT)
        }
        await expect(details.commentInput).toHaveCount(0)
        await expect(details.stackedFieldLabels).toHaveText(
          RETAINED_SECTION_LABELS
        )
        await details.assertRetainedRefForm({ ref: ST_RETAINED_AREA })
        await expect(details.habitatUnitsValue).toHaveText(UNITS_TWO_DP_PATTERN)
        const valueBox = await details.supportingInformationValue.boundingBox()
        const linkBox = await details.viewBaselineLink.boundingBox()
        expect(valueBox.y).toBeLessThan(linkBox.y)

        await openRetainedPiDetails(
          page,
          projectId,
          'area',
          ST_RETAINED_AREA_NO_COMMENT
        )
        await expect(details.supportingInformationValue).toHaveText(
          NO_SUPPORTING_INFORMATION
        )
      })

      // The Retained HG010's page shows its parent's imported comment, never
      // the Retained hedgerow's own copy in the file, and so does the parent's
      // own page, which the upload locked.
      test("shows a Retained hedgerow's imported baseline comment, never its own, as its locked parent does", async ({
        baselineHabitatDetailsPage,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        await openRetainedPiDetails(
          page,
          projectId,
          'hedgerow',
          ST_RETAINED_HEDGEROW
        )
        await expect(details.supportingInformationValue).toHaveText(
          ST_RETAINED_HEDGEROW_BASELINE_COMMENT
        )
        await expect(details.commentInput).toHaveCount(0)

        await details.viewBaselineLink.click()
        await expect(page).toHaveURL(/\/baseline-habitat-details/)
        await expect(baselineHabitatDetailsPage.lockedComment).toHaveText(
          ST_RETAINED_HEDGEROW_BASELINE_COMMENT
        )
        await expect(baselineHabitatDetailsPage.commentInput).toHaveCount(0)
      })

      // The tree layer's witness: a baseline tree's comment saved trimmed on
      // the baseline-stage project, and on the default site the Retained
      // T010 showing its parent's comment, and T008, whose parent has none,
      // No data: neither shows its own.
      test("saves an individual tree's comment trimmed, and a Retained tree shows its parent's comment, never its own", async ({
        baselineHabitatDetailsPage,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const comment = 'Veteran features noted on the north side.'
        await saveBaselineComment(
          page,
          baselineHabitatDetailsPage,
          'area',
          ST_RETAINED_TREE,
          `  ${comment}  `
        )
        await openFromGrid(page, 'area', ST_RETAINED_TREE)
        await expect(baselineHabitatDetailsPage.commentInput).toHaveValue(
          comment
        )

        await openRetainedPiDetails(
          page,
          projectId,
          'area',
          ST_RETAINED_TREE_WITH_COMMENT
        )
        await expect(details.supportingInformationValue).toHaveText(
          ST_RETAINED_TREE_BASELINE_COMMENT
        )
        await expect(details.commentInput).toHaveCount(0)

        await openRetainedPiDetails(page, projectId, 'area', ST_RETAINED_TREE)
        await expect(details.supportingInformationValue).toHaveText(
          NO_SUPPORTING_INFORMATION
        )
      })

      // The watercourse layer's witness: the small site's Retained R001 shows
      // its parent's comment. On the default site R007's parent has none, so
      // its page shows No data, never its own copy in the file, as R001's does.
      test("shows a Retained watercourse's parent's comment, and No data where the parent has none, never its own", async ({
        browser,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const { id: smallSiteId } = await buildPostInterventionOnlyProject(
          browser,
          SMALL_SITE
        )
        await openRetainedPiDetails(
          page,
          smallSiteId,
          'watercourse',
          ST_SMALL_SITE_RETAINED_WATERCOURSE
        )
        await expect(details.supportingInformationValue).toHaveText(
          ST_SMALL_SITE_WATERCOURSE_COMMENT
        )

        for (const ref of [
          ST_RETAINED_WATERCOURSE,
          ST_RETAINED_WATERCOURSE_NO_COMMENT
        ]) {
          await openRetainedPiDetails(page, projectId, 'watercourse', ref)
          await expect(details.supportingInformationValue, ref).toHaveText(
            NO_SUPPORTING_INFORMATION
          )
        }
      })

      test("shows a Created or Enhanced feature's own comment in an editable box, and an empty box without one", async ({
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        await openPiDetails(
          page,
          projectId,
          'watercourse',
          ST_CREATED_WATERCOURSE,
          CREATED
        )
        await expect(details.commentInput).toHaveValue(
          ST_CREATED_WATERCOURSE_COMMENT
        )
        await expect(details.commentHint).toHaveText(CREATED_COMMENT_HINT)
        await expect(page.getByText(CHARACTER_COUNT_PATTERN)).toHaveCount(0)
        // Below the units, above Save and Cancel.
        const unitsBox = await details.habitatUnitsValue.boundingBox()
        const commentBox = await details.commentInput.boundingBox()
        const saveBox = await details.saveButton.boundingBox()
        expect(commentBox.y).toBeGreaterThan(unitsBox.y)
        expect(saveBox.y).toBeGreaterThan(commentBox.y)
        await expect(details.cancelLink).toBeVisible()
        await expect(details.uploadFileButton).toBeVisible()

        // No comment: an empty box, and the units the list shows.
        const row = await piRowUnits(
          page,
          projectId,
          'hedgerow',
          ST_CREATED_HEDGEROW
        )
        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          ST_CREATED_HEDGEROW,
          CREATED
        )
        await expect(details.commentInput).toHaveValue('')
        await expect(details.commentHint).toHaveText(CREATED_COMMENT_HINT)
        await expect(details.habitatUnitsValue).toHaveText(row.Units)

        await openPiDetails(page, projectId, 'area', ST_CREATED_AREA, CREATED)
        await expect(details.commentInput).toHaveValue('')

        await openPiDetails(
          page,
          projectId,
          'watercourse',
          ST_ENHANCED_WATERCOURSE,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue(
          ST_ENHANCED_WATERCOURSE_COMMENT
        )
        await expect(details.commentHint).toHaveText(CREATED_COMMENT_HINT)

        const enhancedRow = await piRowUnits(
          page,
          projectId,
          'hedgerow',
          ST_ENHANCED_HEDGEROW
        )
        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          ST_ENHANCED_HEDGEROW,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue('')
        await expect(details.habitatUnitsValue).toHaveText(enhancedRow.Units)
      })

      // The Enhanced area's comment is saved through the areas route, and its
      // baseline habitat, which has none and is locked, gains none. Ends with
      // the comment cleared.
      test("saves an Enhanced area's own comment trimmed, apart from its baseline habitat's comment", async ({
        baselineHabitatDetailsPage,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const enhanced = { type: 'area', ref: ST_ENHANCED_AREA, tab: ENHANCED }
        const comment = [
          'Enhancement agreed with the ecologist.',
          '  Indented line kept as typed.',
          '',
          'Monitoring report due in year 5.'
        ].join('\n')

        const rowBefore = await piRowUnits(
          page,
          projectId,
          'area',
          ST_ENHANCED_AREA
        )
        await openPiDetails(page, projectId, 'area', ST_ENHANCED_AREA, ENHANCED)
        await expect(details.commentInput).toHaveValue('')
        await savePiComment(page, details, enhanced, `  \n ${comment}\n\n  `)
        expect(
          await piRowUnits(page, projectId, 'area', ST_ENHANCED_AREA)
        ).toEqual(rowBefore)

        await openPiDetails(page, projectId, 'area', ST_ENHANCED_AREA, ENHANCED)
        await expect(details.commentInput).toHaveValue(comment)
        await details.viewBaselineLink.click()
        await expect(baselineHabitatDetailsPage.lockedComment).toHaveText(
          NO_SUPPORTING_INFORMATION
        )

        // Whitespace alone saves as no comment.
        await savePiComment(page, details, enhanced, '  \n \n  ')
        await openPiDetails(page, projectId, 'area', ST_ENHANCED_AREA, ENHANCED)
        await expect(details.commentInput).toHaveValue('')
      })

      // Ends with HG005's comment cleared, so the read in the box test holds
      // whichever runs first.
      test("saves an Enhanced hedgerow's own comment, leaving units and status alone, and clears it when blank", async ({
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const enhanced = {
          type: 'hedgerow',
          ref: ST_ENHANCED_HEDGEROW,
          tab: ENHANCED
        }
        const comment = 'Hedgerow laid in winter 2027; gaps planted with hazel.'
        const rowBefore = await piRowUnits(
          page,
          projectId,
          'hedgerow',
          ST_ENHANCED_HEDGEROW
        )

        await savePiComment(page, details, enhanced, comment)
        expect(
          await piRowUnits(page, projectId, 'hedgerow', ST_ENHANCED_HEDGEROW)
        ).toEqual(rowBefore)

        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          ST_ENHANCED_HEDGEROW,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue(comment)
        await savePiComment(page, details, enhanced, '   ')

        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          ST_ENHANCED_HEDGEROW,
          ENHANCED
        )
        await expect(details.commentInput).toHaveValue('')
      })

      // A Created hedgerow's comment typed in a real browser, CRLF and all,
      // saved as typed and shown again. Ends with HG009's comment cleared, so
      // the read in the box test holds whichever runs first.
      test("saves a Created hedgerow's comment trimmed with its line breaks, leaving units and status alone, and clears it when blank", async ({
        hedgerowsPostInterventionPage: hedgerowsPage,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const created = {
          type: 'hedgerow',
          ref: ST_CREATED_HEDGEROW,
          tab: CREATED
        }
        const comment = [
          ...Array.from(
            { length: 8 },
            (_, line) =>
              `Line ${line + 1}: gaps planted up with hawthorn, blackthorn and hazel.`
          ),
          '',
          'Café naïve façade – “quotes” £20 ½ °C'
        ].join('\n')
        const rowBefore = await piRowUnits(
          page,
          projectId,
          'hedgerow',
          ST_CREATED_HEDGEROW
        )
        const totalBefore = await hedgerowsPage.tileUnits(
          POST_INTERVENTION_TILE
        )

        await savePiComment(page, details, created, `  \n ${comment}\n\n  `)
        expect(
          await piRowUnits(page, projectId, 'hedgerow', ST_CREATED_HEDGEROW)
        ).toEqual(rowBefore)
        expect(await hedgerowsPage.tileUnits(POST_INTERVENTION_TILE)).toBe(
          totalBefore
        )

        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          ST_CREATED_HEDGEROW,
          CREATED
        )
        await expect(details.commentInput).toHaveValue(comment)
        // Taller than the box, so it scrolls within it.
        const scroll = await details.commentInput.evaluate((element) => {
          element.scrollTop = element.scrollHeight
          return {
            hidden: element.scrollHeight - element.clientHeight,
            scrollTop: element.scrollTop
          }
        })
        expect(scroll.hidden).toBeGreaterThan(0)
        expect(scroll.scrollTop).toBeGreaterThan(0)

        // Whitespace alone saves as no comment.
        await savePiComment(page, details, created, '  \n \n  ')
        await openPiDetails(
          page,
          projectId,
          'hedgerow',
          ST_CREATED_HEDGEROW,
          CREATED
        )
        await expect(details.commentInput).toHaveValue('')
      })

      // The Enhanced tree's own comment, the file's, is replaced through the
      // trees route; its baseline tree, locked, keeps its own. The baseline
      // tree is read from the grid, though the form links to it with "View
      // baseline details".
      test("saves an Enhanced tree's own comment trimmed, apart from its baseline tree's comment", async ({
        baselineHabitatDetailsPage,
        postInterventionHabitatDetailsPage: details,
        page
      }) => {
        const enhanced = { type: 'area', ref: ST_ENHANCED_TREE, tab: ENHANCED }
        const comment = 'Crown lifted and deadwood retained for habitat value.'
        const rowBefore = await piRowUnits(
          page,
          projectId,
          'area',
          ST_ENHANCED_TREE
        )

        await openPiDetails(page, projectId, 'area', ST_ENHANCED_TREE, ENHANCED)
        await expect(details.commentInput).toHaveValue(ST_ENHANCED_TREE_COMMENT)
        await expect(details.viewBaselineLink).toBeVisible()
        await savePiComment(page, details, enhanced, `  ${comment}  `)
        expect(
          await piRowUnits(page, projectId, 'area', ST_ENHANCED_TREE)
        ).toEqual(rowBefore)

        await openPiDetails(page, projectId, 'area', ST_ENHANCED_TREE, ENHANCED)
        await expect(details.commentInput).toHaveValue(comment)

        await openBaselineDetailsFromGrid(
          page,
          projectId,
          'area',
          ST_ENHANCED_TREE
        )
        await expect(baselineHabitatDetailsPage.lockedComment).toHaveText(
          ST_ENHANCED_TREE_BASELINE_COMMENT
        )
      })
    }
  )

  // ─── Flags panel (BMD-1114) ────────────────────────────────────────────────

  // The orange flags saved against a baseline habitat, on its details page
  // (frontend PR#587). The default site's baseline-stage file: H001 (Fairly
  // Poor) and H002 (Fairly Good) carry FLAG7; H003 (Good), the culvert R001
  // and every hedgerow carry none. A baseline habitat can only ever have one
  // flag (FLAG7 or FLAG10), so the multi-flag ordering (AC2) has no real-data
  // shape and is left to the frontend's controller-flags.test.js. The locked
  // page's panel is checked by flags.spec.js › habitat details link.
  // Choose the given dropdown values in page order (each one refills the
  // next), save, and reopen the habitat from the area grid.
  async function saveSelectionsAndReopen(
    page,
    details,
    projectId,
    ref,
    { broadHabitat, habitatType, condition }
  ) {
    if (broadHabitat) {
      await details.broadHabitatSelect.selectOption(broadHabitat)
    }
    if (habitatType) {
      await details.habitatTypeSelect.selectOption(habitatType)
    }
    await details.conditionSelect.selectOption(condition)
    await details.saveButton.click()
    await page.waitForURL(baselinePageUrl(projectId, 'area'))
    await openBaselineDetailsFromGrid(page, projectId, 'area', ref)
  }

  test.describe(
    'Baseline habitat details — flags',
    { tag: SERVICE_TEMPLATE_ONLY },
    () => {
      test.use({ storageState: STORAGE_STATE })
      test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
      test.skip(runMode === 'e2e', E2E_UPLOAD_SKIP_REASON)
      test.describe.configure({ timeout: SHARED_PAIR_BUILD_TIMEOUT })

      // The panel sits below the <h1> and above "Baseline details".
      async function expectPanelBetweenHeadingAndDetails(details) {
        const heading = await details.heading.boundingBox()
        const panel = await details.flagsPanel.boundingBox()
        const section = await details.baselineDetailsHeading.boundingBox()
        expect(panel.y).toBeGreaterThanOrEqual(heading.y + heading.height)
        expect(section.y).toBeGreaterThanOrEqual(panel.y + panel.height)
      }

      async function expectNoFlagsPanel(details, ref) {
        await expect(details.heading, ref).toHaveText(new RegExp(`${ref}$`))
        await expect(details.flagsPanel, ref).toHaveCount(0)
        await expect(details.baselineDetailsHeading, ref).toBeVisible()
      }

      test(
        "shows a habitat's saved flag as plain text in a Flags panel between the heading and Baseline details",
        { tag: '@smoke' },
        async ({ browser, baselineHabitatDetailsPage, page }) => {
          const { id: projectId } = await getRunAllUnitTypesProject(browser)
          await openBaselineDetailsFromGrid(
            page,
            projectId,
            'area',
            FAIRLY_POOR_AREA
          )

          await expect(baselineHabitatDetailsPage.flagsHeading).toBeVisible()
          await expect(baselineHabitatDetailsPage.flagItems).toHaveText([
            FLAG7_TEXT
          ])
          await expect(
            baselineHabitatDetailsPage.flagsPanelControls
          ).toHaveCount(0)
          await expectPanelBetweenHeadingAndDetails(baselineHabitatDetailsPage)
        }
      )

      // AC5: the panel reads the saved habitat, so a value changed and not
      // saved leaves it alone.
      test(
        'keeps the Flags panel as it was while a value is changed and not saved',
        { tag: '@regression' },
        async ({ browser, baselineHabitatDetailsPage, page }) => {
          const { id: projectId } = await getRunAllUnitTypesProject(browser)
          await openBaselineDetailsFromGrid(page, projectId, 'area', 'H002')
          await expect(baselineHabitatDetailsPage.flagItems).toHaveText([
            FLAG7_TEXT
          ])

          await baselineHabitatDetailsPage.conditionSelect.selectOption('Good')

          await expect(baselineHabitatDetailsPage.conditionSelect).toHaveValue(
            'Good'
          )
          await expect(baselineHabitatDetailsPage.flagItems).toHaveText([
            FLAG7_TEXT
          ])
        }
      )

      // AC3: no saved flags, no panel — no heading and no empty list. A
      // baseline hedgerow is never flagged.
      test(
        'shows no Flags panel on an area habitat, watercourse or hedgerow with no flags',
        { tag: '@regression' },
        async ({ browser, baselineHabitatDetailsPage, page }) => {
          const { id: projectId } = await getRunAllUnitTypesProject(browser)
          for (const [type, ref] of [
            ['area', UNFLAGGED_AREA],
            ['watercourse', 'R001'],
            ['hedgerow', 'HG001']
          ]) {
            await openBaselineDetailsFromGrid(page, projectId, type, ref)
            await expectNoFlagsPanel(baselineHabitatDetailsPage, ref)
          }
        }
      )

      // The real-data witness that a baseline save re-derives the habitat's
      // flags, and that the details panel (BMD-1114 AC4) and the Flags page
      // (BMD-1209 AC7) both show the new set. The rule, other habitats and
      // refused saves are covered by the backend's
      // integration-tests/baseline-edit-orange-flags.test.js (BMD-1209,
      // PR #766) against seeded projects; the frontend's controller-flags and
      // orange-flags tests mock the backend. Deleting this leaves no test that
      // a real save reaches either page, and none that shows FLAG10 on the
      // Flags page.
      test(
        'shows the flags worked out again after a save, on the details page and the Flags page: removed and added by condition, and by habitat type',
        { tag: '@regression' },
        async ({ browser, baselineHabitatDetailsPage, flagsPage, page }) => {
          const { id: projectId } = await buildBaselineOnlyProject(
            browser,
            DEFAULT_SITE_BASELINE
          )
          const details = baselineHabitatDetailsPage

          // Removed: Fairly Poor -> Poor drops FLAG7.
          await openBaselineDetailsFromGrid(
            page,
            projectId,
            'area',
            FAIRLY_POOR_AREA
          )
          await expect(details.flagItems).toHaveText([FLAG7_TEXT])
          await saveSelectionsAndReopen(
            page,
            details,
            projectId,
            FAIRLY_POOR_AREA,
            { condition: 'Poor' }
          )
          await expect(details.conditionSelect).toHaveValue('Poor')
          await expectNoFlagsPanel(details, FAIRLY_POOR_AREA)

          // Added: Good -> Fairly Good raises FLAG7, in the same panel an
          // imported flag gets.
          await openBaselineDetailsFromGrid(
            page,
            projectId,
            'area',
            UNFLAGGED_AREA
          )
          await expect(details.flagsPanel).toHaveCount(0)
          await saveSelectionsAndReopen(
            page,
            details,
            projectId,
            UNFLAGGED_AREA,
            { condition: 'Fairly Good' }
          )
          await expect(details.conditionSelect).toHaveValue('Fairly Good')
          await expect(details.flagsHeading).toBeVisible()
          await expect(details.flagItems).toHaveText([FLAG7_TEXT])
          await expectPanelBetweenHeadingAndDetails(details)

          // BMD-1209 AC7: the Flags page drops H001 and lists H003 with only
          // its new flag.
          await flagsPage.open(projectId)
          expect(
            await flagsPage.row('Baseline', FAIRLY_POOR_AREA)
          ).toBeUndefined()
          expect(
            (await flagsPage.row('Baseline', UNFLAGGED_AREA))?.Flag
          ).toEqual([FLAG7_TEXT])

          // FLAG10 follows the habitat type, not the condition: saving the
          // edit form's Watercourse footprint raises it (so the type is
          // stored in the shape the rule matches), and saving the habitat
          // back to its imported type drops it again.
          await openBaselineDetailsFromGrid(
            page,
            projectId,
            'area',
            RETYPED_AREA
          )
          await expect(details.flagsPanel).toHaveCount(0)
          await saveSelectionsAndReopen(
            page,
            details,
            projectId,
            RETYPED_AREA,
            WATERCOURSE_FOOTPRINT_SELECTIONS
          )
          await expect(details.habitatTypeSelect).toHaveValue(
            WATERCOURSE_FOOTPRINT_SELECTIONS.habitatType
          )
          await expect(details.flagItems).toHaveText([FLAG10_TEXT])
          await flagsPage.open(projectId)
          expect((await flagsPage.row('Baseline', RETYPED_AREA))?.Flag).toEqual(
            [FLAG10_TEXT]
          )
          await openBaselineDetailsFromGrid(
            page,
            projectId,
            'area',
            RETYPED_AREA
          )

          await saveSelectionsAndReopen(
            page,
            details,
            projectId,
            RETYPED_AREA,
            RETYPED_AREA_IMPORTED_SELECTIONS
          )
          await expect(details.habitatTypeSelect).toHaveValue(
            RETYPED_AREA_IMPORTED_SELECTIONS.habitatType
          )
          await expectNoFlagsPanel(details, RETYPED_AREA)
        }
      )
    }
  )
})
