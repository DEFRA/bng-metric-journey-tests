// The builders and project cache behind the shared projects in run-projects.js.
//
// Uploading is the slowest and flakiest step we own, and concurrent uploads
// clobber the single `pendingUploadId` yar key — so the project is built once
// and reused. `createProjectCache()` returns a fresh Map per call, which means a
// cache declared inside a spec file is private to that file: a second spec
// wanting the same project would pay for a second upload. Calling it ONCE here,
// at module scope, is what lets every spec that imports this share one build.
//
// Module state lives per worker, so the sharing holds whenever the importing
// specs run in the same worker — always true in CI (`workers: 1`). Locally,
// under full parallelism, a second worker may build its own copy; that costs an
// upload but is still correct.
import { STORAGE_STATE, baseUrl } from '@utils/env.js'
import { setupProject } from '@utils/project-helpers.js'
import { createProjectCache } from '@utils/shared-project.js'
import { CreateProjectFlow } from '@flows/project-management/create-project.flow.js'
import { UploadBaselineFileFlow } from '@flows/upload-baseline/upload-baseline-file.flow.js'
import { UploadPostInterventionFileFlow } from '@flows/upload-post-intervention/upload-post-intervention-file.flow.js'
import { ProjectDashboardPage } from '@pages/project-dashboard.page.js'

const PROJECT_LABEL = 'Project summary test'

async function buildBaselineOnlyProject(browser, file) {
  const context = await browser.newContext({
    storageState: STORAGE_STATE,
    baseURL: baseUrl
  })
  const page = await context.newPage()
  try {
    const { id, name } = await setupProject(
      new CreateProjectFlow(page),
      new ProjectDashboardPage(page),
      PROJECT_LABEL
    )
    await new UploadBaselineFileFlow(page).uploadFileAndWaitForSummary(id, file)
    return { id, name }
  } finally {
    await context.close()
  }
}

// A BNG Service template file uploaded at the baseline + post-intervention
// upload into an empty project, which writes both documents from the one file.
// Not cached for its direct callers, which edit what it builds; the read-only
// projects reach it through run-projects.js, which caches them.
async function buildPostInterventionOnlyProject(browser, piFile) {
  const context = await browser.newContext({
    storageState: STORAGE_STATE,
    baseURL: baseUrl
  })
  const page = await context.newPage()
  try {
    const { id, name } = await setupProject(
      new CreateProjectFlow(page),
      new ProjectDashboardPage(page),
      PROJECT_LABEL
    )
    await new UploadPostInterventionFileFlow(page).uploadFileAndWaitForSummary(
      id,
      piFile
    )
    return { id, name }
  } finally {
    await context.close()
  }
}

const getOrBuildProject = createProjectCache()

function projectKey(baselineFile, piFile) {
  return `${baselineFile}+${piFile ?? 'none'}`
}

export {
  buildBaselineOnlyProject,
  getOrBuildProject,
  projectKey,
  buildPostInterventionOnlyProject
}
