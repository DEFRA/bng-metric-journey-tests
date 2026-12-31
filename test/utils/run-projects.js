// The shared projects the specs use, each built from a BNG Service template
// corpus file and cached in summary-projects.js's project cache, so a project
// is built once per worker however many specs ask for it.
//
// Each project has one getter, named after the corpus file it is built from
// (DEFAULT_SITE: getDefaultSiteProject). A file uploaded at the baseline
// upload makes a baseline-only project; any other is uploaded at the baseline
// + post-intervention upload into an empty project, which writes both
// documents from the one file.
import {
  ADVANCE_AND_DELAY_EVERY_LAYER,
  AREA_HABITATS_NO_LOW,
  AREA_HABITATS_NO_MEDIUM,
  AREA_CREATED_INCOMPLETE,
  AREA_ENHANCED_INCOMPLETE,
  AREA_ENHANCED_SIGNIFICANCE_BLANK,
  AREA_RETAINED_ENHANCED_LOST,
  AREA_SPLIT_ENHANCED_INCOMPLETE,
  AREA_TRADING_DEFICIT,
  AREA_TRADING_DEFICIT_BASELINE,
  BASELINE_STAGE_INCOMPLETE,
  BASELINE_SIGNIFICANCE_HIGH,
  CREATED_ADVANCE_DIFFICULTY,
  CREATED_HEDGEROW_INCOMPLETE,
  CREATED_WALLS_NO_PARENT,
  DATA_COMPLETE,
  DEFAULT_SITE,
  DEFAULT_SITE_BASELINE,
  EVERY_VERTICAL_RETENTION,
  HEDGEROW_INVALID_ENHANCEMENT,
  HEDGEROW_LOW_DEFICIT_VERY_LOW,
  HEDGEROW_SIGNIFICANCE_BLANK,
  HEDGEROWS_NO_LOW,
  LONG_AND_PADDED_REFS,
  LONG_PADDED_REFS_BASELINE,
  LOW_LOSS_COVERED,
  NET_GAIN_MET,
  NO_RETAINED_AREA,
  SMALL_SITE,
  SMALL_SITE_BASELINE,
  TRADING_ALL_MET,
  TREE_CREATED_NO_HABITAT_TYPE,
  TREE_ENHANCED_SWITCHED_SETTING,
  TREE_SIZES,
  VERY_LOW_HEDGEROW_LOST,
  WATERCOURSE_DEGRADED,
  WATERCOURSE_DEGRADED_BASELINE,
  WATERCOURSE_ENHANCED_SHORTER,
  WATERCOURSE_ENHANCEMENT_UNIT_LOSS,
  WATERCOURSE_LOW_DEFICIT,
  WATERCOURSE_PROPOSED_ENCROACHMENT_BLANK,
  WATERCOURSE_REMEANDERED,
  WATERCOURSES_CREATED_ONLY,
  WATERCOURSES_CREATED_ONLY_INCOMPLETE,
  WATERCOURSES_NO_MEDIUM
} from '@utils/service-template-files.js'
import {
  buildBaselineOnlyProject,
  buildPostInterventionOnlyProject,
  getOrBuildProject,
  projectKey
} from '@utils/summary-projects.js'

/** A project with a baseline and no post-intervention data. */
function getBaselineProject(browser, file) {
  return getOrBuildProject(projectKey(file), () =>
    buildBaselineOnlyProject(browser, file)
  )
}

/** A project with both documents, written from one file. */
function getPostInterventionProject(browser, file) {
  return getOrBuildProject(projectKey(undefined, file), () =>
    buildPostInterventionOnlyProject(browser, file)
  )
}

// ─── Baseline only ───────────────────────────────────────────────────────────

/**
 * The small site's baseline-stage file: a baseline, for a spec that needs one
 * but none in particular.
 *
 * @param {import('@playwright/test').Browser} browser
 * @returns {Promise<{id: string, name: string}>}
 */
export function getSmallSiteBaselineProject(browser) {
  return getBaselineProject(browser, SMALL_SITE_BASELINE)
}

/**
 * The default site's baseline-stage file: every unit type, trees included.
 */
export function getDefaultSiteBaselineProject(browser) {
  return getBaselineProject(browser, DEFAULT_SITE_BASELINE)
}

/**
 * The Medium deficit scenario's baseline-stage file: hedgerows and no
 * watercourses.
 */
export function getAreaTradingDeficitBaselineProject(browser) {
  return getBaselineProject(browser, AREA_TRADING_DEFICIT_BASELINE)
}

