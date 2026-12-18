import { expect } from '@playwright/test'

import { WATERCOURSE_UNIT_LOSS_HEADING } from '@utils/habitat-error-texts.js'
import { BaselineHabitatDetailsPage } from './baseline-habitat-details.page.js'

// Habitat units render to 2 decimal places (BMD-608 AC1).
export const UNITS_TWO_DP_PATTERN = /^\s*\d+\.\d{2}\s*$/

// The Created edit form's read-only values, by position among <main>'s
// paragraphs (see stackedValues). Index 5 is the "or" between the two timing
// dropdowns. A resolved "View baseline details" link adds one paragraph ahead
// of them all. Valid on a clean render only: a refused save adds inline-error
// paragraphs (the reference error before Intervention, the timing error before
// "or"), which shift every later index.
const CREATED_FORM_VALUE_INDEX = {
  intervention: 0,
  size: 1,
  distinctiveness: 2,
  standardTime: 3,
  difficulty: 4,
  finalTime: 6,
  applied: 7
}
// An Enhanced edit form's "View baseline details" paragraph comes straight
// after the Strategic significance drop-down (frontend PR#557), so it shifts
// only the values after Distinctiveness.
const FIRST_VALUE_AFTER_BASELINE_LINK = CREATED_FORM_VALUE_INDEX.standardTime

