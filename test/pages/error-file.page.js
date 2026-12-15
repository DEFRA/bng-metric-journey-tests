import { expect } from '@playwright/test'
import { BasePage } from './base.page.js'

// The drop-out page (/error-file) as BMD-1110 redesigned it: a Back link, one
// H1, a line saying to fix the problems and upload a new file, then each
// problem under its subheading (H2), sections divided by a visible break. The
// words are the upload section of the frontend's
// src/server/common/error-text/error-text.yaml, copied here as the page shows
// them. These assertions need that page, from frontend PR #581: merge this
// with it, and run them against a frontend that has it deployed. This PR's
// Depends-On line runs its CI against that frontend branch.

export const FILE_PROBLEM_HEADING = 'There is a problem with your file'
export const SERVICE_PROBLEM_HEADING = 'There is a problem with the service'
export const INTRO_ONE =
  'You will need to fix the error below and upload a new file to proceed.'
export const INTRO_SEVERAL =
  'You will need to fix the errors below and upload a new file to proceed.'
export const NO_ERRORS_BODY = "We couldn't accept your file. Please try again."
export const METRIC_TOOL_URL =
  'https://www.gov.uk/government/publications/statutory-biodiversity-metric-tools-and-guides'

// How the page words a link to the metric tool: it always opens in a new tab.
const METRIC_TOOL_LINK_TEXT = 'metric tool (spreadsheet - opens in new tab)'
const useMetricTool = (before) =>
  `${before} Use the ${METRIC_TOOL_LINK_TEXT} to calculate biodiversity value.`

const shapeColumn = (ref) =>
  `The layer ${ref} has a shape column that is missing, misnamed, duplicated or of the wrong type.`
const TEMPLATE_COLUMN =
  'A column is missing or set up differently from the template.'
const REDLINE_MISSING = 'The red line boundary is missing.'

// The subheadings more than two problems share.
const SERVICE_ELIGIBILITY = 'Service eligibility'
const GEOPACKAGE_LAYERS = 'Geopackage layers'
const RED_LINE_BOUNDARY = 'Red line boundary'
const HABITAT_PARCELS = 'Habitat parcels'

const escapeRegExp = (text) =>
  text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

/**
 * Each upload error the journey tests meet: its subheading and its words, for
 * one habitat (`body`, a function of the habitat or layer the page names) or
 * for several (`bodySeveral`, followed on the page by a list of them).
 */
