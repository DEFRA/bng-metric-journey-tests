// The wording the frontend gives each error saved against a post-intervention
// habitat (the `habitat` and `actions` sections of the frontend's
// src/server/common/error-text/error-text.yaml). The habitat's details page
// shows it in its Errors panel (BMD-1228), and the Project Summary's Actions
// table in a row (BMD-1229).

// An Enhanced watercourse with fewer units than its baseline (BMD-1073).
export const WATERCOURSE_UNIT_LOSS_ERROR =
  'Post-intervention units for this enhanced watercourse must be higher than its baseline units.'

export function watercourseUnitLossAction(ref) {
  return `Watercourse ${ref}: post-intervention units for this enhanced watercourse must be higher than its baseline units.`
}
