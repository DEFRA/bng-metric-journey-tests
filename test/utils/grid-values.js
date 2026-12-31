// Units render to 2 dp, so a correctly priced row sits within half a hundredth
// of the product of its displayed inputs.
const UNITS_DISPLAY_ROUNDING = 0.005
// The inputs are displayed rounded too (size to 7–10 significant figures, the
// time-to-target score to 3 dp since frontend PR #671, BMD-1271), and the
// product scales that rounding. At 3 dp the score is off by at most 0.0005,
// under 0.16% of the smallest score (0.320 at 30+ years), so 0.5% of the
// product still leaves headroom, while staying well under the 10–15% a
// mispriced strategic significance adds.
const INPUT_ROUNDING_RATIO = 0.005
// Two totals' difference against two rows' difference: four units figures,
// each rounded to 2 dp on its own (a total is its exact sum rounded, not the
// sum of its rounded rows), so a correct save can be off by four
// half-hundredths.
export const UNITS_DIFFERENCE_TOLERANCE = 4 * UNITS_DISPLAY_ROUNDING + 0.001

/**
 * How far a row's displayed units may sit from the product of its displayed
 * multipliers and still be correctly priced.
 *
 * @param {number} product
 * @returns {number}
 */
export function unitsTolerance(product) {
  return UNITS_DISPLAY_ROUNDING + INPUT_ROUNDING_RATIO * Math.abs(product)
}

/**
 * The multiplier in a "{label} ({score})" grid cell.
 *
 * @param {string} cell
 * @returns {number}
 */
export function score(cell) {
  return Number(/\((-?[\d.]+)\)$/.exec(cell)[1])
}

/**
 * The hectares in a grid size cell, e.g. "0.0041ha".
 *
 * @param {string} cell
 * @returns {number}
 */
export function hectares(cell) {
  return Number(cell.replace(/ha$/, ''))
}
