import { BasePage } from './base.page.js'

// A BNG Service template tree's Tree size dropdown (BMD-1117 baseline,
// BMD-1129 Created post-intervention): a blank choice, then the Metric's size
// classes, each with its area per tree in hectares.
export const TREE_SIZE_OPTION_TEXTS = [
  'Choose tree size',
  'Small (0.0041)',
  'Medium (0.0163)',
  'Large (0.0366)',
  'Very large (0.0765)'
]

// A size class as the details pages show it, read-only or as the dropdown's
// option: with its area per tree in hectares (BMD-1117 PO review), e.g.
// 'Small' -> 'Small (0.0041)'.
export const treeSizeText = (size) =>
  TREE_SIZE_OPTION_TEXTS.find((text) => text.startsWith(`${size} (`))

export class BaselineHabitatDetailsPage extends BasePage {
  constructor(page) {
    super(page)
    // Heading is dynamic: "Habitat {ref}", "Hedgerow {ref}" or "Watercourse {ref}".
    // Level 1 only: a locked page's labels ("Habitat reference", "Habitat
    // type") are headings too.
    this.heading = page.getByRole('heading', {
      level: 1,
      name: /^(Habitat|Hedgerow|Watercourse)/
    })
    // The appHeading macro's <h1>, on this page and on the post-intervention
    // view-only pages. Its text is the ref as stored, with no trimming of its own.
    this.headingTitle = page.getByTestId('app-heading-title')
    this.baselineDetailsHeading = page.getByRole('heading', {
      name: 'Baseline Details'
    })
    this.habitatReferenceInput = page.getByRole('textbox', {
      name: 'Habitat reference',
      exact: true
    })
    this.broadHabitatSelect = page.getByLabel('Broad habitat')
    this.habitatTypeSelect = page.getByLabel('Habitat type')
    this.conditionSelect = page.getByLabel('Condition')
    // Encroachment controls rendered only for watercourse features.
    this.watercourseEncroachmentSelect = page.getByLabel(
      'Watercourse encroachment'
    )
    this.riparianEncroachmentSelect = page.getByLabel('Riparian encroachment')
    // An individual tree's size class (BMD-1117): a select on a BNG Service
    // template tree's editable page, between the reference and the size.
    // Locked, it is text under the "Tree size" heading.
    this.treeSizeSelect = page.getByRole('combobox', { name: 'Tree size' })
    this.treeSizeKey = page.getByRole('heading', {
      name: 'Tree size',
      exact: true
    })
    // A tree's Count, which a BNG Service template tree never shows.
    this.numberOfTreesKey = page.getByRole('heading', {
      name: 'Number of trees',
      exact: true
    })
    this.habitatReferenceKey = page.getByRole('heading', {
      name: 'Habitat reference',
      exact: true
    })
    this.areaSizeKey = page.getByRole('heading', {
      name: 'Size (hectares)',
      exact: true
    })
    this.saveButton = page.getByRole('button', { name: 'Save' })
    this.cancelLink = page.getByRole('link', { name: 'Cancel' })
    this.backLink = page.getByRole('link', { name: 'Back' })

    // Baseline values use stacked fields. Keep the old Reference label locator
    // for read-only post-intervention assertions; baseline refs use the input.
    this.referenceKey = page.getByText('Reference', { exact: true })
    this.distinctivenessKey = page.getByText('Distinctiveness', { exact: true })
    this.strategicSignificanceKey = page.getByRole('heading', {
      name: 'Strategic significance',
      exact: true
    })
    this.strategicSignificanceValue = page.getByText('Low (1)', { exact: true })
    this.tradingRulesKey = page.getByText(
      'Required action to meet trading rules',
      {
        exact: true
      }
    )
    this.habitatUnitsKey = page.getByText('Units in this habitat', {
      exact: true
    })
    // "Units in this habitat" is the final summary-list row, so its value is
    // the last definition (<dd>) on the page — used to assert the units value
    // is unchanged by display-only dropdown actions.
    this.habitatUnitsValue = page.getByRole('definition').last()
    // Read-only derived spans the client JS rewrites as the dropdowns change.
    this.distinctivenessDisplay = page.locator('#distinctivenessDisplay')
    this.tradingRuleDisplay = page.locator('#tradingRuleDisplay')

    // The habitat's comment (BMD-1112): a GOV.UK textarea on every baseline
    // feature type, absent from the post-intervention pages.
    this.commentInput = page.getByRole('textbox', {
      name: 'Supporting information'
    })
    this.commentHint = page.locator('#comment-hint')

    // Once the project has post-intervention data the page is locked
    // (BMD-1194, frontend PR#556): every value is text under its label, the
    // comment in full under a "Supporting information" heading, and there is
    // no form or Save button.
    this.lockedComment = page
      .getByRole('heading', { level: 2, name: 'Supporting information' })
      .locator('xpath=following-sibling::p[1]')

    // The habitat's saved orange flags (BMD-1114, frontend PR#587): a summary
    // card between the <h1> and "Baseline details", absent with no flags.
    this.flagsPanel = page.getByTestId('habitat-flags')
    this.flagsHeading = this.flagsPanel.getByRole('heading', {
      level: 2,
      name: 'Flags',
      exact: true
    })
    this.flagItems = this.flagsPanel.getByRole('listitem')
    // Anything a user could act on inside the panel: it must have none.
    this.flagsPanelControls = this.flagsPanel.locator(
      'a, button, input, select, textarea, img, svg'
    )

    // What the post-intervention habitats keep, enhance and lose of the
    // habitat (BMD-1205): an "Intervention" column and a units column.
    this.outcomeTable = page.getByTestId('baseline-outcomes')

    // A refused save re-renders the form with a GOV.UK error summary.
    this.errorSummary = page.getByRole('alert')
    this.errorSummaryLinks = this.errorSummary.getByRole('link')
  }