// The /post-intervention-habitat-details route renders a page for every
// feature, picked by feature type *and* retention category, plus an
// unsupported-feature placeholder for individual trees. Three kinds of page:
//
//   - read-only (Enhanced vertical area habitats, BNG Service template only).
//   - reference form (Retained area habitats, hedgerows and watercourses,
//     BMD-1180, frontend PR#423) — the read-only page plus a "Habitat reference"
//     input and Save / Cancel.
//   - edit form (Created area habitats and hedgerows, BMD-1048, frontend PR#418;
//     Created watercourses, BMD-1050, frontend PR#444; Enhanced area habitats,
//     BMD-1045, frontend PR#518; Enhanced hedgerows, BMD-1046, frontend PR#526;
//     Enhanced watercourses, BMD-1047, frontend PR#541).
//
// POST saves either form and answers 501 for any other feature. The read-only
// and reference-form pages share layouts/pi-view-only-sections-page.njk: <h3>
// label over <p> value, and a "Habitat units delivered" summary row. The H1 is
// the feature ref, prefixed on a Retained page.
//
// Extending the baseline page object inherits its select/save locators: the
// read-only pages assert the save controls hidden, and the forms assert them
// visible. The locators added here cover the view-only pages and the edit
// form's own controls.
export class PostInterventionHabitatDetailsPage extends BaselineHabitatDetailsPage {
  constructor(page) {
    super(page)
    // "Post-intervention habitat details" — the H1 on the placeholder page, and
    // the first section's <h2> on the stacked pages (whose H1 is the feature ref
    // instead). getByRole matches either.
    this.viewOnlyHeading = page.getByRole('heading', {
      name: 'Post-intervention habitat details'
    })
    this.postInterventionDetailsHeading = page.getByRole('heading', {
      name: 'Post-intervention Details'
    })
    this.caption = page.getByTestId('app-heading-caption')

    // Row labels, matched by visible text — an <h3> on the stacked pages.
    this.interventionKey = page.getByText('Intervention', { exact: true })
    // Stacked (sections) size labels — the retained area (BMD-608), hedgerow
    // (BMD-1180) and watercourse (BMD-724) pages name the unit in the label, so
    // their values render bare.
    this.sizeHectaresKey = page.getByText('Size (hectares)', { exact: true })
    this.sizeKilometresKey = page.getByText('Size (kilometres)', {
      exact: true
    })
    // "Length (km)" labels the Created hedgerow edit form's size field.
    this.lengthKey = page.getByText('Length (km)', { exact: true })
    this.broadHabitatKey = page.getByText('Broad habitat', { exact: true })
    this.habitatTypeKey = page.getByText('Habitat type', { exact: true })
    this.conditionKey = page.getByText('Condition', { exact: true })
    this.watercourseEncroachmentKey = page.getByText(
      'Watercourse encroachment',
      { exact: true }
    )
    this.riparianEncroachmentKey = page.getByText('Riparian encroachment', {
      exact: true
    })

    // Stacked (sections) pages render each row as an <h3> label followed by a
    // <p> value, so the values are paragraphs rather than <dd>s. Playwright has
    // no sibling combinator outside CSS/XPath (both banned here), so a value is
    // reached either positionally among the paragraphs or by its own text.
    //
    // Scope to <main>: the layout's phase banner renders its own <p> in
    // beforeContent, which GOV.UK's template places *outside* <main>, as does
    // the back link. Without this scope every index is shifted by the chrome.
    this.stackedValues = page.getByRole('main').getByRole('paragraph')
    // Read-only stacked pages put Size after Intervention, with the baseline
    // link after the section. An Enhanced edit form puts the baseline link
    // below Strategic significance, before the time and difficulty rows (pass
    // `baselineLink: true` to createdFormValue); a Created form never shows
    // it. Use the text-based Created length locator on the edit forms.
    this.stackedSizeValue = this.stackedValues.nth(1)
    this.createdLengthValue = page
      .getByRole('main')
      .getByText(/^\s*[\d.]+km\s*$/)

    // Shown only on a Retained or Enhanced feature's page, never a Created
    // one's (BMD-1218), and only when its baseline feature is found: by the
    // parent a BNG Service template feature names, else by a baseline feature
    // sharing the parcel ref (the two uploads have independent featureIds).
    this.viewBaselineLink = page.getByRole('link', {
      name: 'View baseline details'
    })

    // The errors saved against the habitat (BMD-1228, frontend PR#605): a
    // card above the Flags panel for each error heading, absent with none.
    // Today its only error is an Enhanced watercourse's enhancement unit loss
    // (BMD-1073), under "Invalid enhancement" since frontend PR#610.
    this.errorsPanel = page.getByTestId('habitat-errors')
    this.errorsHeading = this.errorsPanel.getByRole('heading', {
      level: 2,
      name: WATERCOURSE_UNIT_LOSS_HEADING,
      exact: true
    })
    this.errorItems = this.errorsPanel.getByRole('listitem')

    // Placeholder page for a feature type with no details page (trees had it
    // until BMD-1172, frontend PR#475).
    this.unsupportedFeatureMessage = page.getByText(
      'Individual tree and IGGI features are not yet supported in this view.'
    )

    // ─── Stacked "sections" pages ───────────────────────────────────────────
    // Every read-only and reference-form page on this route extends
    // layouts/pi-view-only-sections-page.njk: stacked label-over-value fields
    // under one or two <h2> sections, plus a "Habitat units delivered" summary
    // row. Created/Enhanced pages add the second "Time to target / difficulty"
    // section; the retained pages have the first section only. The page heading
    // carries the feature ref (assert that in the spec via getByRole). The first
    // section's heading reuses viewOnlyHeading's "Post-intervention habitat
    // details" text; the second section heading is added here. Labels are <h3>
    // headings, so getByText matches them.
    this.timeToTargetSectionHeading = page.getByText(
      'Time to target / difficulty',
      { exact: true }
    )
    // Lower-case on every stacked page.
    this.stackedStrategicSignificanceKey = page.getByText(
      'Strategic significance',
      { exact: true }
    )
    // Section-2 (time to target / difficulty) labels.
    this.targetConditionKey = page.getByText('Target condition', {
      exact: true
    })
    this.standardTimeToTargetKey = page.getByText(
      'Standard time to target condition',
      { exact: true }
    )
    this.standardDifficultyKey = page.getByText('Standard difficulty', {
      exact: true
    })
    this.advanceOrDelayKey = page.getByText('Advance or delay?', {
      exact: true
    })
    this.finalTimeToTargetKey = page.getByText(
      'Final time to target condition',
      { exact: true }
    )
    this.appliedDifficultyMultiplierKey = page.getByText(
      'Applied difficulty multiplier',
      { exact: true }
    )
    // The standard-time-to-target value names the actual condition transition:
    // "<baseline condition> to <target condition> - N years" (frontend PR#193
    // replaced the literal "Baseline condition to target condition - " prefix
    // with the feature's own conditions). Matching the transition shape proves
    // the section-2 values render *and* that the two conditions are resolved.
    this.standardTimeToTargetValue = page.getByText(
      / to .+ - \d+(\.\d+)? years/
    )
    // A *created* feature has no prior condition to name, so frontend PR#211
    // (and PR#206 for the "N/A" GeoPackage sentinels) drops the transition and
    // renders the target condition alone: "<target condition> - N years". The
    // negative lookahead makes this the short-form locator — a value carrying a
    // " to " transition cannot match it, so it catches both halves of the
    // BMD-736 regression: a blank row leaves it unresolved, and a reappearing
    // transition prefix does too.
    //
    // The "Advance or delay?" row shares the "<text> - N years" shape
    // (`resolveAdvanceOrDelay` renders "Advance - 3 years" / "Delay - 3 years"
    // / "Neither"), so it is excluded explicitly — otherwise this resolves to
    // two elements on any created feature with an advance or delay. HG013 hid
    // that: its advance and delay are both 0, so its row reads "Neither".
    this.createdTimeToTargetValue = page.getByText(
      /^(?!.* to )(?!Advance - )(?!Delay - ).+ - \d+(\.\d+)? years$/
    )
    // The stacked pages' units row is labelled "Habitat units delivered". It is
    // the only summary-list on the page, so its value is the sole <dd> and
    // habitatUnitsValue (getByRole('definition').last()) still resolves it.
    this.habitatUnitsDeliveredKey = page.getByText('Habitat units delivered', {
      exact: true
    })

    // A Retained page's "Supporting information" (BMD-1187): the baseline
    // habitat's comment, or "No data", as a read-only stacked row. The row
    // labels are <h3>s, so the label is a heading, not a section heading.
    // commentInput, inherited, is the text box this row must NOT render.
    this.stackedFieldLabels = page.locator('.app-stacked-fields__item h3')
    this.supportingInformationHeading = page.getByRole('heading', {
      name: 'Supporting information',
      level: 3,
      exact: true
    })
    this.supportingInformationValue = page
      .locator('.app-stacked-fields__item')
      .filter({ has: this.supportingInformationHeading })
      .getByRole('paragraph')
    // A tree's fixed broad habitat (BMD-1211): the value under its own label.
    this.fixedBroadHabitatValue = page
      .locator('.app-stacked-fields__item')
      .filter({
        has: page.getByRole('heading', {
          name: 'Broad habitat',
          level: 3,
          exact: true
        })
      })
      .getByRole('paragraph')

    // ─── Created area edit form (BMD-1048) ──────────────────────────────────
    // pi-habitat-details-created-edit.njk keeps the two section headings and
    // the units row, but its editable fields are form controls and two
    // derived labels name their multiplier.
    this.strategicSignificanceSelect = page.getByLabel('Strategic significance')
    this.targetConditionSelect = page.getByLabel('Target condition')
    this.advanceYearsSelect = page.getByLabel(
      'Habitat created in advance (years)'
    )
    this.delayYearsSelect = page.getByLabel(
      'Delay in starting habitat creation (years)'
    )
    // An Enhanced feature's timing, named for an enhancement rather than a
    // creation.
    this.enhancedAdvanceYearsSelect = page.getByLabel(
      'Habitat enhanced in advance (years)'
    )
    this.enhancedDelayYearsSelect = page.getByLabel(
      'Delay in starting habitat enhancement (years)'
    )
    this.distinctivenessMultiplierKey = page.getByText(
      'Distinctiveness (multiplier)',
      { exact: true }
    )
    this.finalTimeToTargetMultiplierKey = page.getByText(
      'Final time to target condition (multiplier)',
      { exact: true }
    )
    this.uploadFileButton = page.getByRole('button', { name: 'Upload file' })
    // Step 11's refused save shows the error summary, errorSummaryLink and
    // inlineError inherited from the baseline page.
  }

