// The shared projects the specs use, each built from a BNG Service template
// corpus file and cached in summary-projects.js's project cache, so a project
// is built once per worker however many specs ask for it.
import {
  ADVANCE_AND_DELAY_EVERY_LAYER,
  AREA_CREATED_INCOMPLETE,
  AREA_ENHANCED_INCOMPLETE,
  AREA_ENHANCED_SIGNIFICANCE_BLANK,
  AREA_RETAINED_ENHANCED_LOST,
  AREA_SPLIT_ENHANCED_INCOMPLETE,
  AREA_TRADING_DEFICIT,
  AREA_TRADING_DEFICIT_BASELINE,
  BASELINE_STAGE_INCOMPLETE,
  BASELINE_SIGNIFICANCE_HIGH,
  DATA_COMPLETE,
  DEFAULT_SITE,
  DEFAULT_SITE_BASELINE,
  EVERY_VERTICAL_RETENTION,
  HEDGEROW_INVALID_ENHANCEMENT,
  HEDGEROW_LOW_DEFICIT_VERY_LOW,
  HEDGEROW_SIGNIFICANCE_BLANK,
  LONG_AND_PADDED_REFS,
  LONG_PADDED_REFS_BASELINE,
  LOW_LOSS_COVERED,
  NET_GAIN_MET,
  NO_RETAINED_AREA,
  SMALL_SITE,
  SMALL_SITE_BASELINE,
  TRADING_ALL_MET,
  TREE_SIZES,
  VERY_LOW_HEDGEROW_LOST,
  WATERCOURSE_DEGRADED,
  WATERCOURSE_DEGRADED_BASELINE,
  WATERCOURSE_ENHANCED_SHORTER,
  WATERCOURSE_ENHANCEMENT_UNIT_LOSS,
  WATERCOURSE_LOW_DEFICIT,
  WATERCOURSE_PROPOSED_ENCROACHMENT_BLANK,
  WATERCOURSE_REMEANDERED,
  WATERCOURSES_CREATED_ONLY
} from '@utils/service-template-files.js'
import {
  buildBaselineOnlyProject,
  buildPostInterventionOnlyProject,
  getOrBuildProject,
  projectKey
} from '@utils/summary-projects.js'

/**
 * A project with a baseline and no post-intervention data, in the BNG
 * Service template: the small site's baseline-stage file.
 *
 * @param {import('@playwright/test').Browser} browser
 * @returns {Promise<{id: string, name: string}>}
 */
export function getServiceTemplateBaselineProject(browser) {
  return getOrBuildProject(projectKey(SMALL_SITE_BASELINE), () =>
    buildBaselineOnlyProject(browser, SMALL_SITE_BASELINE)
  )
}

/**
 * A project with a baseline and no post-intervention data, for a spec that
 * needs a baseline but none in particular.
 *
 * @param {import('@playwright/test').Browser} browser
 * @returns {Promise<{id: string, name: string}>}
 */
export function getRunBaselineProject(browser) {
  return getServiceTemplateBaselineProject(browser)
}

/**
 * A BNG Service template file uploaded at the baseline + post-intervention
 * upload into an empty project, which writes both documents from the one
 * file. Shared, as the other builds are.
 */
function getServiceTemplatePostInterventionProject(browser, file) {
  return getOrBuildProject(projectKey(undefined, file), () =>
    buildPostInterventionOnlyProject(browser, file)
  )
}

/**
 * Projects picked for a property of the whole site:
 *
 * - every unit type, baseline only: the default site's baseline-stage file;
 * - every unit type, with a post-intervention document: the default site,
 *   whose area habitats (267.48 -> 230.88 units) and watercourses (7.65 ->
 *   2.45, against 8.42 required) fall short of the 10% target, and whose area
 *   and watercourse trading rules are not met. Its hedgerows clear the target
 *   (23.40 -> 26.67), so a hedgerow shortfall uses the small site;
 * - area habitats that meet the target and the trading rules:
 *   trading-all-met.gpkg.
 *
 * @param {import('@playwright/test').Browser} browser
 * @returns {Promise<{id: string, name: string}>}
 */
export function getRunAllUnitTypesProject(browser) {
  return getOrBuildProject(projectKey(DEFAULT_SITE_BASELINE), () =>
    buildBaselineOnlyProject(browser, DEFAULT_SITE_BASELINE)
  )
}

/** @see getRunAllUnitTypesProject */
export function getRunAllUnitTypesPostInterventionProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, DEFAULT_SITE)
}