export const UPLOAD_ERRORS = Object.freeze({
  // Eligibility: the page shows these alone, with no line about uploading.
  HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE: {
    subheading: SERVICE_ELIGIBILITY,
    body: useMetricTool(
      'Very high and high distinctiveness habitats are not yet included in this service.'
    )
  },
  IRREPLACEABLE_HABITAT: {
    subheading: SERVICE_ELIGIBILITY,
    body: useMetricTool(
      'Irreplaceable habitats are not yet included in this service.'
    )
  },
  BASELINE_NOT_ENHANCEABLE: {
    subheading: SERVICE_ELIGIBILITY,
    body: useMetricTool(
      'Your project contains habitats that have been enhanced to a level which is not yet included in this service.'
    )
  },
  REDLINE_OUTSIDE_ENGLAND: {
    subheading: SERVICE_ELIGIBILITY,
    body: useMetricTool('The red line boundary is outside of England.')
  },

  // The file's layers and columns.
  GPKG_MISSING_LAYER: {
    subheading: GEOPACKAGE_LAYERS,
    body: 'A required feature layer is missing from your Geopackage file.'
  },
  GPKG_BASELINE_GEOMETRY_TYPE_NAME: {
    subheading: GEOPACKAGE_LAYERS,
    body: shapeColumn
  },
  GPKG_BASELINE_MULTIPLE_GEOMETRY_COLUMNS: {
    subheading: GEOPACKAGE_LAYERS,
    body: shapeColumn
  },
  GPKG_BASELINE_MISSING_COLUMN: {
    subheading: 'Template',
    body: TEMPLATE_COLUMN
  },
  GPKG_BASELINE_COLUMN_SQLITE_TYPE: {
    subheading: 'Template',
    body: TEMPLATE_COLUMN
  },
  LEGACY_TEMPLATE_NOT_ACCEPTED: {
    subheading: 'Template',
    body: "Your file is using the legacy Natural England template. The service only takes files made with the BNG service template. Use the BNG service template's QGIS plugin to convert your file, then upload the converted file."
  },
  TEXT_TOO_LONG: {
    subheading: 'Template',
    body: 'One or more values are longer than their column allows. Shorten them and upload the file again.'
  },

  // The red line boundary.
  NO_REDLINE: { subheading: RED_LINE_BOUNDARY, body: REDLINE_MISSING },
  GPKG_RLB_NO_POLYGON: {
    subheading: RED_LINE_BOUNDARY,
    body: REDLINE_MISSING
  },
  GPKG_RLB_TOO_MANY_POLYGONS: {
    subheading: RED_LINE_BOUNDARY,
    body: 'This file contains more than one red line boundary.'
  },
  GPKG_RLB_NO_GEOMETRY_COLUMN: {
    subheading: RED_LINE_BOUNDARY,
    body: 'The red line boundary layer has no shapes, or shapes that cannot be read.'
  },
  REDLINE_INVALID_GEOMETRY: {
    subheading: RED_LINE_BOUNDARY,
    body: 'The red line boundary is not a valid shape. For example, its outline crosses itself.'
  },
  AREA_SUM_MISMATCH: {
    subheading: RED_LINE_BOUNDARY,
    body: 'The area of your red line boundary does not match the total area of your parcels.'
  },

  // Habitat parcels.
  POST_INTERVENTION_TABLES_EMPTY: {
    subheading: HABITAT_PARCELS,
    body: 'Your file does not contain any post-intervention habitats.'
  },
  AREA_PARCELS_INVALID_GEOMETRY: {
    subheading: HABITAT_PARCELS,
    body: (ref) =>
      `${ref} is not a valid shape. For example, its outline crosses itself.`
  },
  // One pair is named in the sentence: "Parcels H002 and H003 are
  // overlapping." Several pairs are worded for several, each pair a bullet.
  PARCEL_OVERLAPS: {
    subheading: HABITAT_PARCELS,
    body: (ref) => `Parcels ${ref} are overlapping.`,
    bodySeveral: 'These parcels are overlapping.'
  },
  AREA_PARCELS_TOO_SMALL: {
    subheading: HABITAT_PARCELS,
    body: (ref) => `${ref} is smaller than 1 square metre.`
  },
  SLIVERS_OUTSIDE_REDLINE: {
    subheading: HABITAT_PARCELS,
    body: 'Part of your habitat parcels is a thin strip of land (a sliver) outside the red line boundary.'
  },
  AREA_PARCELS_OUTSIDE_REDLINE: {
    subheading: HABITAT_PARCELS,
    body: (ref) => `${ref} is outside the red line boundary.`
  },
  BASELINE_TYPE_MISSING: {
    subheading: HABITAT_PARCELS,
    body: 'This retained or enhanced habitat does not have a baseline habitat type.',
    bodySeveral:
      'These retained or enhanced habitats do not have a baseline habitat type.'
  },
  BASELINE_HABITATS_INCOMPLETE: {
    subheading: HABITAT_PARCELS,
    body: (ref) =>
      `Baseline habitat ${ref} cannot be processed by the service due to a missing or incompatible value.`,
    bodySeveral:
      'These baseline habitats cannot be processed by the service due to missing or incompatible values.'
  },
  HABITAT_REF_MISSING: {
    subheading: HABITAT_PARCELS,
    body: 'Your file contains a habitat with no habitat reference.',
    bodySeveral: 'These habitats have no habitat reference.'
  },
  HABITAT_REF_INVALID_CHARACTERS: {
    subheading: HABITAT_PARCELS,
    body: 'A habitat reference contains characters that are not allowed.',
    bodySeveral:
      'These habitat references contain characters that are not allowed.'
  },

  // Watercourses. One may lie outside the red line boundary by a distance
  // set by its type (BMD-1109), so the words say it is too far outside for
  // its type, not that it is outside.
  WATERCOURSES_OUTSIDE_REDLINE: {
    subheading: 'Watercourses',
    body: (ref) =>
      `${ref} extends further beyond the red line boundary than is allowed for this watercourse type.`,
    bodySeveral:
      'These watercourses extend further beyond the red line boundary than is allowed for their watercourse type.'
  },

  // Vertical habitats, trees and comments.
  VERTICAL_HABITAT_AREA_NOT_POSITIVE: {
    subheading: 'Vertical habitats',
    body: (ref) =>
      `${ref} does not have a valid area. Enter the area in hectares.`
  },
  TREE_NOT_ENHANCEABLE: {
    subheading: 'Trees',
    body: "One or more trees are enhanced, but their baseline tree is in Good condition, and a tree in 'good' condition cannot be enhanced. Record each as 'retained' or, if its condition will get worse, as 'lost' and 'created in a lower condition' 30 or more years in advance."
  },
  COMMENT_INVALID_CHARACTERS: {
    subheading: 'Comments',
    body: 'Your file contains a comment which uses invalid characters.'
  },

  // BNG Service template lineage.
  STAGED_BASELINE_DRIFTED: {
    subheading: 'Links to the baseline',
    body: (ref) =>
      `${ref} has been changed since its post-intervention habitats were created from it.`
  },
  STAGED_HABITAT_DEGRADE_NOT_VALID: {
    subheading: 'Links to the baseline',
    body: (ref) =>
      `${ref} is recorded as created, in the same habitat type as its baseline habitat. If its condition gets worse, enter a lower condition and 30+ as the years created in advance. If it is cleared and put back, enter its delay in starting habitat creation. If it does not change, record it as retained or enhanced.`
  },

  // While uploading.
  VALIDATION_FAILED: {
    subheading: 'Service error',
    body: 'The service is not currently working as expected. Try again later.'
  }
})