/** The degraded watercourse's baseline-stage file: no hedgerows. */
export function getWatercourseDegradedBaselineProject(browser) {
  return getBaselineProject(browser, WATERCOURSE_DEGRADED_BASELINE)
}

/**
 * long-and-padded-refs.gpkg's baseline-stage file: long, non-ASCII and
 * space-padded Habitat Refs on four area habitats.
 */
export function getLongPaddedRefsBaselineProject(browser) {
  return getBaselineProject(browser, LONG_PADDED_REFS_BASELINE)
}

/**
 * baseline-incomplete-every-layer-baseline.gpkg: one incomplete baseline
 * habitat per layer, at a baseline upload.
 */
export function getBaselineStageIncompleteProject(browser) {
  return getBaselineProject(browser, BASELINE_STAGE_INCOMPLETE)
}

// ─── Both documents ──────────────────────────────────────────────────────────

/**
 * The default site: every unit type, on all three tabs and priced, with its
 * vertical area habitats and trees. Its area habitats (267.35 -> 230.80 units
 * on the project summary, which leaves the vertical area habitats out) and
 * watercourses (7.65 -> 2.62, against 8.42 required) fall short of the 10%
 * target, and its area and watercourse trading rules are not met. Its
 * hedgerows clear the target (23.40 -> 26.67), so a hedgerow shortfall uses
 * the small site. Its Created R005 has blank timing, saved as 0 and priced
 * (BMD-1207), and its baseline R002 is removed.
 */
export function getDefaultSiteProject(browser) {
  return getPostInterventionProject(browser, DEFAULT_SITE)
}

/**
 * The small site: hedgerows that fall short of the 10% target and break the
 * trading rules.
 */
export function getSmallSiteProject(browser) {
  return getPostInterventionProject(browser, SMALL_SITE)
}

/**
 * trading-all-met.gpkg: area habitats and hedgerows that meet the target and
 * the trading rules in every band, both linear types clearing the target, and
 * Retained and Enhanced hedgerows but no Created one.
 */
export function getTradingAllMetProject(browser) {
  return getPostInterventionProject(browser, TRADING_ALL_MET)
}

/**
 * thirty-plus.gpkg: no Retained area habitat at all, and hedgerows only post
 * intervention.
 */
export function getNoRetainedAreaProject(browser) {
  return getPostInterventionProject(browser, NO_RETAINED_AREA)
}

/** size-and-setting.gpkg: a tree in every size band. */
export function getTreeSizesProject(browser) {
  return getPostInterventionProject(browser, TREE_SIZES)
}

/**
 * baseline-significance-high.gpkg: a Retained habitat whose file gives a
 * strategic significance above Low.
 */
export function getBaselineSignificanceHighProject(browser) {
  return getPostInterventionProject(browser, BASELINE_SIGNIFICANCE_HIGH)
}

/**
 * trading-higher-deficit-not-covered-from-below.gpkg: an area Medium deficit
 * not covered from below, and no watercourses in either document.
 */
export function getAreaTradingDeficitProject(browser) {
  return getPostInterventionProject(browser, AREA_TRADING_DEFICIT)
}

/**
 * every-retention.gpkg: an IGGI habitat in the merged intertidal group, a
 * vertical area habitat.
 */
export function getEveryVerticalRetentionProject(browser) {
  return getPostInterventionProject(browser, EVERY_VERTICAL_RETENTION)
}

/**
 * trading-lower-deficit-covered-from-above.gpkg: a hedgerow Low loss covered
 * by the Medium surplus, with no watercourses.
 */
export function getLowLossCoveredProject(browser) {
  return getPostInterventionProject(browser, LOW_LOSS_COVERED)
}

/**
 * trading-lost-to-development.gpkg: a hedgerow Very low band below zero under
 * Met Medium and Low bands, so one band fails while the Medium band is Met.
 */
export function getVeryLowHedgerowLostProject(browser) {
  return getPostInterventionProject(browser, VERY_LOW_HEDGEROW_LOST)
}

/**
 * watercourse-remeandered.gpkg: a watercourse re-meandered to a longer course
 * than its parent.
 */
export function getWatercourseRemeanderedProject(browser) {
  return getPostInterventionProject(browser, WATERCOURSE_REMEANDERED)
}

/** The degraded watercourse's file: hedgerows in neither document. */
export function getWatercourseDegradedProject(browser) {
  return getPostInterventionProject(browser, WATERCOURSE_DEGRADED)
}