/** @see getRunAllUnitTypesProject */
export function getRunAreaGainProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, TRADING_ALL_MET)
}

/**
 * Area post-intervention stand-ins, as above:
 *
 * - area habitats on all three tabs, priced: the default site, whose tabs also
 *   hold its vertical area habitats and trees;
 * - no Retained area habitat at all: thirty-plus.gpkg;
 * - a tree in every size band: size-and-setting.gpkg;
 * - a Retained habitat whose file gives a strategic significance above Low:
 *   baseline-significance-high.gpkg.
 */
export function getRunAreaInterventionTypesProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, DEFAULT_SITE)
}

/** @see getRunAreaInterventionTypesProject */
export function getRunNoRetainedAreaProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, NO_RETAINED_AREA)
}

/** @see getRunAreaInterventionTypesProject */
export function getRunTreesPostInterventionProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, TREE_SIZES)
}

/** @see getRunAreaInterventionTypesProject */
export function getRunRetainedSignificanceProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    BASELINE_SIGNIFICANCE_HIGH
  )
}

/**
 * Area trading summary stand-ins:
 *
 * - a Medium deficit not covered from below: the same harness scenario in the
 *   BNG Service template, trading-higher-deficit-not-covered-from-below.gpkg,
 *   with the same figures;
 * - an IGGI habitat in the merged intertidal group: every-retention.gpkg,
 *   whose IGGI is a vertical area habitat.
 */
export function getRunAreaTradingDeficitProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    AREA_TRADING_DEFICIT
  )
}

/** @see getRunAreaTradingDeficitProject */
export function getRunIntertidalTradingProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    EVERY_VERTICAL_RETENTION
  )
}

/**
 * Hedgerow stand-ins:
 *
 * - hedgerows and no watercourses, baseline only: the Medium deficit
 *   scenario's baseline-stage file;
 * - no hedgerows, baseline only: the degraded watercourse's baseline-stage
 *   file;
 * - hedgerows that fall short of the 10% target: the small site (the default
 *   site's hedgerows clear the target);
 * - hedgerows Met in every band, with both linear types clearing the target:
 *   trading-all-met.gpkg;
 * - hedgerows only post-intervention: thirty-plus.gpkg.
 */
export function getRunNoWatercoursesProject(browser) {
  return getOrBuildProject(projectKey(AREA_TRADING_DEFICIT_BASELINE), () =>
    buildBaselineOnlyProject(browser, AREA_TRADING_DEFICIT_BASELINE)
  )
}

/** @see getRunNoWatercoursesProject */
export function getRunNoHedgerowsBaselineProject(browser) {
  return getOrBuildProject(projectKey(WATERCOURSE_DEGRADED_BASELINE), () =>
    buildBaselineOnlyProject(browser, WATERCOURSE_DEGRADED_BASELINE)
  )
}

/** @see getRunNoWatercoursesProject */
export function getRunHedgerowShortfallProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, SMALL_SITE)
}

/** @see getRunNoWatercoursesProject */
export function getRunHedgerowTradingMetProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, TRADING_ALL_MET)
}

/** @see getRunNoWatercoursesProject */
export function getRunHedgerowTradingAllMetProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, TRADING_ALL_MET)
}

/** @see getRunNoWatercoursesProject */
export function getRunTargetMetProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, TRADING_ALL_MET)
}

/** @see getRunNoWatercoursesProject */
export function getRunHedgerowGainProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, NO_RETAINED_AREA)
}

/**
 * Hedgerows post-intervention stand-ins:
 *
 * - hedgerows on all three tabs, and the grids' rows: the default site, whose
 *   Enhanced and Created hedgerows are all priced;
 * - Retained and Enhanced hedgerows but no Created one: trading-all-met.gpkg;
 * - hedgerows that break the trading rules: the small site.
 */
export function getRunHedgerowInterventionTypesProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, DEFAULT_SITE)
}

/** @see getRunHedgerowInterventionTypesProject */
export function getRunLinearInterventionTypesProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, DEFAULT_SITE)
}

/** @see getRunHedgerowInterventionTypesProject */
export function getRunHedgerowNoCreatedProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, TRADING_ALL_MET)
}

/** @see getRunHedgerowInterventionTypesProject */
export function getRunHedgerowTradingNotMetProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, SMALL_SITE)
}

/**
 * Hedgerows trading summary stand-ins:
 *
 * - a Low loss covered by the Medium surplus, with no watercourses: the same
 *   harness scenario in the BNG Service template,
 *   trading-lower-deficit-covered-from-above.gpkg;
 * - a Very low band below zero under Met Medium and Low bands:
 *   trading-lost-to-development.gpkg.
 */
export function getRunHedgerowLowLossCoveredProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, LOW_LOSS_COVERED)
}

/** @see getRunHedgerowLowLossCoveredProject */
export function getServiceTemplateVeryLowDeficitProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    VERY_LOW_HEDGEROW_LOST
  )
}

/**
 * Watercourses post-intervention stand-ins:
 *
 * - watercourses on all three tabs: the default site, whose Created R005 has
 *   blank timing, saved as 0 and priced (BMD-1207), and whose baseline R002
 *   is removed;
 * - a watercourse re-meandered to a longer course than its parent:
 *   watercourse-remeandered.gpkg.
 */
export function getRunWatercourseInterventionTypesProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, DEFAULT_SITE)
}

/** @see getRunWatercourseInterventionTypesProject */
export function getServiceTemplateRemeanderedWatercourseProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    WATERCOURSE_REMEANDERED
  )
}

/**
 * Project summary stand-ins:
 *
 * - trees in a baseline: the default site's baseline-stage file;
 * - hedgerows in neither document: the degraded watercourse's file;
 * - watercourses in neither document: the Medium deficit scenario,
 *   trading-higher-deficit-not-covered-from-below.gpkg;
 * - watercourse trading rules Met while the area ones are not: net-gain-met.gpkg;
 * - area trading rules Met while the hedgerow and watercourse ones are not:
 *   data-complete.gpkg;
 * - one hedgerow band failing while the Medium band is Met:
 *   trading-lost-to-development.gpkg, whose Very low band fails;
 * - watercourses gaining less than the 10% target:
 *   watercourse-enhanced-shorter.gpkg.
 */
export function getRunAreaTreesBaselineProject(browser) {
  return getRunAllUnitTypesProject(browser)
}

/** @see getRunAreaTreesBaselineProject */
export function getRunNoHedgerowsPostInterventionProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    WATERCOURSE_DEGRADED
  )
}

/** @see getRunAreaTreesBaselineProject */
export function getRunNoWatercoursesPostInterventionProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    AREA_TRADING_DEFICIT
  )
}

/** @see getRunAreaTreesBaselineProject */
export function getRunWatercourseTradingMetProject(browser) {
  return getServiceTemplateNetGainMetProject(browser)
}

/**
 * net-gain-met.gpkg: area habitats clear the 10% target (+290.4%) and still
 * break their trading rules.
 */
export function getServiceTemplateNetGainMetProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, NET_GAIN_MET)
}

/** @see getRunAreaTreesBaselineProject */
export function getRunAreaTradingOnlyMetProject(browser) {
  return getServiceTemplatePostInterventionProject(browser, DATA_COMPLETE)
}

/** @see getRunAreaTreesBaselineProject */
export function getRunHedgerowOneBandFailingProject(browser) {
  return getServiceTemplateVeryLowDeficitProject(browser)
}

/** @see getRunAreaTreesBaselineProject */
export function getServiceTemplateWatercourseBelowTargetProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    WATERCOURSE_ENHANCED_SHORTER
  )
}

/**
 * Projects for the grids' Status
 * column and the unpriced rows an import leaves Incomplete, and for trading
 * bands below zero:
 *
 * - area habitats Enhanced, three Complete and three Incomplete with no
 *   proposed condition or strategic significance: invalid-data-incomplete.gpkg;
 * - a hedgerow Enhanced into a type the metric does not allow, beside two
 *   Complete Enhanced hedgerows: invalid-hedgerow-medium-type-change.gpkg;
 * - a hedgerow Low band below zero over a Very low band:
 *   trading-trade-down.gpkg;
 * - a watercourse Low band below zero with no Medium surplus:
 *   invalid-watercourse-culvert-enhanced.gpkg.
 */
export function getServiceTemplateIncompleteEnhancementsProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    AREA_ENHANCED_INCOMPLETE
  )
}

/**
 * The split-parcel site, all Complete: H008 and H012 each part Retained, part
 * Enhanced and part lost to development: retained-enhanced-lost-parcels.gpkg.
 */
export function getServiceTemplateRetainedEnhancedLostProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    AREA_RETAINED_ENHANCED_LOST
  )
}

/**
 * The split-parcel site with H008's Enhanced part H008b saved Incomplete,
 * beside its Retained part H008a and its part H008c lost to development:
 * split-parcel-enhanced-significance-blank.gpkg.
 */
