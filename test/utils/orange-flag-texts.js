// The wording the frontend gives each orange flag code (BMD-1137 AC2,
// `ORANGE_FLAG_TEXT` in the frontend's src/server/common/helpers/orange-flags.js).
// The Flags page and the baseline habitat details Flags panel (BMD-1114) both
// show it.

export const FLAG1_TEXT =
  'Provide evidence that the habitat has reached target condition.'
export const FLAG2_TEXT =
  "Provide evidence that habitat creation has started and that 'poor' condition has been reached."
// FLAG3 and FLAG4 share their wording.
export const FLAG3_TEXT =
  'Provide evidence that habitat creation has started or is in place.'
export const FLAG5_TEXT =
  'Check that the habitat you are delaying starting is in the required condition.'
export const FLAG6_TEXT =
  "'Low' difficulty only applies if the new habitat is fully implemented before removing any others."
export const FLAG7_TEXT =
  "Provide evidence to show that the 'fairly' category has been used correctly."
export const FLAG8_TEXT =
  'Ensure that the change in habitat type is BNG compliant.'
export const FLAG9_TEXT =
  'A time-to-target condition of more than 30 years may require a non-standard agreement.'
export const FLAG10_TEXT = 'Ensure watercourse details are provided.'
// BMD-1244 Check lengths. Interim wording until the content team supplies the
// final text.
export const FLAG11_TEXT =
  'The enhanced length of this watercourse is longer than its baseline length. Check that the lengths are correct.'

// Every wording a flag can be shown with, FLAG1 to FLAG11.
export const ORANGE_FLAG_TEXTS = [
  FLAG1_TEXT,
  FLAG2_TEXT,
  FLAG3_TEXT,
  FLAG5_TEXT,
  FLAG6_TEXT,
  FLAG7_TEXT,
  FLAG8_TEXT,
  FLAG9_TEXT,
  FLAG10_TEXT,
  FLAG11_TEXT
]
