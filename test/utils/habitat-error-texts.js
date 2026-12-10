// The wording the frontend gives each error saved against a post-intervention
// habitat (the `habitat` and `actions` sections of the frontend's
// src/server/common/error-text/error-text.yaml). The habitat's details page
// shows it in an error panel under its own heading (BMD-1228), and the Project
// Summary's Actions table in a row (BMD-1229).

// An Enhanced watercourse with fewer units than its baseline (BMD-1073): UCD's
// final wording on the details page (frontend PR#610). The Actions row keeps
// its interim wording, below.
export const WATERCOURSE_UNIT_LOSS_HEADING = 'Invalid enhancement'
export const WATERCOURSE_UNIT_LOSS_ERROR =
  'Post-intervention units for this watercourse are lower than its baseline units, making the enhancement invalid. You must fix this before submitting your metric.'

export function watercourseUnitLossAction(ref) {
  return `Watercourse ${ref}: post-intervention units for this enhanced watercourse must be higher than its baseline units.`
}
