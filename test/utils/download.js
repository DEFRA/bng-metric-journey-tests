/**
 * Click a link whose response is an attachment, and resolve with the
 * Playwright `Download`. The page does not navigate, so waiting on a URL
 * would hang until the test timeout. A link without a `download` attribute
 * shows an error response as a page and no download comes; that fails here,
 * naming the page the browser showed instead.
 *
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').Locator} link
 * @param {{ label: string, timeoutMs: number }} options
 * @returns {Promise<import('@playwright/test').Download>}
 */
export async function clickAndWaitForDownload(
  page,
  link,
  { label, timeoutMs }
) {
  const download = page.waitForEvent('download', { timeout: timeoutMs })
  await link.click()
  try {
    return await download
  } catch (error) {
    throw new Error(
      `No ${label} download within ${timeoutMs} ms. The service may have shown an error page instead: "${await page.title()}" at ${page.url()}`,
      { cause: error }
    )
  }
}
