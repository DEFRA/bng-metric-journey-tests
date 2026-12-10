// The wording the frontend gives each error saved against a post-intervention
// habitat (the `habitat` and `actions` sections of the frontend's
// src/server/common/error-text/error-text.yaml). The habitat's details page
// shows it in an error panel under its own heading (BMD-1228), and the Project
// Summary's Actions table in a row (BMD-1229).

// An Enhanced watercourse with fewer units than its baseline (BMD-1073), in
// UCD's final wording: on the details page (frontend PR#610), and in its
// Actions row, whose link names the watercourse (frontend PR#612).
export const WATERCOURSE_UNIT_LOSS_HEADING = 'Invalid enhancement'
export const WATERCOURSE_UNIT_LOSS_ERROR =
  'Post-intervention units for this watercourse are lower than its baseline units, making the enhancement invalid. You must fix this before submitting your metric.'
export const WATERCOURSE_UNIT_LOSS_ACTION = '1 invalid enhancement'

export function watercourseUnitLossActionLink(ref) {
  return `View habitat ${ref}`
}
