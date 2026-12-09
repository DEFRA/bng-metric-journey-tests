# Watercourses Baseline User Flow

## Overview

The user drills one level below the [watercourses summary](watercourses-summary.flow.md) to see every baseline watercourse in one sortable table, with a totals row, and clicks any row's Ref to open that feature's [habitat details](../habitat-details/habitat-details.flow.md) page. It replaces the watercourse half of the deprecated Habitat List page.

Added by **BMD-861** (frontend PR#258, 2026-09-02), with the missing summary-page link added by **PR#266** (2026-09-04). Its hedgerow twin `/hedgerows-baseline` ([BMD-859](hedgerows-baseline.flow.md)) shipped in the same two PRs and is the same shape — both are built by `createLinearHabitatBaselineController`, which differs from the [area habitats baseline](area-baseline.flow.md) only in swapping hectares for kilometres.

Each page still passes its **own** habitat key (`watercourses`) and unit field (`watercoursesTotal`), so a witness for the hedgerow page is not a witness for this one.

## Steps

### Step 1 — View the watercourses baseline `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/watercourses-baseline-summary`
  - **Legacy route:** `GET /projects/{id}/watercourses-baseline` declared by `watercoursesBaselineLegacy` (`watercourses-baseline/index.js`) returns a **301** to `/projects/{id}/watercourses-baseline-summary` (`WATERCOURSES_BASELINE_PATH`; the page moved there in BMD-862, frontend PR#285, 2026-09-15). It exists for pre-BMD-862 links and is marked "Remove after the agreed migration window"; it renders nothing itself.
- **Template:** `src/server/common/templates/habitat-baseline-page.njk` (extends `common/templates/unit-type-page.njk`) — shared by all three baseline pages
- **Auth required:** Yes — active session + an **approved (status 3)** `bng completer` role (`requireBngCompleterRole` pre-method)
- **Backend endpoint:** `GET /projects/{id}` (via `fetchProjectOrThrow`)
- **Description:** Renders the full baseline feature table for watercourses.

  **Left navigation** — as [`hedgerows-baseline.flow.md`](hedgerows-baseline.flow.md) Step 1, except the current item is the **Baseline** child nested under **Watercourses**. `withBaselineChild` expands whichever section owns the current href, so Area habitats and Hedgerows render collapsed here while Watercourses keeps its link to `/projects/{id}/watercourses-summary` and its child renders as `<strong aria-current="page">Baseline</strong>`. Once a post-intervention file exists, "Post intervention" and "Trading rules" (BMD-1031, → `/watercourses-trading-summary`) follow it; before that Baseline is the only child.

  **Both linear nav items are conditional**, on `projectHasHabitatData(project, '<key>')` — an OR across baseline and post-intervention. BMD-861's AC3 lists **Hedgerows** unconditionally, but the implementation gates it exactly as it gates Watercourses (BMD-898's rule): on a project with no hedgerows in either document, this page renders with a three-item nav. The conditional on **Watercourses** cannot be witnessed negatively here — a project with no watercourses has no meaningful watercourses baseline to open.

  **Heading** — project name caption, `<h1>Baseline for watercourses</h1>`, and the "Upload file" button with `returnUrl` pointing back here. Note this page keeps the unit-type label in its H1, where the watercourses **summary** page diverged to "Watercourse habitats" in PR#271.

  **Results** — `<h2>Watercourses results</h2>` followed by an `appUnitTypeSummary` carrying the same five tiles as the project summary's Watercourses section and the watercourses summary's Results section. As on every drill-down there is **no section `<h2>`** (no `headingHref`), so the section carries `aria-label="Watercourses"`.

  The baseline tile has **no action line at all** — `baselineAction: null` in the shared controller, because the link would point at the page the user is already on. This is BMD-861's AC5 as amended on 2026-09-04. Note the tile is `aria-label="Watercourses"` while the details pane below is `aria-label="Watercourses details"`, so a region locator must match **exactly** or it resolves to both.

  **Details** — `<h2>Watercourses details</h2>` and a table inside `<div class="moj-scrollable-pane" role="region" aria-label="Watercourses details" tabindex="0">`, marked `data-module="moj-sortable-table"`. **Eleven** columns, in order:

  | #   | Column                 | Contents                                                                                                                                                                                                                                                                              |
  | --- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | 1   | Ref                    | `feature.ref` trimmed, falling back to `feature.featureId`; **linked** to the habitat details page when `featureId` is present                                                                                                                                                        |
  | 2   | Status                 | `feature.status` as a GOV.UK tag — `Complete` grey, `Incomplete` blue; blank when unset. Shared `STATUS_COLUMN` — see [`area-baseline.flow.md`](area-baseline.flow.md) (BMD-1101)                                                                                                     |
  | 3   | Units                  | numeric — `formatHabitatUnits` (2dp, capped at 7 s.f.)                                                                                                                                                                                                                                |
  | 4   | Size                   | numeric — `formatLengthKmDisplay` (metres → km, 7 s.f., `km` suffix, no space)                                                                                                                                                                                                        |
  | 5   | Habitat type           | `feature.type` — the watercourse type, e.g. Canals, Ditches, Culvert                                                                                                                                                                                                                  |
  | 6   | Distinctiveness        | `"{label} ({score})"`, or the bare label when the score is non-finite                                                                                                                                                                                                                 |
  | 7   | Condition              | `"{label} ({score})"`, same rule                                                                                                                                                                                                                                                      |
  | 8   | Strategic significance | **always `Low (1)`** — hardcoded                                                                                                                                                                                                                                                      |
  | 9   | Retained               | numeric — `"{units} ({size})"` from `postIntervention.baselineOutcomes` (BMD-1206), units as the Units column, size as the Size column (`km` suffix); `data-sort-value` is the units. `No data` when the habitat has no saved figures (no post-intervention data, or a legacy upload) |
  | 10  | Enhanced               | numeric — the same, for what its Enhanced post-intervention habitats enhance                                                                                                                                                                                                          |
  | 11  | Lost                   | numeric — the same, for what it loses: its size less that retained and enhanced. The three always add up to its size and units                                                                                                                                                        |

  **No "Broad habitat" column.** AC6 lists one, but the field does not apply to watercourses — confirmed on the ticket (Colin Gray, 2026-09-02). `buildColumns` inserts it only for callers that pass it as an `extraColumn`, which the area page does and the two linear pages do not. The column headings also render in GOV.UK sentence case ("Habitat type", "Strategic significance") rather than the AC's title case.

  **Strategic significance is fixed.** Per BMD-315 AC9 the value is pinned to `Low (1)` for MVS: the engine hardcodes the baseline multiplier to 1, so the category actually uploaded must not be shown against these units.

  **Row source and ordering.** `project.baseline.watercourses` only. Sorted server-side by Ref with `localeCompare(…, { numeric: true })`.

  **Sort keys.** Every Ref cell carries `data-sort-value` with each run of digits zero-padded to 10 characters (`refSortValue`); Units and Size cells carry their raw numeric value. These are what MoJ's SortableTable re-orders on, so they — not the rendered text — decide what a column click produces.

  **Totals row.** A `<tfoot>` row, all cells `govuk-!-font-weight-bold`: Ref reads `Total`, Units carries the summed value through `formatHabitatUnits`, and Size the summed metres through `formatBaselineTotalLengthSize` (**10** s.f., against the rows' 7). The remaining eight columns (Status, Retained, Enhanced and Lost included) are empty. `sumFinite` skips non-finite entries, so a feature with no units still lists but does not count — see "Rows with no calculable units" below, which is not a hypothetical for watercourses.

- **Trading rules status (BMD-1002, frontend PR#327) `[IMPLEMENTED]`:** the Results section's Trading Rules tile carries the watercourse `Met` / `Not met` tag — `tradingRulesStatus: watercourseTradingRulesStatus` in this page's config for `createLinearHabitatBaselineController`. Per-page config, so a witness on another page does not cover a mis-wiring here.
- **Validation:** `id` path param must be a valid uuidv4 (Joi); invalid → Hapi 400
- **On success:** Renders `common/templates/habitat-baseline-page` with page title "Baseline for watercourses - {serviceName}"
- **On error:** As [`area-baseline.flow.md`](area-baseline.flow.md) Step 1 — no-baseline redirect, 404, 502, session-expired

#### Rows with no calculable units

The engine cannot score every combination the import accepts. `bng-metric-engine/src/reference/watercourse-condition-scores.json` marks **every Culvert condition except Poor** as `"Not Possible"`, so a Culvert recorded as Good, Fairly Good, Moderate or Fairly Poor persists with no `units`, no `distinctivenessScore` and no `conditionScore`. On this page such a row renders with:

- an **empty Units cell** and an **empty Distinctiveness cell**, and
- a **Condition label with no multiplier** — "Good", not "Good (3)"

and is skipped by `sumFinite`, so the totals row and the tile above still agree with each other. `Baseline - all unit and intervention types.gpkg` carries two of these (R001 and R008, both Culvert/Good), which is why the grid assertions in the journey spec run against `Baseline - no hedgerows.gpkg` instead — BMD-861's ACs are all written under a precondition that units were calculated for every watercourse. Whether the import should reject the combination is an open question for the service team, raised from the BMD-861 evidence run on 2026-09-07.

#### Missing or unrecognised encroachment — BMD-1059

Since backend PR#476 (2026-10-13), a watercourse whose Watercourse or Riparian encroachment is blank, missing or not a recognised label is saved with that field **null**. It no longer means "no encroachment, ×1". The engine cannot price it, so the feature is **Incomplete**, and its previously stored units are cleared before the project totals are recalculated. In this grid such a row renders like the Culvert rows above: an empty Units cell, and it is left out of the totals. The same applies to an existing project when it is re-enriched, for example by a Post intervention resync after a baseline edit. An unrecognised habitat type is also saved as null, and that clears its condition and both encroachments. The backend covers the rule in `normalise-imported-attributes.test.js` and, from a real file, in `import-attributes.test.js`. Since BMD-1175 (backend PR#615, 2026-11-11) an unrecognised label is refused at upload with `VALUE_NOT_ALLOWED`, so only a blank one reaches the import. The journey witness is `watercourses-baseline.spec.js`, "Watercourses baseline — blank encroachment on import". It uploads `Baseline - blank riparian encroachment.gpkg` (R002 riparian emptied, built by `fixture-mutations.py`; it was `Severe/Severe` before BMD-1175) and checks four things: R002 has a blank Units cell and an `Incomplete` Status (BMD-1101) while R001 and R003 are `Complete`, the totals row sums only R001 and R003, and R002's details page shows an empty Riparian encroachment select while keeping its valid watercourse encroachment, "Major".

---

### Step 2 — Redirect a project with no baseline to the project summary `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/watercourses-baseline-summary` (the guard branch)
- **Template:** None (302)
- **Auth required:** Yes — as Step 1
- **Backend endpoint:** `GET /projects/{id}`
- **Description:** `hasBaselineData(project)` false → redirect before rendering. As on the watercourses summary, the guard is on **any** baseline, not on watercourse data specifically — a project with an area-only baseline renders this page with an empty grid rather than redirecting.
- **Validation:** As Step 1
- **On success:** 302 to `/projects/{id}/project-summary` (BMD-1043, frontend PR#352; it was the task list `/add-project-details/{id}`, now removed)
- **On error:** As Step 1

---

### Step 3 — Open a watercourse's habitat details from the Ref column `[IMPLEMENTED]`

- **Route:** `GET /baseline-habitat-details?featureId={featureId}&projectId={id}`
- **Template:** See [`../habitat-details/habitat-details.flow.md`](../habitat-details/habitat-details.flow.md)
- **Auth required:** Yes — as Step 1
- **Backend endpoint:** `GET /projects/{projectId}/features/{featureId}`, which resolves the feature's type — a watercourse returns `{ type: 'watercourse', feature }` and the details page heads itself "Watercourse {ref}" (`baseline-habitat-details/strategies/watercourse.js`, `headingPrefix`) rather than "Habitat {ref}"
- **Description:** Each Ref cell links via `habitatDetailsHref` (`featureId` and `projectId` as `URLSearchParams`). A feature with **no `featureId`** renders its Ref as plain text — still listed, still counted in the totals.
- **Validation:** See the habitat-details flow
- **On success:** Renders the baseline habitat details page for that watercourse
- **On error:** See the habitat-details flow

---

## Entry points

| From                                                           | Href                                           | When                                                                          |
| -------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------- |
| Watercourses summary — nav Baseline child                      | `/projects/{id}/watercourses-baseline-summary` | always (the child renders whenever Watercourses is the current section)       |
| Watercourses summary — "View on-site watercourses baseline"    | `/projects/{id}/watercourses-baseline-summary` | always — **added by PR#266**; the tile was inert before it                    |
| Project summary — Watercourses section baseline tile           | `/projects/{id}/watercourses-baseline-summary` | only when the Watercourses section renders, i.e. the project has watercourses |
| Any unit-type page nav — Watercourses, then its Baseline child | `/projects/{id}/watercourses-baseline-summary` | two clicks; the child expands only once Watercourses is current               |

There is **no back link**; the left navigation is the only way up.

---

## Journey coverage

Added 2026-09-07 for the BMD-861 AC sweep — `test/specs/project-management/watercourses-baseline.spec.js` (8 tests since BMD-1002, domain tag `@project-management`).

`watercourses-baseline/controller.test.js` covers this page through the shared `registerLinearBaselinePageTests` suite (13 tests), all with `wreck` mocked and two hand-built features. The journey tests cover only what that cannot reach:

| Test                                                                      | AC                     | Why it needs a browser and real data                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grid renders real watercourses                                            | 6, 7, BMD-1101 AC1/AC2 | nothing else asserts that a really-imported watercourse carries `ref`, `sizeMetres`, `distinctiveness` and `condition` — the backend checks only that `units` is a number. Also asserts the headings (Status after Ref; Retained, Enhanced and Lost last), every row `Complete` from upload, and, on this baseline-only project, `No data` in every Retained, Enhanced and Lost cell with blank totals (BMD-1206 AC4)                                                                                                                                                                                                                                                       |
| Totals row agrees with the unit aggregate                                 | 6, BMD-1101 AC4        | the totals row is summed **server-side from the rendered features**; the tile above comes from the backend's persisted `watercoursesTotal`. Two independent paths, compared nowhere else                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Caption, tiles and upload action                                          | 4, 5, 11               | this page's own `returnUrl`, and that the five tiles render from a real project with no baseline action line                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Left navigation                                                           | 3, 12                  | the only shape where the current item is a nested child under **Watercourses**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Ref clickthrough                                                          | 10                     | `baseline.watercourses` is a third backend collection, resolved by its own branch of the features endpoint and its own details-page strategy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Entry from the watercourses summary                                       | 1                      | both hrefs were asserted but neither was ever followed; the results-section link did not exist before PR#266                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Entry from the project summary                                            | 2                      | `project-summary.spec.js:986` asserts the href and stops there                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Trading summary links (BMD-1031)                                          | —                      | per-page config (`tradingSummaryPath` for `createLinearHabitatBaselineController`); asserted unlinked on the baseline-only project and linked on the target-met project                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| (baseline-outcome-columns.spec.js) Retained, Enhanced and Lost (BMD-1206) | BMD-1206 AC3, AC5, AC6 | after a real combined upload of `default-site.gpkg` (service-template run only), every row shows `{units} ({size}km)` and its three units add up to Units within 0.015 (R002, which no post-intervention habitat names, is lost in full), and the totals row is blank in the three columns. Clicking **Lost** sorts the rows by its units, ascending then descending. Each page passes its own `outcomeFor` to the shared grid builder, so the sort values are proved per page. The frontend's tests (`baseline-habitat-grid.test.js:217,232`) feed mocked outcomes; the backend's `service-template-lineage-outcomes.test.js:92` proves the figures but never renders them |
| Trading rules status (BMD-1002)                                           | —                      | per-page config; asserted on a project whose area verdict differs (area Not met, watercourses Met)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Both projects come from `@utils/summary-projects.js` (`getAllUnitTypesProject`, `getBaselineOnlyProject`) and are already built by other specs in the same module-scope cache, so this file costs **no upload of its own** in CI.

**Deliberately not covered.** Three things, each with a named witness elsewhere:

- **`aria-sort` toggling and the resulting row order (AC8, AC9).** MoJ component behaviour — the ACs themselves say "default component behaviour" — witnessed by real clicks in `hedgerows-baseline.spec.js` (the habitat-list witness was deleted with BMD-1043). Its Units sort test ("clicking a column heading re-orders the rows by that column") asserts the row order for the existing columns, whose sort cells are not parameterised per page: it drives the **same** builder and the same columns, and only the rows differ. The one real click on this grid is BMD-1206's **Lost** sort in `baseline-outcome-columns.spec.js`. It proves the sort values of the Retained, Enhanced and Lost cells, which come from this page's own `outcomeFor`, not MoJ's toggling.
- **The details pane overflowing horizontally (AC6's last bullet, and BMD-1206 AC3's scrollbar bullet).** `hedgerows-baseline.spec.js` ("the details table sits in a pane that overflows horizontally") measures it on the same pane with the same columns, Retained, Enhanced and Lost included.
- **Following the four left-nav links (AC12).** Each link is clicked once elsewhere through the same shared builder (see **Nav click witnesses** in [`area-summary.flow.md`](area-summary.flow.md)); what this page needs to prove is that it **emits** them, which a fixture without hedgerows could not.

---

## Deferred elements

| Element                          | Current state                                | Marker      |
| -------------------------------- | -------------------------------------------- | ----------- |
| "View on-site post intervention" | inert `<span>` once post-intervention exists | `[PLANNED]` |

"View watercourses trading rules" is no longer deferred: **BMD-1031** (frontend PR#340, titled BMD-1026, merged 2026-09-30) made the Trading Rules tile link to [`/projects/{id}/watercourses-trading-summary`](watercourses-summary.flow.md) once a post-intervention file exists, and added a "Trading rules" child under Watercourses in the left navigation on the same condition. Before that upload the tile keeps the inert "View trading rules" text and the nav child does not render. `[IMPLEMENTED]`
