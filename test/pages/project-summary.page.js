import { clickAndWaitForDownload } from '@utils/download.js'
import { readTileUnits, readTileValue } from '@utils/tile-value.js'
import {
  areaTradingRulesLink,
  hedgerowsTradingRulesLink,
  netPercentageTag,
  tile,
  tradingRulesTag,
  watercoursesTradingRulesLink
} from '@utils/unit-type-tiles.js'
import {
  AREA_HABITATS,
  HEDGEROWS,
  TILE_TRADING_RULES,
  UPLOAD_POST_INTERVENTION,
  VIEW_ON_SITE_AREA_POST_INTERVENTION,
  VIEW_ON_SITE_HEDGEROWS_BASELINE,
  VIEW_ON_SITE_HEDGEROWS_POST_INTERVENTION,
  VIEW_ON_SITE_WATERCOURSES_POST_INTERVENTION,
  VIEW_ON_SITE_WATERCOURSES_BASELINE,
  VIEW_TRADING_RULES,
  WATERCOURSES
} from '@utils/unit-type-labels.js'

import { BasePage } from './base.page.js'

const VIEW_ON_SITE_BASELINE_TEXT = 'View on-site baseline'
// Long enough for the backend to fill the metric workbook (about a second and
// a half a build), and shorter than the test timeout, so a missing download
// fails with the message in downloadMetric.
const METRIC_DOWNLOAD_TIMEOUT_MS = 45_000
// BMD-857: the area-habitats baseline tile is the only one that links, and the
// only one whose wording says "area". Its href is the area baseline page.
const VIEW_ON_SITE_AREA_BASELINE_TEXT = 'View on-site area baseline'

// The "Site details" section (BMD-1252), below the unit-type sections.
const SITE_DETAILS_HEADING = 'Site details'
export const SITE_DETAILS_TARGET_LABEL =
  'Biodiversity Net Gain target percentage'
export const SITE_DETAILS_RED_LINE_AREA_LABEL = 'Red line boundary area'

/**
 * The project summary (`/projects/{id}/project-summary`, BMD-870) — the landing
 * page for a project that has a baseline but no post-intervention data.
 *
 * Each of the three unit-type sections is a `<section aria-labelledby=…>`, which
 * maps to the ARIA `region` role, so every section-scoped locator here is
 * reachable by role rather than by class. The tiles inside a section have no
 * role of their own (a heading followed by a paragraph), so their values are
 * read positionally off the section's text — see `tileValue`.
 */
export class ProjectSummaryPage extends BasePage {
  constructor(page) {
    super(page)
    this.heading = page.getByRole('heading', { name: 'Summary', level: 1 })
    this.uploadFileButton = page.getByRole('button', { name: 'Upload file' })
    this.navigation = page.getByRole('navigation', { name: 'Project summary' })
    this.currentNavItem = this.navigation.getByText('Summary', { exact: true })
    // The project details section BMD-849 removed from the page (frontend
    // PR#545): kept to assert it stays gone.
    this.projectDetailsHeading = page.getByRole('heading', {
      name: 'View project details',
      level: 2
    })
    this.projectDetailsBody = page.getByText(
      'View and amend your project details, including project name and target percentage'
    )
    this.projectDetailsLink = page.getByRole('link', {
      name: 'View project details'
    })
    // The "Site details" section (BMD-1252), last on the page. Its heading is
    // plain text, where each unit type's heading is a link.
    this.siteDetailsHeading = page.getByRole('heading', {
      name: SITE_DETAILS_HEADING,
      level: 2
    })
    this.siteDetailsSection = page.getByRole('region', {
      name: SITE_DETAILS_HEADING,
      exact: true
    })
    // Every section heading in the page's main content, in rendered order.
    this.sectionHeadings = page
      .getByRole('main')
      .getByRole('heading', { level: 2 })
    // The Actions table (BMD-1141, BMD-1111), named by its caption: a row for
    // each thing left to do, then the metric download row.
    this.actionsTable = page.getByRole('table', { name: 'Actions' })
    // The link of each watercourse enhancement unit loss row (BMD-1229), in
    // rendered order. Every such row reads "1 invalid enhancement", so only
    // its link, "View habitat {ref}", tells one from another.
    this.unitLossActionLinks = this.actionsTable.getByTestId(
      'action-error-enhancement-unit-loss'
    )
  }