  /**
   * One read-only value on the Created edit form: 'intervention', 'size',
   * 'distinctiveness', 'standardTime', 'difficulty', 'finalTime' or 'applied'.
   */
  createdFormValue(name, { baselineLink = false } = {}) {
    const index = CREATED_FORM_VALUE_INDEX[name]
    const afterLink = baselineLink && index >= FIRST_VALUE_AFTER_BASELINE_LINK
    return this.stackedValues.nth(index + (afterLink ? 1 : 0))
  }

  async open(projectId, featureId) {
    await this.page.goto(
      `/post-intervention-habitat-details?projectId=${projectId}&featureId=${featureId}`
    )
    await this.page.waitForLoadState('domcontentloaded')
  }

  /**
   * Assert the shape every Created/Enhanced two-section read-only page shares:
   * the feature ref as the H1, the habitat-details section with its
   * intervention value, all six time-to-target rows, the "Habitat units
   * delivered" summary row, and no form controls. The size row differs per
   * feature type ("Area" vs "Length"), so it is asserted by the caller.
   */
  async assertTwoSectionLayout({ ref, intervention }) {
    await expect(
      this.page.getByRole('heading', { name: ref, exact: true })
    ).toBeVisible()
    await expect(this.viewOnlyHeading).toBeVisible()
    await expect(this.interventionKey).toBeVisible()
    await expect(
      this.page.getByText(intervention, { exact: true })
    ).toBeVisible()
    await expect(this.habitatTypeKey).toBeVisible()
    await expect(this.distinctivenessKey).toBeVisible()
    await expect(this.conditionKey).toBeVisible()
    await expect(this.stackedStrategicSignificanceKey).toBeVisible()

    await expect(this.timeToTargetSectionHeading).toBeVisible()
    await expect(this.targetConditionKey).toBeVisible()
    await expect(this.standardTimeToTargetKey).toBeVisible()
    await expect(this.standardDifficultyKey).toBeVisible()
    await expect(this.advanceOrDelayKey).toBeVisible()
    await expect(this.finalTimeToTargetKey).toBeVisible()
    await expect(this.appliedDifficultyMultiplierKey).toBeVisible()

    await expect(this.habitatUnitsDeliveredKey).toBeVisible()

    await expect(this.saveButton).toBeHidden()
    await expect(this.cancelLink).toBeHidden()
  }

