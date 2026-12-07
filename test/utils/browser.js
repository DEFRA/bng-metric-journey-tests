// Which browser the suite drives, from the BROWSER variable.
//
// BROWSER takes one of four values:
//
//   chromium (default), firefox, webkit → that Playwright browser
//   msedge                              → Microsoft Edge, which Playwright runs
//                                         as Chromium on the `msedge` channel
//
// Edge is the installed Microsoft Edge (`npx playwright install msedge`), not
// a Playwright build, so it needs the channel as well as the browser name.
// Anything else stops the run rather than quietly testing Chromium.

const BROWSERS = {
  chromium: { browserName: 'chromium', channel: undefined },
  firefox: { browserName: 'firefox', channel: undefined },
  webkit: { browserName: 'webkit', channel: undefined },
  msedge: { browserName: 'chromium', channel: 'msedge' }
}

/**
 * @param {string | undefined} value
 * @returns {{ browserName: 'chromium' | 'firefox' | 'webkit', channel: string | undefined }}
 */
function parseBrowser(value) {
  const name = value === undefined || value === '' ? 'chromium' : value
  const browser = BROWSERS[name]
  if (!browser) {
    throw new Error(
      `BROWSER must be one of ${Object.keys(BROWSERS).join(', ')}, not "${value}"`
    )
  }
  return /** @type {any} */ (browser)
}

export const { browserName, channel } = parseBrowser(process.env.BROWSER)
