import { BasePage } from './base.page.js'

// The Cookies page (BMD-1145): the cookies the service sets, and a form to
// change the analytics cookie choice, which saves the same cookie as the
// cookie banner (BMD-568).
// See test/flows/project-management/cookie-banner.flow.md, Step 6.

export const COOKIES_PATH = '/cookies'
export const COOKIES_HEADING = 'Cookies on ‘Calculate biodiversity net gain’'
export const SAVED_MESSAGE = 'You’ve set your cookie preferences.'

export class CookiesPage extends BasePage {
  constructor(page) {
    super(page)
    this.heading = page.getByRole('heading', {
      level: 1,
      name: COOKIES_HEADING
    })
    this.yesRadio = page.getByRole('radio', { name: 'Yes' })
    this.noRadio = page.getByRole('radio', { name: 'No' })
    this.saveButton = page.getByRole('button', {
      name: 'Save cookie settings'
    })
    this.successBanner = page.getByTestId('cookies-saved')
    this.goBackLink = this.successBanner.getByRole('link', {
      name: 'Go back to the page you were looking at'
    })
  }

  async open() {
    return super.open(COOKIES_PATH)
  }

  /** Select Yes ('yes') or No ('no') and save. */
  async save(choice) {
    await (choice === 'yes' ? this.yesRadio : this.noRadio).check()
    await this.saveButton.click()
  }
}