  /**
   * Assert what BMD-1180 adds to a Retained page: the reference input pre-filled
   * with the saved ref, and Save / Cancel. Every other value stays read-only,
   * which the caller asserts for the rows its feature type has.
   */
  async assertRetainedRefForm({ ref }) {
    await expect(this.habitatReferenceInput).toHaveValue(ref)
    await expect(this.saveButton).toBeVisible()
    await expect(this.cancelLink).toBeVisible()
  }

  /**
   * A Created or Enhanced tree's edit form (BMD-1211): its broad habitat is
   * "Individual trees" as read-only text, never a dropdown, and Habitat type
   * offers only the given tree habitat types.
   *
   * @param {string[]} habitatTypes the options Habitat type offers, in order
   */
  async assertFixedTreeBroadHabitat(habitatTypes) {
    await expect(this.fixedBroadHabitatValue).toHaveText('Individual trees')
    await expect(this.broadHabitatSelect).toHaveCount(0)
    await expect(this.habitatTypeSelect.getByRole('option')).toHaveText(
      habitatTypes
    )
  }

  /**
   * Assert the Created area edit form (BMD-1048 AC1/AC2): the feature ref as
   * the H1, the read-only Intervention and Size rows, the reference input
   * pre-filled with the ref, a dropdown for each editable field, the derived
   * rows in both sections, the units row, and Save / Cancel / Upload file.
   */
  async assertCreatedAreaEditForm({ ref }) {
    await this.assertCreatedEditForm({ ref })
  }

  /**
   * The Enhanced area edit form (BMD-1045, frontend PR#518): the Created area
   * form with Intervention "Enhanced" and the "View baseline details" link.
   */
  async assertEnhancedAreaEditForm({ ref }) {
    await this.assertCreatedEditForm({ ref, intervention: 'Enhanced' })
    await expect(this.viewBaselineLink).toBeVisible()
  }

  async assertCreatedHedgerowEditForm({ ref }) {
    await this.assertCreatedEditForm({ ref, kind: 'hedgerow' })
  }

