import { expect } from '@fixtures'

import { findPiRef } from '@utils/post-intervention-grid.js'
import {
  AREA_HABITATS,
  HEDGEROWS,
  TILE_BASELINE,
  WATERCOURSES
} from '@utils/unit-type-labels.js'

// The post-intervention tile's heading once a post-intervention document
// exists.
const TILE_POST_INTERVENTION = 'On-site post-intervention'
const UNIT_SECTIONS = [AREA_HABITATS, HEDGEROWS, WATERCOURSES]

/**
 * A project's stored documents as its project summary shows them: each unit
 * type's baseline and post-intervention units. Read before and after an upload
 * the service refuses, and compared, it shows neither document changed.
 *
 * @param {import('@pages/project-summary.page.js').ProjectSummaryPage} projectSummaryPage
 * @param {string} id
 * @returns {Promise<Record<string, number>>}
 */
export async function readStoredUnits(projectSummaryPage, id) {
  await projectSummaryPage.open(id)
  const units = {}
  for (const section of UNIT_SECTIONS) {
    for (const tile of [TILE_BASELINE, TILE_POST_INTERVENTION]) {
      units[`${section}: ${tile}`] = await projectSummaryPage.tileUnits(
        section,
        tile
      )
    }
  }
  return units
}

/**
 * Expect a project to hold both documents as `before` read them, and a habitat
 * reference in each: `baselineRef` on the hedgerows baseline page and `piRef`
 * on the hedgerows post-intervention page.
 */
export async function expectStoredProjectUnchanged(
  { page, projectSummaryPage, hedgerowsBaselinePage },
  id,
  { before, baselineRef, piRef }
) {
  expect(await readStoredUnits(projectSummaryPage, id)).toEqual(before)

  await hedgerowsBaselinePage.open(id)
  await expect(hedgerowsBaselinePage.refLink(baselineRef)).toBeVisible()
  expect(await findPiRef(page, id, 'hedgerow', piRef)).not.toBeNull()
}