/**
 * net-gain-met.gpkg: area habitats clear the 10% target (+290.4%) and still
 * break their trading rules, while the watercourse trading rules are Met.
 */
export function getNetGainMetProject(browser) {
  return getPostInterventionProject(browser, NET_GAIN_MET)
}

/**
 * data-complete.gpkg: area trading rules Met while the hedgerow and
 * watercourse ones are not.
 */
export function getDataCompleteProject(browser) {
  return getPostInterventionProject(browser, DATA_COMPLETE)
}

/**
 * watercourse-enhanced-shorter.gpkg: watercourses gaining less than the 10%
 * target.
 */
export function getWatercourseEnhancedShorterProject(browser) {
  return getPostInterventionProject(browser, WATERCOURSE_ENHANCED_SHORTER)
}

/**
 * watercourses-created-only.gpkg: watercourses only post intervention, from a
 * baseline with none; its one watercourse is a Created ditch with no parent.
 */
export function getWatercoursesCreatedOnlyProject(browser) {
  return getPostInterventionProject(browser, WATERCOURSES_CREATED_ONLY)
}

// ─── Trading summaries: a band missing, and Incomplete habitats (BMD-1263) ───

/**
 * area-habitats-no-medium.gpkg: the small site with no Medium area habitat in
 * either stage: Low parcels and vertical area habitats, and no trees.
 */
export function getAreaHabitatsNoMediumProject(browser) {
  return getPostInterventionProject(browser, AREA_HABITATS_NO_MEDIUM)
}

/**
 * area-habitats-no-low.gpkg: the small site with no Low area habitat in
 * either stage: Medium parcels and trees, and no vertical area habitats.
 */
export function getAreaHabitatsNoLowProject(browser) {
  return getPostInterventionProject(browser, AREA_HABITATS_NO_LOW)
}

/** hedgerows-no-low.gpkg: the default site with no Low hedgerow in either stage. */
export function getHedgerowsNoLowProject(browser) {
  return getPostInterventionProject(browser, HEDGEROWS_NO_LOW)
}

/**
 * watercourses-no-medium.gpkg: the default site with no Medium watercourse in
 * either stage, and two Low culverts.
 */
export function getWatercoursesNoMediumProject(browser) {
  return getPostInterventionProject(browser, WATERCOURSES_NO_MEDIUM)
}

/**
 * watercourses-created-only-incomplete.gpkg: watercourses-created-only.gpkg
 * with its one watercourse, the Created ditch R004, saved Incomplete.
 */
export function getWatercoursesCreatedOnlyIncompleteProject(browser) {
  return getPostInterventionProject(
    browser,
    WATERCOURSES_CREATED_ONLY_INCOMPLETE
  )
}

/**
 * hedgerow-created-no-condition-or-timing.gpkg: the default site with HG015,
 * a Created hedgerow, saved Incomplete beside Complete hedgerows of its type.
 */
export function getHedgerowCreatedIncompleteProject(browser) {
  return getPostInterventionProject(browser, CREATED_HEDGEROW_INCOMPLETE)
}

/**
 * tree-created-no-habitat-type.gpkg: the default site with T005, a newly
 * planted tree, saved Incomplete with no habitat type.
 */
export function getTreeCreatedNoHabitatTypeProject(browser) {
  return getPostInterventionProject(browser, TREE_CREATED_NO_HABITAT_TYPE)
}

/**
 * tree-enhanced-switched-setting.gpkg: the default site with its Enhanced
 * trees T001 (Urban to Rural) and T006 (Rural to Urban) switched to the other
 * setting (BMD-1243).
 */
export function getTreeEnhancedSwitchedSettingProject(browser) {
  return getPostInterventionProject(browser, TREE_ENHANCED_SWITCHED_SETTING)
}

// ─── The grids' Status column, and trading bands below zero ──────────────────

/**
 * invalid-data-incomplete.gpkg: area habitats Enhanced, three Complete and
 * three Incomplete with no proposed condition or strategic significance.
 */
export function getAreaEnhancedIncompleteProject(browser) {
  return getPostInterventionProject(browser, AREA_ENHANCED_INCOMPLETE)
}

/**
 * retained-enhanced-lost-parcels.gpkg: the split-parcel site, all Complete:
 * H008 and H012 each part Retained, part Enhanced and part lost to
 * development.
 */
export function getAreaRetainedEnhancedLostProject(browser) {
  return getPostInterventionProject(browser, AREA_RETAINED_ENHANCED_LOST)
}