  /**
   * The Enhanced hedgerow edit form (BMD-1046, frontend PR#526): the Created
   * hedgerow form with Intervention "Enhanced", its size labelled
   * "Size (kilometres)" as per Figma, and the "View baseline details" link.
   */
  async assertEnhancedHedgerowEditForm({ ref }) {
    await this.assertCreatedEditForm({
      ref,
      kind: 'hedgerow',
      intervention: 'Enhanced',
      sizeKey: this.sizeKilometresKey
    })
    await expect(this.viewBaselineLink).toBeVisible()
  }

  /**
   * The Created watercourse edit form (BMD-1050, frontend PR#444): the shared
   * Created form with Length (km), no broad habitat, and a dropdown for each
   * encroachment.
   */
  async assertCreatedWatercourseEditForm({ ref }) {
    await this.assertCreatedEditForm({ ref, kind: 'watercourse' })
    await expect(this.watercourseEncroachmentSelect).toBeVisible()
    await expect(this.riparianEncroachmentSelect).toBeVisible()
  }

  /**
   * The Enhanced watercourse edit form (BMD-1047, frontend PR#541): the
   * Created watercourse form with Intervention "Enhanced", its size labelled
   * "Size (kilometres)" as per Figma, and the "View baseline details" link.
   */
  async assertEnhancedWatercourseEditForm({ ref }) {
    await this.assertCreatedEditForm({
      ref,
      kind: 'watercourse',
      intervention: 'Enhanced',
      sizeKey: this.sizeKilometresKey
    })
    await expect(this.watercourseEncroachmentSelect).toBeVisible()
    await expect(this.riparianEncroachmentSelect).toBeVisible()
    await expect(this.viewBaselineLink).toBeVisible()
  }

  async assertCreatedEditForm({
    ref,
    kind = 'area',
    intervention = 'Created',
    sizeKey = this.lengthKey
  }) {
    await expect(
      this.page.getByRole('heading', { name: ref, exact: true })
    ).toBeVisible()
    await expect(this.viewOnlyHeading).toBeVisible()
    await expect(this.interventionKey).toBeVisible()
    await expect(
      this.page.getByText(intervention, { exact: true })
    ).toBeVisible()
    if (kind === 'area') {
      await expect(this.sizeHectaresKey).toBeVisible()
      await expect(this.broadHabitatSelect).toBeVisible()
    } else {
      await expect(sizeKey).toBeVisible()
      await expect(this.broadHabitatSelect).toBeHidden()
    }
    await expect(this.habitatReferenceInput).toHaveValue(ref)
    await expect(this.habitatTypeSelect).toBeVisible()
    await expect(this.distinctivenessMultiplierKey).toBeVisible()
    await expect(this.strategicSignificanceSelect).toBeVisible()

    await expect(this.timeToTargetSectionHeading).toBeVisible()
    await expect(this.targetConditionSelect).toBeVisible()
    await expect(this.standardTimeToTargetKey).toBeVisible()
    await expect(this.standardDifficultyKey).toBeVisible()
    await expect(this.advanceOrDelayKey).toBeVisible()
    await expect(this.advanceYearsSelect).toBeVisible()
    await expect(this.delayYearsSelect).toBeVisible()
    await expect(this.finalTimeToTargetMultiplierKey).toBeVisible()
    await expect(this.appliedDifficultyMultiplierKey).toBeVisible()

    await expect(this.habitatUnitsDeliveredKey).toBeVisible()

    await expect(this.saveButton).toBeVisible()
    await expect(this.cancelLink).toBeVisible()
    await expect(this.uploadFileButton).toBeVisible()
  }

  /**
   * Assert the values a Created feature with no usable baseline condition
   * shows on any of its pages: the page chrome, the short-form time-to-target
   * row, and the units row.
   *
   * @param {{ projectName: string, timeToTarget: string, units: string }} expected
   */
  async assertCreatedAbsentBaselineValues({
    projectName,
    timeToTarget,
    units
  }) {
    await expect(this.backLink).toBeVisible()
    await expect(this.caption).toHaveText(projectName)
    await expect(this.createdTimeToTargetValue).toHaveText(timeToTarget)
    await expect(this.habitatUnitsValue).toHaveText(UNITS_TWO_DP_PATTERN)
    await expect(this.habitatUnitsValue).toHaveText(units)
  }
}
