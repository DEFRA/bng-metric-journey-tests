import { test as base, expect } from '@playwright/test'
import { HomePage } from '@pages/home.page.js'
import { LayoutPage } from '@pages/layout.page.js'
import { CookieBannerPage } from '@pages/cookie-banner.page.js'
import { ProjectDashboardPage } from '@pages/project-dashboard.page.js'
import { DefineProjectNamePage } from '@pages/define-project-name.page.js'
import { ChangeProjectNamePage } from '@pages/change-project-name.page.js'
import { ProjectDetailsPage } from '@pages/project-details.page.js'
import { ProjectSummaryPage } from '@pages/project-summary.page.js'
import { ProjectReportsPage } from '@pages/project-reports.page.js'
import { FlagsPage } from '@pages/flags.page.js'
import { AreaSummaryPage } from '@pages/area-summary.page.js'
import { AreaBaselinePage } from '@pages/area-baseline.page.js'
import { AreaTradingSummaryPage } from '@pages/area-trading-summary.page.js'
import { HedgerowsTradingSummaryPage } from '@pages/hedgerows-trading-summary.page.js'
import { WatercoursesTradingSummaryPage } from '@pages/watercourses-trading-summary.page.js'
import { HedgerowsSummaryPage } from '@pages/hedgerows-summary.page.js'
import { HedgerowsBaselinePage } from '@pages/hedgerows-baseline.page.js'
import { HedgerowsPostInterventionPage } from '@pages/hedgerows-post-intervention.page.js'
import { AreaPostInterventionPage } from '@pages/area-post-intervention.page.js'
import { WatercoursesSummaryPage } from '@pages/watercourses-summary.page.js'
import { WatercoursesBaselinePage } from '@pages/watercourses-baseline.page.js'
import { WatercoursesPostInterventionPage } from '@pages/watercourses-post-intervention.page.js'
import { UploadFilePage } from '@pages/upload-file.page.js'
import { UploadBaselineFilePage } from '@pages/upload-baseline-file.page.js'
import { UploadReceivedPage } from '@pages/upload-received.page.js'
import { ErrorFilePage } from '@pages/error-file.page.js'
import { BaselineHabitatDetailsPage } from '@pages/baseline-habitat-details.page.js'
import { ForbiddenPage } from '@pages/forbidden.page.js'
import { SignedOutPage } from '@pages/signed-out.page.js'
import { SessionExpiredPage } from '@pages/session-expired.page.js'
import { UploadPostInterventionFilePage } from '@pages/upload-post-intervention-file.page.js'
import { PostInterventionHabitatDetailsPage } from '@pages/post-intervention-habitat-details.page.js'
import { ServiceErrorPage } from '@pages/service-error.page.js'
import { Toxiproxy } from '@utils/toxiproxy.js'
import { CreateProjectFlow } from '@flows/project-management/create-project.flow.js'
import { UploadBaselineFileFlow } from '@flows/upload-baseline/upload-baseline-file.flow.js'
import { UploadPostInterventionFileFlow } from '@flows/upload-post-intervention/upload-post-intervention-file.flow.js'

export const test = base.extend({
  homePage: async ({ page }, use) => {
    await use(new HomePage(page))
  },
  layoutPage: async ({ page }, use) => {
    await use(new LayoutPage(page))
  },
  cookieBannerPage: async ({ page }, use) => {
    await use(new CookieBannerPage(page))
  },
  projectDashboardPage: async ({ page }, use) => {
    await use(new ProjectDashboardPage(page))
  },
  defineProjectNamePage: async ({ page }, use) => {
    await use(new DefineProjectNamePage(page))
  },
  changeProjectNamePage: async ({ page }, use) => {
    await use(new ChangeProjectNamePage(page))
  },
  projectDetailsPage: async ({ page }, use) => {
    await use(new ProjectDetailsPage(page))
  },
  projectReportsPage: async ({ page }, use) => {
    await use(new ProjectReportsPage(page))
  },
  flagsPage: async ({ page }, use) => {
    await use(new FlagsPage(page))
  },
  projectSummaryPage: async ({ page }, use) => {
    await use(new ProjectSummaryPage(page))
  },
  areaSummaryPage: async ({ page }, use) => {
    await use(new AreaSummaryPage(page))
  },
  areaBaselinePage: async ({ page }, use) => {
    await use(new AreaBaselinePage(page))
  },
  areaPostInterventionPage: async ({ page }, use) => {
    await use(new AreaPostInterventionPage(page))
  },
  areaTradingSummaryPage: async ({ page }, use) => {
    await use(new AreaTradingSummaryPage(page))
  },
  hedgerowsSummaryPage: async ({ page }, use) => {
    await use(new HedgerowsSummaryPage(page))
  },
  hedgerowsBaselinePage: async ({ page }, use) => {
    await use(new HedgerowsBaselinePage(page))
  },
  hedgerowsPostInterventionPage: async ({ page }, use) => {
    await use(new HedgerowsPostInterventionPage(page))
  },
  hedgerowsTradingSummaryPage: async ({ page }, use) => {
    await use(new HedgerowsTradingSummaryPage(page))
  },
  watercoursesTradingSummaryPage: async ({ page }, use) => {
    await use(new WatercoursesTradingSummaryPage(page))
  },
  watercoursesSummaryPage: async ({ page }, use) => {
    await use(new WatercoursesSummaryPage(page))
  },
  watercoursesBaselinePage: async ({ page }, use) => {
    await use(new WatercoursesBaselinePage(page))
  },
  watercoursesPostInterventionPage: async ({ page }, use) => {
    await use(new WatercoursesPostInterventionPage(page))
  },
  uploadFilePage: async ({ page }, use) => {
    await use(new UploadFilePage(page))
  },
  uploadBaselineFilePage: async ({ page }, use) => {
    await use(new UploadBaselineFilePage(page))
  },
  uploadReceivedPage: async ({ page }, use) => {
    await use(new UploadReceivedPage(page))
  },
  errorFilePage: async ({ page }, use) => {
    await use(new ErrorFilePage(page))
  },
  baselineHabitatDetailsPage: async ({ page }, use) => {
    await use(new BaselineHabitatDetailsPage(page))
  },
  forbiddenPage: async ({ page }, use) => {
    await use(new ForbiddenPage(page))
  },
  signedOutPage: async ({ page }, use) => {
    await use(new SignedOutPage(page))
  },
  sessionExpiredPage: async ({ page }, use) => {
    await use(new SessionExpiredPage(page))
  },
  uploadPostInterventionFilePage: async ({ page }, use) => {
    await use(new UploadPostInterventionFilePage(page))
  },
  postInterventionHabitatDetailsPage: async ({ page }, use) => {
    await use(new PostInterventionHabitatDetailsPage(page))
  },
  serviceErrorPage: async ({ page }, use) => {
    await use(new ServiceErrorPage(page))
  },
  // Clears faults before and after every test, so a test that dies mid-fault
  // cannot fail the tests that follow it.
  toxiproxy: async ({ playwright }, use) => {
    const api = await playwright.request.newContext({ baseURL: Toxiproxy.url })
    const toxiproxy = new Toxiproxy(api)
    await toxiproxy.reset()
    await use(toxiproxy)
    await toxiproxy.reset()
    await api.dispose()
  },
  createProjectFlow: async ({ page }, use) => {
    await use(new CreateProjectFlow(page))
  },
  uploadBaselineFileFlow: async ({ page }, use) => {
    await use(new UploadBaselineFileFlow(page))
  },
  uploadPostInterventionFileFlow: async ({ page }, use) => {
    await use(new UploadPostInterventionFileFlow(page))
  }
})

export { expect }
