import { FLAGS } from '@utils/unit-type-labels.js'

import { BasePage } from './base.page.js'

// The table's columns, in rendered order (BMD-1137).
export const FLAGS_COLUMNS = [
  'Stage',
  'Ref',
  'Unit type',
  'Habitat type',
  'Flag',
  'Supporting information'
]

// The Flag cell is a list, one item per flag; every other cell is text.
async function readCell(cell, column) {
  if (column === 'Flag') {
    const lines = await cell.getByRole('listitem').allInnerTexts()
    return lines.map((text) => text.trim())
  }
  return (await cell.innerText()).trim()
}

/**
 * The Flags page (`/projects/{id}/flags`, BMD-1137): every orange flag in the
 * project, one row per flagged habitat.
 *
 * Its navigation landmark is named "Flags", not "Project summary", so the
 * summary pages' nav locators find nothing here. The Flag cell is a list,
 * one item per flag.
 */
export class FlagsPage extends BasePage {
  constructor(page) {
    super(page)
    this.heading = page.getByRole('heading', { name: FLAGS, level: 1 })
    this.navigation = page.getByRole('navigation', { name: FLAGS })
    this.table = page.getByTestId('flags-table')
    this.noFlagsMessage = page.getByTestId('no-flags-message')
    this.notWorkedOutMessage = page.getByTestId('flags-not-worked-out-message')
    this.uploadFileButton = page.getByTestId('upload-file-button')
  }

  async open(id) {
    return super.open(`/projects/${id}/flags`)
  }

  caption(projectName) {
    return this.page.getByText(projectName, { exact: true })
  }

  /** The nav item for the current page, rendered as text rather than a link. */
  currentNavItem() {
    return this.navigation.getByText(FLAGS, { exact: true })
  }

  /**
   * Every nav element marked current, whatever it renders as. The ARIA
   * `current` state has no getByRole option, so this reads the attribute
   * (as WatercoursesPostInterventionPage does); not tied to `<strong>`, so a
   * link wrongly marked current is caught too.
   */
  currentNavItems() {
    return this.navigation.locator('[aria-current="page"]')
  }

  /** The left navigation's items in rendered order, the current one included. */
  async navItemTexts() {
    const texts = await this.navigation.getByRole('listitem').allInnerTexts()
    return texts.map((text) => text.trim())
  }

  /**
   * The left navigation's links. The current item renders as text, not a
   * link, so every item but the current one is here.
   */
  async navLinkTexts() {
    const texts = await this.navigation.getByRole('link').allInnerTexts()
    return texts.map((text) => text.trim())
  }

  columnHeaders() {
    return this.table.getByRole('columnheader')
  }

  /** A column heading's sort button, injected by the MOJ component. */
  sortButton(column) {
    return this.columnHeaders()
      .filter({ hasText: column })
      .getByRole('button', { name: column })
  }

  columnHeader(column) {
    return this.columnHeaders().nth(FLAGS_COLUMNS.indexOf(column))
  }

  bodyRows() {
    return this.table
      .getByRole('row')
      .filter({ has: this.page.getByRole('cell') })
  }

  /**
   * Every body row as an object keyed by column name. The Flag cell reads as
   * an array of its list items, in rendered order.
   */
  async rows() {
    const rows = await this.bodyRows().all()
    return Promise.all(
      rows.map(async (row) => {
        const cells = row.getByRole('cell')
        const entries = await Promise.all(
          FLAGS_COLUMNS.map(async (column, index) => [
            column,
            await readCell(cells.nth(index), column)
          ])
        )
        return Object.fromEntries(entries)
      })
    )
  }

  /** Every value in a column, in rendered order. */
  async columnValues(column) {
    const rows = await this.bodyRows().all()
    const index = FLAGS_COLUMNS.indexOf(column)
    const values = await Promise.all(
      rows.map((row) => row.getByRole('cell').nth(index).innerText())
    )
    return values.map((value) => value.trim())
  }

  /** The Stage and Ref of every row listing the given flag, in rendered order. */
  async rowsWithFlag(text) {
    return (await this.rows())
      .filter((row) => row.Flag.includes(text))
      .map((row) => `${row.Stage} ${row.Ref}`)
  }

  /** The number of flags listed across every row. */
  async flagCount() {
    return this.table.getByRole('listitem').count()
  }

  /** A row's Ref link, picked by its Stage and Ref. */
  refLink(stage, reference) {
    return this.bodyRows()
      .filter({
        has: this.page.getByRole('cell', { name: stage, exact: true })
      })
      .getByRole('link', { name: reference, exact: true })
  }

  /** A row by its Stage and Ref, read as `rows()` reads it; undefined if absent. */
  async row(stage, reference) {
    return (await this.rows()).find(
      (row) => row.Stage === stage && row.Ref === reference
    )
  }
}