/**
 * One problem as the page shows it: its subheading and its sentence, for the
 * habitat or layer `ref` when its words name one, and the bullets under it
 * (`items`; leave it out to not check them, for every problem in its section).
 *
 * @param {string} code - an UPLOAD_ERRORS key
 * @param {{ ref?: string, several?: boolean, items?: string[] }} [options]
 */
export function problem(code, { ref, several = false, items } = {}) {
  const copy = UPLOAD_ERRORS[code]
  if (!copy) {
    throw new Error(`No drop-out wording for ${code} in error-file.page.js`)
  }
  if (several && !copy.bodySeveral) {
    throw new Error(
      `No drop-out wording for several ${code} in error-file.page.js`
    )
  }
  let text = several ? copy.bodySeveral : copy.body
  if (typeof text === 'function') {
    if (ref === undefined) {
      throw new Error(`${code}'s drop-out wording names a habitat: pass ref`)
    }
    text = text(ref)
  }
  return { subheading: copy.subheading, text, items }
}

export class ErrorFilePage extends BasePage {
  constructor(page) {
    super(page)
    this.main = page.getByRole('main')
    this.backLink = page.getByRole('link', { name: 'Back', exact: true })
    this.heading = this.main.getByRole('heading', { level: 1 })
    this.fileProblemHeading = page.getByRole('heading', {
      level: 1,
      name: FILE_PROBLEM_HEADING,
      exact: true
    })
    this.serviceProblemHeading = page.getByRole('heading', {
      level: 1,
      name: SERVICE_PROBLEM_HEADING,
      exact: true
    })
    // The line under the H1, shown unless every problem is an eligibility
    // problem or a service fault.
    this.intro = this.main
      .locator('p')
      .filter({ hasText: /^\s*You will need to fix the errors? below/ })
    this.uploadNewFileLink = this.intro.getByRole('link', {
      name: 'upload a new file',
      exact: true
    })
    this.sectionHeadings = this.main.getByRole('heading', { level: 2 })
    this.sectionBreaks = this.main.locator('hr.govuk-section-break--visible')
    this.listItems = this.main.getByRole('listitem')
    this.metricToolLink = page.getByRole('link', {
      name: METRIC_TOOL_LINK_TEXT,
      exact: true
    })
    this.noErrorsBody = this.main.getByText(NO_ERRORS_BODY, { exact: true })
    this.more = this.main.getByText(/^… and \d+ more$/)
    // The controls the page had before BMD-1110, which its design leaves out.
    this.uploadDifferentFileButton = page.getByRole('button', {
      name: 'Upload a different file'
    })
    this.backToProjectLink = page.getByRole('link', { name: 'Back to project' })
  }