/**
 * split-parcel-enhanced-significance-blank.gpkg: the split-parcel site with
 * H008's Enhanced part H008b saved Incomplete, beside its Retained part H008a
 * and its part H008c lost to development.
 */
export function getAreaSplitEnhancedIncompleteProject(browser) {
  return getPostInterventionProject(browser, AREA_SPLIT_ENHANCED_INCOMPLETE)
}

/**
 * area-created-no-condition-or-timing.gpkg: the default site with H005, one of
 * its many Created area habitats, saved Incomplete.
 */
export function getAreaCreatedIncompleteProject(browser) {
  return getPostInterventionProject(browser, AREA_CREATED_INCOMPLETE)
}

/**
 * created-walls-no-spare-ground.gpkg: two green walls Created with no parent,
 * as generate:gpkg --from draws them from a metric (BMD-1268).
 */
export function getCreatedWallsNoParentProject(browser) {
  return getPostInterventionProject(browser, CREATED_WALLS_NO_PARENT)
}

/**
 * invalid-hedgerow-medium-type-change.gpkg: a hedgerow Enhanced into a type
 * the metric does not allow, beside two Complete Enhanced hedgerows.
 */
export function getHedgerowInvalidEnhancementProject(browser) {
  return getPostInterventionProject(browser, HEDGEROW_INVALID_ENHANCEMENT)
}

/** trading-trade-down.gpkg: a hedgerow Low band below zero over a Very low band. */
export function getHedgerowLowDeficitVeryLowProject(browser) {
  return getPostInterventionProject(browser, HEDGEROW_LOW_DEFICIT_VERY_LOW)
}

/**
 * invalid-watercourse-culvert-enhanced.gpkg: a watercourse Low band below zero
 * with no Medium surplus.
 */
export function getWatercourseLowDeficitProject(browser) {
  return getPostInterventionProject(browser, WATERCOURSE_LOW_DEFICIT)
}

// ─── Edge cases ──────────────────────────────────────────────────────────────

/**
 * long-and-padded-refs.gpkg: long, non-ASCII and space-padded Habitat Refs on
 * four Retained area habitats.
 */
export function getLongAndPaddedRefsProject(browser) {
  return getPostInterventionProject(browser, LONG_AND_PADDED_REFS)
}

/**
 * watercourse-proposed-encroachment-blank.gpkg: an Enhanced and a Created
 * watercourse each missing a proposed encroachment.
 */
export function getWatercourseProposedEncroachmentBlankProject(browser) {
  return getPostInterventionProject(
    browser,
    WATERCOURSE_PROPOSED_ENCROACHMENT_BLANK
  )
}

/**
 * advance-delay-both-set-every-layer.gpkg: the default site with advance and
 * delay both set on a Created and an Enhanced habitat of every unit type, so
 * one of each is saved Incomplete. Its Created R005, with no advance or delay,
 * is saved 0/0 and Complete (BMD-1207).
 */
export function getAdvanceAndDelayEveryLayerProject(browser) {
  return getPostInterventionProject(browser, ADVANCE_AND_DELAY_EVERY_LAYER)
}

/**
 * created-advance-difficulty.gpkg: Created Reservoirs whose advance lowers
 * the applied difficulty below the standard one (H002), and one whose advance
 * falls short (H001) (BMD-1273).
 */
export function getCreatedAdvanceDifficultyProject(browser) {
  return getPostInterventionProject(browser, CREATED_ADVANCE_DIFFICULTY)
}

/**
 * watercourse-enhancement-unit-loss.gpkg: the default site with the Enhanced
 * R006 saved Complete with a watercourse enhancement unit loss error
 * (BMD-1073), beside the Enhanced R004, which gains units and has none.
 */
export function getWatercourseEnhancementUnitLossProject(browser) {
  return getPostInterventionProject(browser, WATERCOURSE_ENHANCEMENT_UNIT_LOSS)
}

/**
 * hedgerow-enhanced-significance-blank.gpkg: an Enhanced hedgerow with no
 * proposed strategic significance.
 */
export function getHedgerowSignificanceBlankProject(browser) {
  return getPostInterventionProject(browser, HEDGEROW_SIGNIFICANCE_BLANK)
}

/**
 * area-enhanced-significance-blank.gpkg: the default site with the Enhanced
 * H006 given no proposed strategic significance alone.
 */
export function getAreaEnhancedSignificanceBlankProject(browser) {
  return getPostInterventionProject(browser, AREA_ENHANCED_SIGNIFICANCE_BLANK)
}