export function getServiceTemplatePartlyLostIncompleteEnhancementProject(
  browser
) {
  return getServiceTemplatePostInterventionProject(
    browser,
    AREA_SPLIT_ENHANCED_INCOMPLETE
  )
}

/**
 * The default site with H005, one of its many Created area habitats, saved
 * Incomplete: area-created-no-condition-or-timing.gpkg.
 */
export function getServiceTemplateCreatedIncompleteProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    AREA_CREATED_INCOMPLETE
  )
}

/** @see getServiceTemplateIncompleteEnhancementsProject */
export function getServiceTemplateHedgerowInvalidEnhancementProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    HEDGEROW_INVALID_ENHANCEMENT
  )
}

/** @see getServiceTemplateIncompleteEnhancementsProject */
export function getServiceTemplateHedgerowLowDeficitProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    HEDGEROW_LOW_DEFICIT_VERY_LOW
  )
}

/** @see getServiceTemplateIncompleteEnhancementsProject */
export function getServiceTemplateWatercourseLowDeficitProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    WATERCOURSE_LOW_DEFICIT
  )
}

/**
 * Watercourses only post intervention, from a baseline with none:
 * watercourses-created-only.gpkg, whose one
 * watercourse is a Created ditch with no parent.
 *
 * @param {import('@playwright/test').Browser} browser
 * @returns {Promise<{id: string, name: string}>}
 */
export function getRunWatercourseGainProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    WATERCOURSES_CREATED_ONLY
  )
}

/**
 * More projects, each from a corpus
 * file made for one edge case:
 *
 * - long, non-ASCII and space-padded Habitat Refs on four Retained area
 *   habitats: long-and-padded-refs.gpkg, and its baseline-stage file;
 * - one incomplete baseline habitat per layer, at a baseline upload:
 *   baseline-incomplete-every-layer-baseline.gpkg;
 * - an Enhanced and a Created watercourse each missing a proposed
 *   encroachment: watercourse-proposed-encroachment-blank.gpkg;
 * - an Enhanced hedgerow with no proposed strategic significance:
 *   hedgerow-enhanced-significance-blank.gpkg.
 */
export function getServiceTemplateLongRefsProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    LONG_AND_PADDED_REFS
  )
}

/** @see getServiceTemplateLongRefsProject */
export function getServiceTemplateLongRefsBaselineProject(browser) {
  return getOrBuildProject(projectKey(LONG_PADDED_REFS_BASELINE), () =>
    buildBaselineOnlyProject(browser, LONG_PADDED_REFS_BASELINE)
  )
}

/** @see getServiceTemplateLongRefsProject */
export function getServiceTemplateIncompleteBaselineProject(browser) {
  return getOrBuildProject(projectKey(BASELINE_STAGE_INCOMPLETE), () =>
    buildBaselineOnlyProject(browser, BASELINE_STAGE_INCOMPLETE)
  )
}

/** @see getServiceTemplateLongRefsProject */
export function getServiceTemplateBlankProposedEncroachmentProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    WATERCOURSE_PROPOSED_ENCROACHMENT_BLANK
  )
}

/**
 * The default site with advance and delay both set on a Created and an
 * Enhanced habitat of every unit type, so one of each is saved Incomplete:
 * advance-delay-both-set-every-layer.gpkg. Its Created R005, with no advance
 * or delay, is saved 0/0 and Complete (BMD-1207).
 */
export function getServiceTemplateAdvanceAndDelayEveryLayerProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    ADVANCE_AND_DELAY_EVERY_LAYER
  )
}

/**
 * The default site with the Enhanced R006 saved Complete with a watercourse
 * enhancement unit loss error (BMD-1073), beside the Enhanced R004, which
 * gains units and has none: watercourse-enhancement-unit-loss.gpkg.
 */
export function getServiceTemplateWatercourseUnitLossProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    WATERCOURSE_ENHANCEMENT_UNIT_LOSS
  )
}

/** @see getServiceTemplateLongRefsProject */
export function getServiceTemplateHedgerowSignificanceBlankProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    HEDGEROW_SIGNIFICANCE_BLANK
  )
}

/**
 * The default site with the Enhanced H006 given no proposed strategic
 * significance alone: area-enhanced-significance-blank.gpkg.
 */
export function getServiceTemplateAreaSignificanceBlankProject(browser) {
  return getServiceTemplatePostInterventionProject(
    browser,
    AREA_ENHANCED_SIGNIFICANCE_BLANK
  )
}