  /** The section under the subheading `name`: its H2, problems and bullets. */
  section(name) {
    return this.main.locator('.app-dropout-section').filter({
      has: this.page.getByRole('heading', { level: 2, name, exact: true })
    })
  }

  /** The bullet that names exactly `text`. */
  listItem(text) {
    return this.listItems.filter({
      hasText: new RegExp(String.raw`^\s*${escapeRegExp(text)}\s*$`)
    })
  }

  /**
   * Assert the whole drop-out page: its H1, Back link, the line about
   * uploading a new file (`intro`: 'one', 'several' or null for none), and
   * each section in order, with its problems' sentences and bullets.
   *
   * @param {{
   *   backHref: string,
   *   heading?: string,
   *   intro: 'one' | 'several' | null,
   *   problems: Array<{ subheading: string, text: string, items?: string[] }>
   * }} expected - `problems` from problem(), in the order the page shows them
   */
  async expectDropout({
    backHref,
    heading = FILE_PROBLEM_HEADING,
    intro,
    problems
  }) {
    await expect(this.heading).toHaveText(heading)
    await expect(this.backLink).toHaveAttribute('href', backHref)
    await expect(this.uploadDifferentFileButton).toHaveCount(0)
    await expect(this.backToProjectLink).toHaveCount(0)

    if (intro) {
      await expect(this.intro).toHaveText(
        intro === 'several' ? INTRO_SEVERAL : INTRO_ONE
      )
      await expect(this.uploadNewFileLink).toHaveAttribute('href', backHref)
    } else {
      await expect(this.intro).toHaveCount(0)
    }

    const subheadings = [...new Set(problems.map((p) => p.subheading))]
    await expect(this.sectionHeadings).toHaveText(subheadings)
    await expect(this.sectionBreaks).toHaveCount(subheadings.length - 1)

    await Promise.all(
      subheadings.map((subheading) =>
        this.expectSection(
          subheading,
          problems.filter((p) => p.subheading === subheading)
        )
      )
    )
  }

  /**
   * Assert one section's sentences, each visible, and the habitats listed
   * under each: the list right after its sentence, before the next one.
   * @param {string} subheading - the section's H2
   * @param {Array<{ text: string, items?: string[] }>} inSection - its problems
   */
  async expectSection(subheading, inSection) {
    const withItems = inSection.filter((p) => p.items !== undefined)
    if (withItems.length > 0 && withItems.length < inSection.length) {
      throw new Error(
        `Give items for every problem under ${subheading}, or for none`
      )
    }
    const section = this.section(subheading)
    const sentences = section.locator('p')
    await expect(sentences).toHaveCount(inSection.length)
    await expect(sentences).toHaveText(inSection.map((p) => p.text))
    await Promise.all(
      inSection.map((p, index) =>
        this.expectProblem(sentences.nth(index), withItems.length > 0, p)
      )
    )
    if (withItems.length > 0) {
      // No list but the ones under the sentences.
      await expect(section.getByRole('listitem')).toHaveCount(
        inSection.flatMap((p) => p.items).length
      )
    }
  }

  /**
   * Assert one problem's sentence is visible and, when `checkItems`, that the
   * list right after it names its habitats, or that no list follows it.
   */
  async expectProblem(sentence, checkItems, { items }) {
    await expect(sentence).toBeVisible()
    if (!checkItems) {
      return
    }
    const list = sentence.locator('xpath=following-sibling::*[1][self::ul]')
    if (items.length === 0) {
      await expect(list).toHaveCount(0)
    } else {
      await expect(list.getByRole('listitem')).toHaveText(items)
    }
  }

  /**
   * Assert the metric tool link: to the Statutory Biodiversity Metric tools
   * page, always in a new tab.
   */
  async expectMetricToolLink() {
    await expect(this.metricToolLink).toHaveAttribute('href', METRIC_TOOL_URL)
    await expect(this.metricToolLink).toHaveAttribute('target', '_blank')
    await expect(this.metricToolLink).toHaveText(METRIC_TOOL_LINK_TEXT)
  }

  async open() {
    await super.open('/error-file')
  }
}