  async open(id) {
    return super.open(`/projects/${id}/project-summary`)
  }

  caption(projectName) {
    return this.page.getByText(projectName)
  }

  /** One of "Area habitats", "Hedgerows", "Watercourses". */
  unitSection(label) {
    return this.page.getByRole('region', { name: label })
  }

  sectionHeading(label) {
    return this.page.getByRole('heading', { name: label, level: 2 })
  }

  tileHeading(sectionLabel, headingText) {
    return this.unitSection(sectionLabel).getByRole('heading', {
      name: headingText,
      exact: true
    })
  }

  /**
   * The status tag in a section's percentage tile — "Met" (green) or "Not met"
   * (red). Matches either: BMD-870 could only ever render "Not met", so an
   * earlier version of this locator hardcoded that string and silently failed
   * to find the "Met" tag BMD-852 introduced. Sections whose percentage is
   * "N/A" render no tag at all, so `toHaveCount(0)` still reads naturally.
   *
   * Scoped to the percentage TILE rather than the section since BMD-1008
   * (frontend PR#317): the Trading Rules tile beside it now carries a second
   * tag matching the same text, so the old section-wide text locator resolved
   * to two elements and failed strict mode. See `@utils/unit-type-tiles.js`.
   */
  statusTag(label) {
    return netPercentageTag(this.unitSection(label))
  }

  /**
   * A unit type's trading-rules status tag — area habitats (BMD-1008),
   * watercourses (BMD-1002) and hedgerows (BMD-1003). A different verdict from
   * `statusTag` above, and the one that can disagree with it.
   */
  tradingRulesTag(label) {
    return tradingRulesTag(this.unitSection(label))
  }

  /**
   * The area Trading Rules tile's link to the area trading summary (BMD-1025).
   * Area habitats only, and only once a post-intervention document exists.
   */
  areaTradingRulesLink() {
    return areaTradingRulesLink(this.unitSection(AREA_HABITATS))
  }

  /**
   * The hedgerows Trading Rules tile's link to the hedgerows trading summary
   * (BMD-1027). Only once a post-intervention document exists.
   */
  hedgerowsTradingRulesLink() {
    return hedgerowsTradingRulesLink(this.unitSection(HEDGEROWS))
  }

  /**
   * The watercourses Trading Rules tile's link to the watercourses trading
   * summary (BMD-1031). Only once a post-intervention document exists.
   */
  watercoursesTradingRulesLink() {
    return watercoursesTradingRulesLink(this.unitSection(WATERCOURSES))
  }

  /**
   * The inert "View trading rules" text inside a section's Trading Rules tile —
   * what the tile holds in place of its link before a post-intervention
   * document exists.
   *
   * Scoped to the tile rather than read off the line under its heading: until
   * BMD-1008 that line WAS this text, and the status tag now sits between the
   * two, so `tileValue` returns the status instead.
   */
  viewTradingRulesText(label) {
    return tile(this.unitSection(label), TILE_TRADING_RULES).getByText(
      VIEW_TRADING_RULES,
      { exact: true }
    )
  }

  uploadPostInterventionLink(label) {
    return this.unitSection(label).getByRole('link', {
      name: UPLOAD_POST_INTERVENTION
    })
  }

  /**
   * The inert "View on-site baseline" text in a section's baseline tile. It
   * sits *below* the units value, so `tileValue` (which reads the line directly
   * under a tile heading) cannot reach it.
   */
  viewOnSiteBaselineText(label) {
    return this.unitSection(label).getByText(VIEW_ON_SITE_BASELINE_TEXT, {
      exact: true
    })
  }

  /**
   * The area-habitats baseline tile's link to the area baseline page (BMD-857).
   */
  viewOnSiteAreaBaselineLink(label) {
    return this.unitSection(label).getByRole('link', {
      name: VIEW_ON_SITE_AREA_BASELINE_TEXT
    })
  }

  /** The hedgerows equivalent, added by BMD-859/861. */
  viewOnSiteHedgerowsBaselineLink(label) {
    return this.unitSection(label).getByRole('link', {
      name: VIEW_ON_SITE_HEDGEROWS_BASELINE
    })
  }