  /**
   * A read-only value under its label, e.g. 'Habitat reference' on a locked
   * page. Also reads the values an editable page never lets the user change,
   * such as 'Size (hectares)' or a tree's fixed 'Broad habitat'.
   */
  lockedValue(label) {
    return this.page
      .locator('.app-stacked-fields__item')
      .filter({
        has: this.page.getByRole('heading', { name: label, exact: true })
      })
      .getByRole('paragraph')
  }

  errorSummaryLink(text) {
    return this.errorSummary.getByRole('link', { name: text })
  }

  /**
   * An inline field error. Not exact: GOV.UK prefixes it with a visually
   * hidden "Error:". Its wording differs from the summary entry's, so the
   * text alone cannot resolve to the summary link.
   */
  inlineError(text) {
    return this.page.getByRole('main').getByText(text)
  }

  async open(projectId, featureId) {
    await super.open(
      `/baseline-habitat-details?projectId=${projectId}&featureId=${featureId}`
    )
  }

  /** The outcome table's column headings, in order. */
  async outcomeHeadings() {
    return (await this.outcomeTable.locator('thead th').allTextContents()).map(
      (text) => text.trim()
    )
  }

  /**
   * The outcome table's rows: their labels in the order shown, and their
   * values by label, e.g. `{ Retained: '6.00 (1ha)', Enhanced: …, Lost: … }`.
   */
  async outcomeRows() {
    const rows = await this.outcomeTable.locator('tbody tr').all()
    const pairs = await Promise.all(
      rows.map(async (row) =>
        (await row.locator('th, td').allTextContents()).map((text) =>
          text.trim()
        )
      )
    )
    return {
      order: pairs.map(([label]) => label),
      values: Object.fromEntries(pairs)
    }
  }

  async optionValues(select) {
    const options = await select.getByRole('option').all()
    return Promise.all(options.map((option) => option.getAttribute('value')))
  }

  /** A select's option labels, in order, trimmed. */
  async optionTexts(select) {
    return (await select.getByRole('option').allInnerTexts()).map((text) =>
      text.trim()
    )
  }

  /**
   * The top edge of each element, in the order given, so a spec can assert
   * the order fields are laid out in (e.g. Tree size between the reference
   * and the size, BMD-1117).
   */
  async verticalPositions(...locators) {
    return Promise.all(
      locators.map(async (locator) => {
        const box = await locator.boundingBox()
        if (!box) {
          throw new Error(`No layout box for ${locator}: it is not visible`)
        }
        return box.y
      })
    )
  }

  async conditionOptionValues() {
    return this.optionValues(this.conditionSelect)
  }

  async habitatUnitsText() {
    return (await this.habitatUnitsValue.textContent()).trim()
  }

  /**
   * The <h1>'s text exactly as rendered, untrimmed. `toHaveText` normalises
   * whitespace, so it would pass a ref saved with its padding (BMD-1058).
   */
  async rawHeadingText() {
    await this.headingTitle.waitFor()
    return this.headingTitle.textContent()
  }

  // Selects an option whose value differs from the current selection and
  // returns the chosen value, so the caller can assert it was persisted.
  async selectDifferentOption(select) {
    const current = await select.inputValue()
    for (const value of await this.optionValues(select)) {
      if (value && value !== current) {
        await select.selectOption(value)
        return value
      }
    }
    throw new Error('No alternative option available to select')
  }

  async selectDifferentCondition() {
    return this.selectDifferentOption(this.conditionSelect)
  }

  async selectDifferentHabitatType() {
    return this.selectDifferentOption(this.habitatTypeSelect)
  }

  async selectDifferentBroadHabitat() {
    return this.selectDifferentOption(this.broadHabitatSelect)
  }
}
