# Area Habitats Baseline User Flow

## Overview

The user drills one level below the [area habitats summary](area-summary.flow.md) to see every baseline area feature — habitat parcels and individual trees together — in one sortable table, with a totals row, and clicks any row's Ref to open that feature's [habitat details](../habitat-details/habitat-details.flow.md) page.

Added by **BMD-857** (frontend PR#244, 2026-08-27). It is the deepest page in the unit-type navigation and the only one with a `children` entry in the nav.

## Steps

### Step 1 — View the area habitats baseline `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/area-baseline`
- **Template:** `src/server/area-baseline/index.njk` (extends `common/templates/unit-type-page.njk`)
- **Auth required:** Yes — active session + an **approved (status 3)** `bng completer` role (`requireBngCompleterRole` pre-method)
- **Backend endpoint:** `GET /projects/{id}` (via `fetchProjectOrThrow`)
- **Description:** Renders the full baseline feature table for area habitats.

  **Left navigation** — as [`area-summary.flow.md`](area-summary.flow.md) Step 1, except the current item is the **Baseline** child nested under Area habitats. Because the current href is `area-baseline`, `buildUnitTypeItem` expands Area habitats — the parent keeps its link to `/projects/{id}/area-summary` while the child renders as `<strong aria-current="page">Baseline</strong>`.

  **Heading** — project name caption, `<h1>Baseline for area habitats</h1>`, and the "Upload file" button with `returnUrl` pointing back here.

  **Results** — `<h2>Area habitat results</h2>` (renamed from "Area habitats results" by frontend PR#361, 2026-10-06) followed by an `appUnitTypeSummary`. As on the area summary there is **no section `<h2>`** (no `headingHref`), so the section carries `aria-label="Area habitats"`. Its baseline tile has **no action line at all**: `create-habitat-baseline-controller` passes `baselineAction: null`, because the link would point at the page the user is already on. Until **frontend PR#266** (2026-09-04) it passed `areaBaselineAction()` with no href and the tile rendered "View on-site area baseline" as an inert `<span>`; that text is now gone entirely. The change was made for BMD-859's hedgerow twin and lands here too — the controller is shared by all three baseline pages.

  **Details** — `<h2>Area habitat details</h2>` and a table inside `<div class="moj-scrollable-pane" role="region" aria-label="Area habitat details" tabindex="0">`, marked `data-module="moj-sortable-table"`. Twelve columns, in order:

  | #   | Column                 | Contents                                                                                                                                                                                                                                                                              |
  | --- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | 1   | Ref                    | `feature.ref` trimmed, falling back to `feature.featureId`; **linked** to the habitat details page when `featureId` is present                                                                                                                                                        |
  | 2   | Status                 | `feature.status` as a GOV.UK tag — `Complete` grey (`govuk-tag--grey`), `Incomplete` blue (`govuk-tag--blue`); blank when unset (BMD-1101)                                                                                                                                            |
  | 3   | Units                  | numeric — `formatHabitatUnits` (2dp, capped at 7 s.f.)                                                                                                                                                                                                                                |
  | 4   | Size                   | numeric — `formatAreaHectares` (hectares, 10 s.f., `ha` suffix)                                                                                                                                                                                                                       |
  | 5   | Broad habitat          | `feature.broadType`                                                                                                                                                                                                                                                                   |
  | 6   | Habitat type           | `feature.type`                                                                                                                                                                                                                                                                        |
  | 7   | Distinctiveness        | `"{label} ({score})"`, or the bare label when the score is non-finite                                                                                                                                                                                                                 |
  | 8   | Condition              | `"{label} ({score})"`, same rule                                                                                                                                                                                                                                                      |
  | 9   | Strategic significance | **always `Low (1)`** — hardcoded                                                                                                                                                                                                                                                      |
  | 10  | Retained               | numeric — `"{units} ({size})"` from `postIntervention.baselineOutcomes` (BMD-1206), units as the Units column, size as the Size column (`ha` suffix); `data-sort-value` is the units. `No data` when the habitat has no saved figures (no post-intervention data, or a legacy upload) |
  | 11  | Enhanced               | numeric — the same, for what its Enhanced post-intervention habitats enhance                                                                                                                                                                                                          |
  | 12  | Lost                   | numeric — the same, for what it loses: its size less that retained and enhanced. The three always add up to its size and units                                                                                                                                                        |

  **Strategic significance is fixed.** Per BMD-315 AC9 the value is pinned to `Low (1)` for MVS, matching the baseline and post-intervention details pages: the engine hardcodes the baseline multiplier to 1, so the category actually uploaded must not be shown against these units. A test asserting this column reflects the GeoPackage is asserting behaviour the service deliberately does not have.

  **Row source and ordering.** `collectAreaFeatures` concatenates `project.baseline.habitats` and `project.baseline.trees` into one list — trees are **not** a separate table — then sorts by Ref with `localeCompare(…, { numeric: true })`.

  **Sort keys.** Every Ref cell carries `data-sort-value` with each run of digits zero-padded to 10 characters (`refSortValue`). MoJ's SortableTable compares non-numeric sort values with a plain `localeCompare`, which would otherwise order `P-10` before `P-2`; the padding keeps a Ref-column click in the order the server rendered. Units and Size cells carry their raw numeric value as `data-sort-value` instead.

  **Status column (BMD-1101, frontend PR#449).** `STATUS_COLUMN` in `habitat-grid.js`, shared with the hedgerow and watercourse baselines and the post-intervention grids (BMD-1102). It shows the status the backend saves against each feature on upload and on every habitat-details save (BMD-482). Each status cell carries `data-sort-value` set to the status text, so a Status click sorts `Complete` before `Incomplete`. The heading carries `data-sort-ties-by-ref`, which the client's `HabitatDetailsSortableTable` (an extension of MoJ's sortable table, `src/client/javascripts/`) reads to break ties on Ref, ascending, in **both** directions. Plain MoJ reverses the comparison for descending, so ties would keep whatever order the last sort left. No other heading has the attribute. An Incomplete row also renders a blank Units and Distinctiveness cell and a Condition with no score.

  **Totals row.** A `<tfoot>` row, all cells `govuk-!-font-weight-bold`: the Ref column reads `Total`, Units and Size carry the summed values (`sumFinite` skips non-finite entries), and the remaining nine columns (Status, Retained, Enhanced and Lost included) are empty. The totals are computed over the same combined habitats-plus-trees list.

- **Validation:** `id` path param must be a valid uuidv4 (Joi); invalid → Hapi 400
- **On success:** Renders `area-baseline/index` with page title "Baseline for area habitats - {serviceName}"
- **On error:** As [`area-summary.flow.md`](area-summary.flow.md) Step 1 — no-baseline redirect, 404, 502, session-expired

---

### Step 2 — Redirect a project with no baseline to the project summary `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/area-baseline` (the guard branch)
- **Template:** None (302)
- **Auth required:** Yes — as Step 1
- **Backend endpoint:** `GET /projects/{id}`
- **Description:** `hasBaselineData(project)` false → redirect before rendering, identical to every other unit-type page.
- **Validation:** As Step 1
- **On success:** 302 to `/projects/{id}/project-summary` (BMD-1043, frontend PR#352; it was the task list `/add-project-details/{id}`, now removed)
- **On error:** As Step 1

---

### Step 3 — Open a feature's habitat details from the Ref column `[IMPLEMENTED]`

- **Route:** `GET /baseline-habitat-details?featureId={featureId}&projectId={id}`
- **Template:** `src/server/habitat-details/…` — see [`../habitat-details/habitat-details.flow.md`](../habitat-details/habitat-details.flow.md)
- **Auth required:** Yes — as Step 1
- **Backend endpoint:** See the habitat-details flow
- **Description:** Each Ref cell links to the baseline habitat details page for that feature, built by `habitatDetailsHref` from `HABITAT_UPLOAD_TYPES.baseline.detailsRoute` with `featureId` and `projectId` as query params (URL-encoded via `URLSearchParams`). A feature with **no `featureId`** renders its Ref as plain text with no link — the row is still listed and still counts toward the totals.
- **Validation:** See the habitat-details flow
- **On success:** Renders the habitat details page for that feature
- **On error:** See the habitat-details flow

---

## Entry points

| From                                                 | Href                           | When                                                                     |
| ---------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------ |
| Area habitats summary — nav Baseline child           | `/projects/{id}/area-baseline` | always (the child renders whenever Area habitats is the current section) |
| Area habitats summary — "View on-site area baseline" | `/projects/{id}/area-baseline` | always                                                                   |
| Project summary — area habitats baseline tile        | `/projects/{id}/area-baseline` | always — the only linked baseline tile on that page                      |

There is **no back link**; the left navigation is the only way up.

---

## Journey coverage

Added 2026-09-01, extended 2026-09-03 for the BMD-857 AC sweep — `test/specs/project-management/area-baseline.spec.js` (13 tests as of BMD-1101 on 2026-11-13, domain tag `@project-management`), plus one entry-point test in `project-summary.spec.js`.

`area-baseline/controller.test.js` covers this page in 16 tests, all with `wreck` mocked and hand-built features. The journey tests cover only what that cannot reach:

| Test                                                                      | AC                     | Why it needs a browser and real data                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parcels and trees in one table                                            | 6, BMD-1101 AC1/AC2    | proves `baseline.habitats` **and** `baseline.trees` both arrive and render as one table — trees are a separate collection in the payload but area habitats for units. Also asserts the headings (Status after Ref; Retained, Enhanced and Lost last), that every row of this valid file shows the `Complete` status saved on upload, and, as the project is baseline-only, that every row reads `No data` in Retained, Enhanced and Lost with a blank total (BMD-1206 AC4)                                                                                                                                    |
| Totals row agrees with the unit aggregate                                 | 6, BMD-1101 AC4        | the totals are summed server-side from the rendered features; the tile comes from the backend's persisted aggregate. Two independent paths, compared nowhere else                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Row formatting + fixed `Low (1)`                                          | 6                      | that real uploaded data does not leak its own strategic-significance category, and that every row — not just the first — formats                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Every row priced at Low (×1)                                              | BMD-1051 AC1           | sole real-data witness that an imported High/Medium baseline value is ignored: units = size × distinctiveness × condition on all 68 rows (44 carry High or Medium in the file; 75 and 48 before BMD-1056/BMD-1066 dropped the file's 7 Created habitat rows from a baseline upload). The `Low (1)` column is a frontend constant and proves nothing about pricing; the backend's `enrich-baseline-units.test.js` never feeds a non-Low value                                                                                                                                                                  |
| Details pane overflows horizontally                                       | 6                      | the scrollbar requirement is a **layout** fact. `controller.test.js:434` sees the pane in the markup; only a browser can see it overflow                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Heading, results tiles and upload action                                  | 4, 5, 11               | that the caption, the five tiles and this page's own `returnUrl` render from a real project                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Left navigation                                                           | 3, 12                  | the only page where the current item is a nested child **and** its parent stays a link. Needs the all-unit-types fixture: the shared baseline has no hedgerows                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Ref cut to 10 characters (BMD-1058)                                       | —                      | the grid shows a ref longer than 10 characters as its first 10 plus "…", and keeps the whole saved ref in the link's accessible name. `baseline-habitat-grid.test.js:74` covers the split against made-up features; this checks it on a real saved ref (the long-and-padded fixture, shared project `getLongPaddedRefsProject`). Hedgerow and watercourse grids use the same `buildRefCell`, so they are not repeated                                                                                                                                                                                         |
| Status saved on upload (BMD-1101)                                         | AC3                    | the only test that renders an `Incomplete` status saved on upload in the area and hedgerow grids (the watercourse grid also has the blank-encroachment test). Uses `Baseline - incomplete habitat on every layer.gpkg` (H002, HG001, R001 Incomplete). The backend's `import-combinations.test.js:154,168` proves the saved status from a real upload but never renders it                                                                                                                                                                                                                                    |
| Status sort (BMD-1101)                                                    | AC5, AC6               | sole witness that `HabitatDetailsSortableTable` is wired to the grid: `habitat-details-sortable-table.test.js` drives the class in jsdom. The area grid tells a tie-break from a plain reversal — descending reads H002, H001, H003, where a reversal gives H002, H003, H001                                                                                                                                                                                                                                                                                                                                  |
| Ref clickthrough                                                          | 10                     | unit tests assert the href is in the markup, not that following it resolves to that feature                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| (baseline-outcome-columns.spec.js) Retained, Enhanced and Lost (BMD-1206) | BMD-1206 AC1, AC5, AC6 | after a real combined upload of `default-site.gpkg` (service-template run only), every row shows `{units} ({size}ha)` and its three units add up to Units within 0.015, and the totals row is blank in the three columns. Clicking **Retained** sorts the rows by its units, ascending then descending. Each page passes its own `outcomeFor` to the shared grid builder, so the sort values are proved per page. The frontend's tests (`baseline-habitat-grid.test.js:217,232`) feed mocked outcomes; the backend's `service-template-lineage-outcomes.test.js:92` proves the figures but never renders them |
| (project-summary.spec.js) baseline tile                                   | 2                      | the project summary asserted the href but had never followed it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

**Deliberately not covered, with reasons.** The zero-padded Ref sort key (`refSortValue`) is **unreachable by journey test**: every valid fixture in this repo and the harness uses fixed-width refs (`H001`, `T001`), where naive string sorting gives the identical order. `Baseline - duplicate habitat ref.gpkg` (`DUP-1`, `H003`) has reached this page since BMD-1058 allowed duplicate refs. It still does not help: its digit runs never need padding to sort (`DUP-1` sorts before `H003` either way). Covering the key end-to-end would need a new fixture with refs like `P-2` and `P-10`; `controller.test.js:188` covers the attribute value meanwhile.

`aria-sort` toggling (**AC8/AC9**) is the MoJ component's own behaviour — the ACs say so themselves — and is witnessed by real clicks in `hedgerows-baseline.spec.js` (the habitat-list witness was deleted with BMD-1043). The attributes this page emits are asserted in `baseline-habitat-grid.test.js:27,55`. A second real-click witness here would test MoJ's library rather than our wiring. Manual evidence for both directions on this page was captured under BMD-857's `/validate-ac-manual` run. The one real click on this grid is BMD-1206's **Retained** sort in `baseline-outcome-columns.spec.js`. It proves the outcome cells' sort values, which this page's own `outcomeFor` produces, not MoJ's toggling.

---

## Deferred elements

| Element                               | Current state                                                                                                      | Marker          |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------- |
| "View trading rules"                  | inert `<span>` in the Trading Rules tile — still no link                                                           | `[PLANNED]`     |
| Trading rules status                  | **`Met` / `Not met` tag** in the Trading Rules tile under "Area habitat results" (BMD-1008, PR#317)                | `[IMPLEMENTED]` |
| "View on-site area post intervention" | link to [`area-post-intervention`](area-post-intervention.flow.md) once post-intervention exists (BMD-858, PR#350) | `[IMPLEMENTED]` |
| Hedgerow / watercourse baseline pages | shipped by BMD-859/861 — see [`hedgerows-baseline.flow.md`](hedgerows-baseline.flow.md)                            | `[IMPLEMENTED]` |