  /**
   * The watercourses equivalent, added by BMD-859/861. Each unit type's
   * baseline link names its own type, so there is no shared locator: the
   * wording is what tells them apart.
   */
  viewOnSiteWatercoursesBaselineLink(label) {
    return this.unitSection(label).getByRole('link', {
      name: VIEW_ON_SITE_WATERCOURSES_BASELINE
    })
  }

  /**
   * The area habitats post-intervention tile's link (BMD-858, frontend PR#350).
   *
   * These three stay deliberately separate rather than one shared
   * `viewOnSitePostInterventionLink(label)`: each unit type names itself in its
   * link text, so passing the wrong label would find nothing, and quietly.
   */
  viewOnSiteAreaPostInterventionLink(label) {
    return this.unitSection(label).getByRole('link', {
      name: VIEW_ON_SITE_AREA_POST_INTERVENTION
    })
  }

  /** The hedgerows post-intervention tile's link (BMD-860). */
  viewOnSiteHedgerowsPostInterventionLink(label) {
    return this.unitSection(label).getByRole('link', {
      name: VIEW_ON_SITE_HEDGEROWS_POST_INTERVENTION
    })
  }

  /** The watercourses post-intervention tile's link (BMD-862, frontend PR#285). */
  viewOnSiteWatercoursesPostInterventionLink(label) {
    return this.unitSection(label).getByRole('link', {
      name: VIEW_ON_SITE_WATERCOURSES_POST_INTERVENTION
    })
  }

  /** Every site details tile label, in rendered order. */
  siteDetailsTileLabels() {
    return this.siteDetailsSection.getByRole('heading', { level: 3 })
  }

  /** One site details tile's value — "10%", or "1.23ha". */
  siteDetailsTileValue(label) {
    return readTileValue(this.siteDetailsSection, label, SITE_DETAILS_HEADING)
  }

  /** A unit-type section heading rendered as a link to its drill-down page. */
  sectionHeadingLink(label) {
    return this.sectionHeading(label).getByRole('link', { name: label })
  }

  /**
   * Every action's description, in rendered order: the first cell of each
   * body row of the Actions table. Read row by row, so a row may hold any
   * number of cells after its description. The header row holds column
   * headers, not cells, so the filter leaves it out.
   */
  async actionDescriptions() {
    const rows = await this.actionsTable
      .getByRole('row')
      .filter({ has: this.page.getByRole('cell') })
      .all()
    // Promise.all keeps the rows' order.
    const descriptions = await Promise.all(
      rows.map((row) => row.getByRole('cell').first().innerText())
    )
    return descriptions.map((description) => description.trim())
  }

  /**
   * The download row's link for one format (BMD-1141): "Macro enabled
   * (.xlsm)" or "Macro disabled (.xlsx)", each with a visually hidden
   * " metric calculation spreadsheet".
   *
   * @param {'xlsm'|'xlsx'} format
   */
  metricLink(format) {
    return this.actionsTable.getByTestId(`metric-${format}-link`)
  }

  /**
   * Click a metric download link and resolve with the Playwright `Download`.
   * The response is an attachment, so the page does not navigate. The link
   * has no `download` attribute, so an error shows as a page and no download
   * comes; that fails here, naming the page the browser showed instead.
   *
   * @param {'xlsm'|'xlsx'} format
   */
  async downloadMetric(format) {
    return clickAndWaitForDownload(this.page, this.metricLink(format), {
      label: `metric ${format}`,
      timeoutMs: METRIC_DOWNLOAD_TIMEOUT_MS
    })
  }

  /** An action's link, by its text — "View baseline hedgerows list". */
  actionLink(name) {
    return this.actionsTable.getByRole('link', { name, exact: true })
  }

  navItem(text) {
    return this.navigation.getByText(text, { exact: true })
  }

  navLink(text) {
    return this.navigation.getByRole('link', { name: text })
  }

  /**
   * The left navigation's items in rendered order — links and the current
   * item alike. A collapsed section has no children, so each reads as one
   * label.
   */
  async navItemTexts() {
    const texts = await this.navigation.getByRole('listitem').allInnerTexts()
    return texts.map((text) => text.trim())
  }

  tileValue(sectionLabel, tileHeading) {
    return readTileValue(
      this.unitSection(sectionLabel),
      tileHeading,
      sectionLabel
    )
  }

  tileUnits(sectionLabel, tileHeading) {
    return readTileUnits(
      this.unitSection(sectionLabel),
      tileHeading,
      sectionLabel
    )
  }
}
