# Project Summary User Flow

## Overview

After uploading a baseline file — or by clicking the project name on the dashboard — the user lands on the project summary: a single page showing, for each habitat type the project actually has data for (area habitats, hedgerows, watercourses), the on-site baseline units, the post-intervention units, the net unit change and the net percentage change against target. It is the landing page for **any project that has a baseline**, with or without post-intervention data.

Added by **BMD-870** (frontend PR#219, 2026-08-14), which built the baseline-only variant. **BMD-852** (PR#227, 2026-08-18) added the post-intervention variant and widened the guard so a project carrying both documents renders here instead of being redirected to the task list. BMD-870 states the page **replaces the project task list (`/add-project-details/{id}`) and the summary section of the baseline habitat list**. **BMD-1043** (frontend PR#352, 2026-10-06) completed that: it removed the task list and both habitat lists, made the summary render for a project with **no** baseline, and pointed every dashboard row and every successful upload — baseline and post-intervention — here. **BMD-1076** (frontend PR#396, 2026-10-16) reversed the no-baseline part: a project with no baseline is now redirected to the upload-type page (Step 2), so the summary again only ever renders for a project that has a baseline.

**Further tickets have since changed this page** — check the [Deferred elements](#deferred-elements) and [Known deviations](#known-deviations-from-the-design) sections before trusting any older assertion about it:

| Ticket          | PR   | Date       | Effect on this page                                                                                                                                             |
| --------------- | ---- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **BMD-854**     | #237 | 2026-08-25 | Nav items, section headings and the area baseline tile became links; empty sections now hidden                                                                  |
| **BMD-897**     | #238 | 2026-08-25 | Post-intervention-only variant — `Not applicable`, no status tag, no baseline action                                                                            |
| **BMD-898**     | #233 | 2026-08-24 | Shared `buildUnitSummary` refactor behind the above; owns the ACs for the suppressed state                                                                      |
| **BMD-859/861** | #258 | 2026-09-02 | Hedgerow and watercourse baseline pages: their baseline tiles became links, and every unit type now expands a Baseline nav child on its own pages               |
| **BMD-1008**    | #317 | 2026-09-22 | The Trading Rules tile gained a `Met` / `Not met` status tag — **area habitats only**                                                                           |
| **BMD-1002**    | #327 | 2026-09-25 | The **Watercourses** Trading Rules tile gained the same tag, read from `tradingRuleStatuses.watercourses.overall`; hedgerows still have none                    |
| **BMD-1003**    | #362 | 2026-10-06 | The **Hedgerows** Trading Rules tile gained the same tag, read from `tradingRuleStatuses.hedgerows.overall` (backend PR#453)                                    |
| **BMD-1076**    | #396 | 2026-10-16 | A project with no baseline is redirected to `/upload-file` instead of rendering the upload prompt; the prompt and `hasBaseline` were removed                    |
| **BMD-849**     | #514 | 2026-11-19 | A "Project details" item in the left navigation, just before Reports, links to `/project-details/{id}` with `returnUrl`                                         |
| **BMD-849**     | #545 | 2026-11-23 | The "View project details" section at the foot of the page was removed (PO review); the nav item is the way in                                                  |
| **BMD-1141**    | #558 | 2026-11-27 | An "Actions" table above the unit-type sections, holding one row: "Download metric calculation spreadsheet", with a link for each format                        |
| **BMD-1111**    | #561 | 2026-11-30 | Rows above the download row for what is left to do: incomplete baseline habitats, incomplete Enhanced and Created habitats, incomplete project details (Step 4) |
| **BMD-1137**    | #575 | 2026-12-02 | A "Flags" item in the left navigation, after the unit types and before Project details, once the project has a baseline ([`flags.flow.md`](flags.flow.md))      |
| **BMD-1202**    | #576 | 2026-12-02 | An Actions row `{n} flag(s) to review` → "View flags", after the incomplete-habitat rows and before the project details row (Step 4)                            |
| **BMD-1179**    | #590 | 2026-12-04 | The "Flags" nav item moved to between Summary and Area habitats, and shows only when the project has at least one flag                                          |
| **BMD-1229**    | #609 | 2026-12-10 | An Actions row for each Enhanced watercourse with a watercourse enhancement unit loss error (BMD-1073, backend PR#777), before every other row (Step 4)         |
| **BMD-1252**    | #635 | —          | A "Site details" section at the foot of the page: the Biodiversity Net Gain target percentage and the red line boundary area (Step 1)                           |

BMD-849 did not make the "View project details" section a link: the left navigation's
"Project details" item replaced it, and PR#545 removed the section.
The "View trading rules" clickthrough did not ship with BMD-1008 (status tag only); it
landed per unit type in BMD-1025 (area), BMD-1026 (watercourses) and BMD-1027 (hedgerows).
The tile now holds both.

**Two `Met` / `Not met` tags now live in the same section.** The net-percentage tile has
carried one since BMD-870/852; BMD-1008 added a second in the Trading Rules tile. They are
different verdicts — one is the 10% net-gain threshold, the other the trading rules — and
they disagree routinely. A section-scoped locator matching the tag _text_ resolves to both
and fails Playwright's strict mode; scope to the tile. See
[`project-summary.page.js`](../../pages/project-summary.page.js) `statusTag` /
`tradingRulesTag`.

The status is the site-wide `overall` verdict. The per-band `medium` / `low` values ride on
the API response and are rendered **nowhere** — do not expect to assert them from a browser.

## Steps

### Step 1 — View project summary `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/project-summary`
- **Template:** `src/server/project-summary/index.njk`
- **Auth required:** Yes — active session + an **approved (status 3)** `bng completer` role (`requireBngCompleterRole` pre-method; redirects to `/auth/forbidden` otherwise)
- **Backend endpoint:** `GET /projects/{id}` (via `fetchProject` in `src/server/common/services/projects.js`)
- **Description:** Renders the summary for a project that has a baseline and no post-intervention data. Layout is a wide container (`app-width-container--wide`) split into a left navigation column and a main column.

  **Left navigation** — `<nav aria-label="Project summary">`, built by `buildUnitTypeNavigation` (`src/server/common/helpers/unit-type-navigation.js`). **Changed by BMD-854**: the items are now real links, and the list is **conditional rather than a fixed four**:

  | Item            | When present                                                                                                                                                                          |
  | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Summary         | always — current here, so rendered `<strong aria-current="page">` with no `href`                                                                                                      |
  | Flags           | only when the project has at least one flag (`countOrangeFlags > 0`) — links to `/projects/{id}/flags` (BMD-1137, frontend PR#575; moved here and gated on flags by BMD-1179, PR#590) |
  | Area habitats   | always — links to `/projects/{id}/area-summary`                                                                                                                                       |
  | Hedgerows       | only when `projectHasHabitatData(project, 'hedgerows')`                                                                                                                               |
  | Watercourses    | only when `projectHasHabitatData(project, 'watercourses')`                                                                                                                            |
  | Project details | always — links to `/project-details/{id}?returnUrl=…` (BMD-849, frontend PR#514), always last                                                                                         |

  So the nav carries **three to six items** (Flags only when something is flagged; this page only renders with a baseline, so that is the only condition here). **BMD-984** added a **Reports** item, always last, which **BMD-1141** took out with its page: the metric spreadsheet is downloaded from this page's Actions table, and the site report PDF has no link. See [`project-reports.flow.md`](project-reports.flow.md).

  On this page every unit type renders collapsed — `withBaselineChild` attaches the **Baseline** child only to the section whose own summary or baseline page is current, and none of them is current here.

  **Heading** — project name as a `govuk-caption-l`, `<h1>Summary</h1>`, and a GOV.UK **"Upload file"** button aligned to the right.

  **One to three unit-type sections** (see the visibility rule under [Known deviations](#known-deviations-from-the-design)), each an `appUnitTypeSummary` (`src/server/common/components/unit-type-summary/macro.njk`) rendered as `<section aria-labelledby="{id}-heading">` with an `<h2 id="{id}-heading">`. Ids and labels: `area-habitats` / "Area habitats", `hedgerows` / "Hedgerows", `watercourses` / "Watercourses".

  **BMD-854 made the headings links.** Each `<h2>` now contains an `<a class="govuk-link">` to that unit type's drill-down page. The heading is driven by `headingHref`, and **the macro renders no `<h2>` at all when `headingHref` is absent** — falling back to `aria-label="{label}"` on the section instead of `aria-labelledby`. The project summary always supplies one; the drill-down pages never do. A locator that finds a unit-type section by its `<h2>` works here and finds nothing on `area-summary`, `area-baseline` or `hedgerows-summary`.

  Each section contains five tiles:

  Three tiles are the same in both variants:

  | Tile                                        | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
  | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Trading Rules                               | **area habitats:** `Met` (green) / `Not met` (red) tag above the "View area trading rules" link (BMD-1008/1025); **watercourses:** the same tag above the "View watercourses trading rules" link (BMD-1002/1026) — none when the verdict is null (post-intervention-only watercourses); **hedgerows:** the same tag above the "View hedgerows trading rules" link (BMD-1003/1027) — Not met with no post-intervention file, none when hedgerows exist only post-intervention |
  | On-site baseline — **area habitats**        | `{units} units` + **link** "View on-site **area** baseline" → `/projects/{id}/area-baseline` (BMD-857)                                                                                                                                                                                                                                                                                                                                                                       |
  | On-site baseline — hedgerows / watercourses | `{units} units` + **link** "View on-site **hedgerows/watercourses** baseline" (BMD-859/861)                                                                                                                                                                                                                                                                                                                                                                                  |

  Every baseline tile here is a link since **BMD-859/861** (frontend PR#258, 2026-09-02), each naming its own unit type: "View on-site **area** baseline", "View on-site **hedgerows** baseline", "View on-site **watercourses** baseline". `buildUnitSummary` takes a `baselineAction`; the project summary now passes one per unit type, pointing at `/projects/{id}/{area|hedgerows|watercourses}-baseline`. The drill-down pages still pass none, so their own tiles stay inert.

  The other three depend on whether `project.postIntervention` exists (**BMD-852**):

  | Tile                                | Baseline only                                                                                       | Baseline **and** post-intervention                                                                                       |
  | ----------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
  | Total on-site net percentage change | `-100.00%` when baseline units > 0, otherwise `N/A`                                                 | backend `*NetUnitChangePercentage`, 2dp + `%`; `N/A` when non-finite                                                     |
  | (status tag)                        | red `Not met` when baseline units > 0; **no tag at all** when 0                                     | green `Met` when the percentage ≥ **10**, else red `Not met`; **no tag** when `N/A`                                      |
  | On-site post intervention           | heading `On-site post intervention`; `0.00 units`; **link** "Upload on-site post intervention file" | heading `On-site post-intervention` (**hyphenated**); backend units or `N/A`; action varies **by unit type** — see below |
  | Total on-site net unit change       | `{-baseline units} units`                                                                           | backend `*NetUnitChange` formatted as `{n} units`, or `N/A` when non-finite                                              |

  **The post-intervention action is no longer uniform.** Since **BMD-860** (frontend PR#278, 2026-09-11) the **Hedgerows** section renders a **link** "View on-site hedgerows post intervention" to [`/hedgerows-post-intervention`](hedgerows-post-intervention.flow.md), while Area habitats and Watercourses keep the inert "View on-site post intervention" text — their post-intervention pages are separate, unshipped stories. `buildProjectUnitTypes` passes `interventionAction` for hedgerows only; the other two pass `undefined`, which `resolveInterventionAction` maps to the shared inert default. A test that loops over all three unit types asserting one shape will fail on hedgerows, which is exactly what happened to `project-summary.spec.js` when PR#278 merged. **Watercourses** followed with BMD-862 (PR#285, "View on-site watercourses post intervention") and **Area habitats** with BMD-858 (PR#350, 2026-10-02, "View on-site area post intervention" → [`/area-post-intervention`](area-post-intervention.flow.md)), so all three tiles now link and the inert default is unused here.

  The green `Met` state and the 10% target (`NET_GAIN_TARGET_PERCENTAGE`) are new in BMD-852 — before it, red `Not met` was the only reachable tag.

  **Site details** (BMD-1252) — a last `<section aria-labelledby="site-details-heading">` below the unit-type sections (`appSiteDetails`, `src/server/common/components/site-details/macro.njk`), always rendered. Its `<h2>Site details</h2>` is plain text, not a link. Two tiles, built by `buildSiteDetails` (`project-summary/site-details.js`):

  | Tile label                              | Value                                                                                                                                             |
  | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Biodiversity Net Gain target percentage | `10%` — the fixed `NET_GAIN_TARGET_PERCENTAGE`, the same constant the Met / Not met tags compare against                                          |
  | Red line boundary area                  | `baseline.habitatSizes.site.totalSquareMetres` as `formatSummaryAreaSize` (2 dp + `ha`, no space), or `N/A` when the baseline has no stored sizes |

  The area is the sum of the baseline's habitat parcels, without individual trees and vertical area habitats; the backend refuses an upload whose parcels do not fill the red line, so it stands for the red line's area. It replaces the "Site Area" tile BMD-1252 removed from the [area post-intervention page](area-post-intervention.flow.md), which read the post-intervention document's figure. Both uploads write it: a baseline upload sizes its own layers, and a baseline + post intervention upload sizes its Baseline tables separately (backend `save-upload-for-project.js`, `baselineHabitatSizes`), so a project built either way shows the same area for the same site.

  **Threshold detail.** The comparison is made against the _rounded_ 2dp string, not the raw value, so a percentage of 9.999 formats to `10.00%` and renders `Met` even though it is below 10 (frontend `percentageSummary`). Worth confirming with the PO: the AC wording says "≥ 10%".

  **Fixtures that reach each state** (BNG Service template files in `test/example-files/service-template/`, each uploaded at the baseline + post-intervention upload; journey checks in `project-summary.spec.js` › _Project summary — net gain meets the target_ and _— post-intervention variant_):

  | State                                  | Fixture                             | Observed                                                                   |
  | -------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------- |
  | Green `Met` — areas                    | `trading-all-met.gpkg`              | area habitats above 10%                                                    |
  | Green `Met` — hedgerows + watercourses | `trading-all-met.gpkg`              | both linear types above 10%                                                |
  | Red `Not met` from a **gain**          | `watercourse-enhanced-shorter.gpkg` | watercourses gain 2.7% — pins the target at 10, not 0                      |
  | Red `Not met` from a loss              | `default-site.gpkg`                 | area habitats and watercourses negative (its hedgerows gain 13.95%, `Met`) |

- **Post-intervention-only habitats (BMD-897, PR#238, 2026-08-25) `[IMPLEMENTED]`:** a unit type can appear in the post-intervention document with nothing in the baseline — a hedgerow created by the intervention, say. `hasPostInterventionOnlyHabitat(project, type)` detects it (empty/absent in `baseline`, non-empty in `postIntervention`), and that section renders a **fourth variant**, distinct from both the baseline-only and the both-documents cases above:

  | Element                   | Standard section                                                                      | Post-intervention-only                                                                                                  |
  | ------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
  | Net percentage change     | formatted percentage                                                                  | **`Not applicable`** — the literal string                                                                               |
  | Status tag                | green `Met` / red `Not met`                                                           | **no tag rendered at all**                                                                                              |
  | Baseline tile action      | link or inert text                                                                    | **`null` — the action `<p>` is not rendered**                                                                           |
  | Post-intervention heading | "On-site post-**intervention**" (hyphenated)                                          | "On-site post intervention" (**unhyphenated**)                                                                          |
  | Post-intervention action  | the unit type's link "View on-site {area\|hedgerows\|watercourses} post intervention" | the **same** View link — it was "Upload on-site post intervention file" until BMD-919/921 (frontend PR#353, 2026-10-02) |

  There is no baseline to divide by, so a percentage would be meaningless — hence `Not applicable` rather than `N/A` or `-100.00%`. Both the missing tag and the missing baseline action are absences: assert them with a count or a non-visibility check, not by looking for different text.

  This variant applies to hedgerows and watercourses; area habitats always has a baseline when the page renders at all, since the no-baseline case redirects at Step 2. `buildProjectSummary` calls `hasPostInterventionOnlyHabitat` **once per unit type**, each with its own habitat-type string, so a witness for one linear type does not cover the other's call site.

  **Fixtures that reach this variant.** The one file holds both stages, so the linear type must be absent from its baseline tables and present in its post-intervention ones, every feature of it **Created**.

  | Unit type    | Fixture                          |
  | ------------ | -------------------------------- |
  | Hedgerows    | `thirty-plus.gpkg`               |
  | Watercourses | `watercourses-created-only.gpkg` |

  **BMD-897** (2026-08-25) is the ticket that states this variant as acceptance criteria — one AC per linear unit type, each enumerating all five tiles. Validated against the shipped page on 2026-09-02: both pass. Two questions the ACs raise are flagged "CONFIRM WITH UCD" and remain open — whether "View trading rules" should appear at all when no trading is possible, and whether the trading-rules status should read something rather than nothing.

  The Watercourses section (or the last unit-type section shown) is the last thing on the page. The closing **"View project details"** section (`<h2>View project details</h2>` and "View and amend your project details, including project name and target percentage", never a link) and its `app-project-summary__actions` wrapper were removed by BMD-849 (frontend PR#545, 2026-11-23) after the PO review. The left navigation's "Project details" item is the way in. The last section's bottom border now sits alone above the footer.

  There is **no back link** on this page.

- **Unit sourcing and formatting:** baseline figures come from `project.baseline.units` (backend `src/utilities/features/feature-set-units.js`). Area habitats = `habitatsTotal + treesTotal`; hedgerows = `hedgerowsTotal`; watercourses = `watercoursesTotal`. A missing or non-finite value normalises to `0`. Formatting is `Number(value.toPrecision(15)).toFixed(2)` — always two decimal places, with a guard that renders `0.00` rather than `-0.00` (BMD-852 moved that guard to a string comparison, so it now also catches values like `-0.001`).

  **Baseline only:** post-intervention is fixed at `0.00`, so the net unit change is the negated baseline and the percentage is the hardcoded `-100.00%`.

  **With post-intervention (BMD-852):** the units, net unit change and net percentage all come from `project.postIntervention.units` — `habitatsNetUnitChange` / `habitatsNetUnitChangePercentage`, `hedgerowsNetUnitChange` / `hedgerowsNetUnitChangePercentage`, `watercoursesNetUnitChange` / `watercoursesNetUnitChangePercentage`, defined in backend `src/validation/project-shared-schemas.js:102-121`. The frontend computes none of them. Post-intervention area units are `habitatsTotal + treesTotal` as before, but render `N/A` rather than `0.00 units` when **both** are absent (`areaUnits(units, null)` + `formatOptionalUnits`).

- **Validation:** `id` path param must be a valid uuidv4 (Joi); invalid → Hapi 400
- **On success:** Renders `project-summary/index` with page title "Summary - {serviceName}"
- **On error:**
  - Project has **no baseline** → 302 to `/projects/{id}/upload-file?returnUrl=%2Fprojects%2F{id}%2Fproject-summary` (Step 2, BMD-1076)
  - Backend 404 → `Boom.notFound` → the global `error/index` page with heading `404` / "Page not found" and a 404 status
  - Backend unreachable (`fetchProject` resolves `null`) or any non-2xx / non-404 status → `Boom.badGateway` ("Failed to fetch project") → `error/index` with a 502
  - Dead, unrefreshable session → redirect to `/auth/session-expired` (handled in `catchAll`)

---

### Step 2 — Redirect a project with no baseline to the upload-type page `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/project-summary` (same route) → 302 to `/projects/{id}/upload-file?returnUrl=%2Fprojects%2F{id}%2Fproject-summary`
- **Template:** None — redirects before rendering
- **Auth required:** Yes — as Step 1
- **Backend endpoint:** `GET /projects/{id}`
- **Description:** `hasBaselineData(project)` (`src/server/common/helpers/project-state.js`) is `Boolean(project?.baseline)`. When it is false, `getController` returns `h.redirect(uploadFileHref(id))` before building the summary. `uploadFileHref` defaults the `returnUrl` to this page, so once an upload gives the project a baseline the user lands back here. On the upload-type page Back and Cancel go to `/manage-projects` rather than to the `returnUrl` while the project has no baseline — see [`../upload-file/choose-upload-type.flow.md`](../upload-file/choose-upload-type.flow.md) Step 1.

  **Changed by BMD-1076 (frontend PR#396, 2026-10-16).** BMD-1043 (PR#352) had made this branch render the summary with a single current "Summary" nav item and the line "Upload an on-site baseline file to see your biodiversity net gain results."; PR#396 removed that line, the `hasBaseline` view field and the single-item navigation. Before BMD-1043 this branch was a 302 to the project task list (`/add-project-details/{id}`), and before BMD-852 the guard also redirected a project carrying both documents.

- **Validation:** As Step 1
- **On success:** 302 to the upload-type page
- **On error:** As Step 1

> **Reachability note.** Every dashboard row links to the summary, so a newly created project lands on the upload-type page via this redirect. A baseline + post-intervention upload writes both documents from the one file, so a project with post-intervention data always has a baseline.

---

### Step 3 — Start an upload from the summary `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/upload-file?returnUrl=%2Fprojects%2F{id}%2Fproject-summary`
- **Template:** `src/server/upload-file/index.njk`
- **Auth required:** Yes — as Step 1
- **Backend endpoint:** None (selection page)
- **Description:** Both live links on the summary — the header **"Upload file"** button and the **"Upload on-site post intervention file"** link inside every unit-type section — resolve to the _same_ href, built by `uploadFileHref(projectId, '/projects/{id}/project-summary')`. It is the shared file-type selection page from BMD-850, so the user picks baseline or post-intervention there; the summary does not link straight to a type-specific upload form despite the post-intervention wording on the in-section link. The `returnUrl` means Back/Cancel on the selection page and the upload form return **here** (which is also their default since BMD-1043). This step only applies to a project with a baseline — for one with none, the selection page sends Back and Cancel to `/manage-projects` (BMD-1076).
- **Validation:** See [`../upload-file/choose-upload-type.flow.md`](../upload-file/choose-upload-type.flow.md)
- **On success:** Selection page behaviour is documented in [`../upload-file/choose-upload-type.flow.md`](../upload-file/choose-upload-type.flow.md)
- **On error:** As above

---

### Step 4 — Follow an Actions row to what is left to do `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/project-summary` (same route), then the row's link
- **Template:** `src/server/project-summary/index.njk`, rows built by `src/server/project-summary/action-rows.js`
- **Auth required:** Yes — as Step 1
- **Backend endpoint:** `GET /projects/{id}`
- **Description:** **BMD-1111 (frontend PR#561, 2026-11-30).** The Actions table (`<table>` captioned "Actions", BMD-1141) lists, above its download row, one row for each thing the user still has to do. Each row is a description and a link:

  | Row                                   | Shown when                                                                                                           | Link text                                                     | Link target                                                            |
  | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- |
  | Incomplete baseline habitats          | a baseline area habitat, hedgerow or watercourse has status `Incomplete` — one row per unit type                     | `View baseline {area habitats\|hedgerows\|watercourses} list` | `area-baseline`, `hedgerows-baseline`, `watercourses-baseline-summary` |
  | Incomplete post-intervention habitats | an Enhanced or Created habitat has status `Incomplete` — one row per intervention type and unit type, Enhanced first | `View {enhanced\|created} {…} list`                           | the unit type's post-intervention page, `#enhanced` or `#created`      |
  | Incomplete project details            | the project name, survey completer, survey date, applicant or local planning authority is blank                      | `View and update project details`                             | `/project-details/{id}?returnUrl=` this page                           |

  The description reads `{n} incomplete {baseline|enhanced|created} {area habitat|hedgerow habitat|watercourse habitat} record(s). (Entries may have been removed as part of the data validation process)`, with "record" for one and "records" otherwise. "Area habitats" counts parcels, vertical habitats and trees, as the area lists do, so **a row's count is the number of Incomplete tags on the list or tab its link opens**. A count of zero gives no row, and a Retained habitat never gives one. The `#enhanced` / `#created` fragment is what makes GOV.UK Tabs open the page on that tab; the default tab is the first one present, usually Retained.

  The project details row's description is `Complete your project details`, with no count.

  **Flags row (BMD-1202, frontend PR#576).** Between the post-intervention rows and the project details row: `{n} flag to review` / `{n} flags to review`, link `View flags` (`data-testid="action-flags"`) → `/projects/{id}/flags`. `n` counts **flags, not habitats** (`countOrangeFlags`) across every baseline habitat and every Created or Enhanced post-intervention one, so it equals the number of Flag lines on the [Flags page](flags.flow.md). No flags → no row. When flags are the only thing left to do (every habitat complete, project details saved), the Actions table still renders, holding just the flags row and the download row: there is no "No actions required." message, since the download row (BMD-1141) is always there. Journey witnesses: `flags.spec.js` › _entry points_ (plural count = Flag lines; singular `1 flag to review` from `watercourse-degraded-baseline.gpkg`) and › _no flags_ (exactly the project details and download rows); `project-summary.spec.js` › _actions still to do_ (position in the full row list, and the flags-only shape once the small site's details are saved).

  **Watercourse enhancement unit loss rows (BMD-1229, frontend PR#609).** Before every other row: one row for each Enhanced watercourse the backend saved with `enhancementUnitLoss: true` (BMD-1073, backend PR#777: its post-intervention units are less than the baseline units for the length it enhances), by habitat reference, ascending, reading the numbers in it as numbers (`compareFeatureRefs`, as the habitat grids sort). Description `1 invalid enhancement`, link `View habitat {ref}`, in UCD's final wording (frontend PR#612): every row reads alike, so its link names the watercourse → the watercourse's post-intervention habitat details page, whose error panel ("Invalid enhancement", frontend PR#610) shows the error ([post-intervention habitat details](../habitat-details/post-intervention-habitat-details.flow.md)). The error is not an incomplete status: the watercourse stays Complete, so it adds no incomplete row. Journey witness: `project-summary.spec.js` › _actions still to do_, on harness `watercourse-enhancement-unit-loss.gpkg` (R006 listed first and followed to its page; R004, which gains units, has no row); and `post-intervention-habitat-details.spec.js` › _watercourse enhancement unit loss_, where saves clear and raise R006's row and then raise R004's, so two rows show, R004 then R006; a last save leaves R006 Incomplete, so its row goes and R004's comes before the incomplete-habitat row. The file already holds R004 before R006, so no journey test can tell the sort from the project's own order: the frontend's `action-rows.test.js` sorts R10, R6 and R2. Sole witness that an upload saves the flag and the row renders from it: the frontend's `action-rows.test.js` and `controller.test.js` render a fabricated `enhancementUnitLoss: true`.

  The page does not itself stop baseline rows and post-intervention rows showing together: it counts what the project holds. BMD-1195 refuses a post-intervention file whose baseline has an incomplete area habitat, hedgerow or watercourse, which is what normally keeps them apart.

- **Validation:** As Step 1
- **On success:** The linked list or tab
- **On error:** As Step 1

> **Why this needs a journey test.** The frontend unit tests hand `action-rows.js` a fabricated project, so they cannot see whether the backend still saves `status: 'Incomplete'` and the retention category the rows count on, and nothing short of a browser shows whether the fragment selects the tab. Covered in `project-summary.spec.js`, "Project summary — actions still to do". The baseline rows use a project other specs already build. The post-intervention rows use `advance-delay-both-set-every-layer.gpkg`, built for that test alone: it is the one file giving a row for every intervention type and unit type, each counting one habitat, so every row's link and tab are followed. Since BMD-1207 (backend PR #778) the default site's R005 is saved with its blank advance and delay as 0 and is Complete, so the file no longer gives a second Incomplete Created watercourse, and no journey test reads the plural "records" wording: frontend `action-rows.test.js` covers it. The project details row, which reads the saved details and so is a separate thing to witness, builds its own, as its test saves.

> **Backend coverage proposal (not witnessed by any journey test).** A post-intervention **tree** or **vertical habitat** saved `Incomplete` counts in the area habitat rows (`collectAreaFeatures`, frontend `src/server/common/helpers/area-features.js`, which the area post-intervention grid shares). The counting is unit-tested against made-up projects (`action-rows.test.js:74,181`), and the backend's saving of the status is unit-tested (`import-upload-file.test.js:972`, `extract-post-intervention.test.js:1028`; vertical habitats only through an edit, `apply-feature-update.test.js:3001`), but nothing checks that a real upload's saved `trees[].status` / vertical `status` reaches the page: neither the Actions rows nor the area post-intervention grid shows an Incomplete tree or vertical habitat in any journey test. Where it should live: a backend integration test (`../bng-metric-backend/integration-tests/`) that uploads `tree-enhanced-significance-blank.gpkg` and `vertical-area-enhanced-significance-blank.gpkg` (harness `example-files/service-template/incomplete/`) and reads `status: 'Incomplete'` back from `GET /projects/{id}`. A journey test was considered for BMD-1111 and not written: two uploads for a contract the area grid's own coverage leaves open too.

---

### Step 5 — Download the metric calculation spreadsheet `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/metric.{format}`, `format` `xlsm` or `xlsx` (`src/server/project-metric/`)
- **Template:** None — the response is the workbook's bytes
- **Auth required:** Yes — session + approved `bng completer` role (`requireBngCompleterRole`)
- **Backend endpoint:** `GET /projects/{projectId}/metric.{format}` (backend `src/routes/metric-workbook.js`, BMD-1141 backend PR#703), via `fetchMetricWorkbook`
- **Description:** **BMD-1141 (frontend PR#558, 2026-11-27).** The last row of the Actions table, always present: "Download metric calculation spreadsheet", with two links — "Macro enabled (.xlsm)" (`data-testid="metric-xlsm-link"`) and "Macro disabled (.xlsx)" (`data-testid="metric-xlsx-link"`), each with the visually hidden suffix " metric calculation spreadsheet". No `download` attribute: the response's `content-disposition: attachment` saves the file, and an error shows as a page.

  The backend fills a copy of the Statutory Biodiversity Metric with the project's features. **The frontend names the file**, discarding the backend's generic `content-disposition`: `{project name}-metric-{YYYY-MM-DD}.{format}` (London date), the name with every character outside `[a-zA-Z0-9-_ ]` replaced by `-`, trimmed, cut to 80 characters, and `bng-site` when no letter or digit is left (`metricFilename`). Content types: `application/vnd.ms-excel.sheet.macroEnabled.12` (xlsm), `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` (xlsx). Nothing is sent until every byte has arrived, so a failed build never gives a partial file.

- **Validation:** `id` must be a uuidv4 and `format` one of `xlsm`, `xlsx` (Joi) — otherwise 400
- **On success:** `200` with the workbook as an attachment
- **On error:**
  - Project has **no baseline** → `Boom.notFound` → 404 page, without asking the backend (AC11)
  - Backend 404 (not visible to this user) → 404 page
  - Backend 503 with `Retry-After` → "Sorry, the service is busy" page
  - Backend unreachable, non-2xx or empty body → 502 page ("Failed to generate the metric workbook")

> **Why this needs a journey test.** `project-metric/controller.test.js` mocks the backend's bytes, and the backend's `integration-tests/metric-workbook.test.js` never goes through the frontend, so only a browser shows that a real workbook reaches the user under the frontend's filename.

---

## Entry points

| From                                | Href                             | When                                                                    |
| ----------------------------------- | -------------------------------- | ----------------------------------------------------------------------- |
| Project dashboard row link          | `/projects/{id}/project-summary` | always (BMD-1043; it was conditional on a baseline, else the task list) |
| Successful baseline upload          | `/projects/{id}/project-summary` | always — `successRoute` on the baseline upload type                     |
| Successful post-intervention upload | `/projects/{id}/project-summary` | always — `successRoute` on the post-intervention upload type (BMD-1043) |

**Dashboard (`GET /manage-projects`).** Since BMD-1043 (frontend PR#352) `projectsListController` maps every row to `/projects/{id}/project-summary` unconditionally. The BMD-870 / BMD-852 / BMD-933 condition (`project.has_baseline ?? hasBaselineData(project.project)`, else the task list) is gone. See [`project-dashboard.flow.md`](project-dashboard.flow.md) Step 1.

**Uploads.** Both `HABITAT_UPLOAD_TYPES.baseline` and (since BMD-1043) `HABITAT_UPLOAD_TYPES.postIntervention` carry `successRoute: 'project-summary'`, and neither has a `listRoute` any more. See [`../upload-baseline/upload-baseline-file.flow.md`](../upload-baseline/upload-baseline-file.flow.md) Step 5 and [`../upload-post-intervention/upload-post-intervention-file.flow.md`](../upload-post-intervention/upload-post-intervention-file.flow.md).

---

## Deferred elements

Out of scope for BMD-870 per the ticket. Four of the seven have since shipped — **BMD-854** (PR#237, 2026-08-25) built the drill-down pages and wired the navigation, **BMD-857** (PR#244) the area baseline page, **BMD-855/919** (PR#249) the hedgerows page, and **BMD-859/861** (PR#258, 2026-09-02) the hedgerow and watercourse baseline pages. Only submitting the metric remains, and it is not rendered.

| Element                                                          | Current state                                                                                                                                                                                                                                                                                                                      | Marker          |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| "Area Habitats" / "Hedgerows" / "Watercourses" nav               | **real links** — and conditional; see Step 1                                                                                                                                                                                                                                                                                       | `[IMPLEMENTED]` |
| Unit-type section headings                                       | **real links** to each drill-down page                                                                                                                                                                                                                                                                                             | `[IMPLEMENTED]` |
| "View on-site baseline" — **area habitats only**                 | **link** to `/projects/{id}/area-baseline`, text changed to "View on-site area baseline"                                                                                                                                                                                                                                           | `[IMPLEMENTED]` |
| "View on-site baseline" — hedgerows / watercourses               | **links** to `/projects/{id}/hedgerows-baseline` and `/watercourses-baseline-summary` (BMD-859/861)                                                                                                                                                                                                                                | `[IMPLEMENTED]` |
| Trading Rules tile link — per unit type                          | **links** once a post-intervention file exists: "View area trading rules" → `/area-trading-summary` (BMD-1025), "View hedgerows trading rules" → `/hedgerows-trading-summary` (BMD-1027), "View watercourses trading rules" → `/watercourses-trading-summary` (BMD-1026/1031, PR#340); inert "View trading rules" text before that | `[IMPLEMENTED]` |
| Trading rules status — **area habitats**                         | **`Met` / `Not met` tag** in the Trading Rules tile (BMD-1008, PR#317)                                                                                                                                                                                                                                                             | `[IMPLEMENTED]` |
| Trading rules status — **watercourses**                          | **`Met` / `Not met` tag** in the Trading Rules tile (BMD-1002, PR#327)                                                                                                                                                                                                                                                             | `[IMPLEMENTED]` |
| Trading rules status — **hedgerows**                             | **`Met` / `Not met` tag** in the Trading Rules tile (BMD-1003, PR#362) — `[COVERED]`                                                                                                                                                                                                                                               | `[IMPLEMENTED]` |
| "View on-site post intervention" — **hedgerows**                 | **link** to `/projects/{id}/hedgerows-post-intervention` (BMD-860)                                                                                                                                                                                                                                                                 | `[IMPLEMENTED]` |
| "View on-site area post intervention" — **areas**                | **link** to `/projects/{id}/area-post-intervention` (BMD-858, PR#350)                                                                                                                                                                                                                                                              | `[IMPLEMENTED]` |
| "View on-site watercourses post intervention" — **watercourses** | **link** to `/projects/{id}/watercourses-post-intervention` (BMD-862, PR#285)                                                                                                                                                                                                                                                      | `[IMPLEMENTED]` |
| "View project details" section                                   | **removed** (BMD-849, frontend PR#545); the left navigation's "Project details" item links to the page (PR#514)                                                                                                                                                                                                                    | `[IMPLEMENTED]` |
| Submitting the metric                                            | not rendered                                                                                                                                                                                                                                                                                                                       | `[PLANNED]`     |

All three Trading Rules links are **clicked** (not just href-checked) in `project-summary.spec.js` → "Project summary — post-intervention variant", on the shared all-unit-types post-intervention project. They are the `@happy-path` witnesses for the three trading summary pages (added 2026-10-15), so the CDP run reaches those pages without another upload.

The drill-down pages are documented in [`area-summary.flow.md`](area-summary.flow.md), [`area-baseline.flow.md`](area-baseline.flow.md), [`hedgerows-summary.flow.md`](hedgerows-summary.flow.md) and [`watercourses-summary.flow.md`](watercourses-summary.flow.md).

The `appProjectNavigation` and `action()` macros both branch on `item.href` / `params.*.href`, so each of these becomes a link the moment its controller supplies an href — no template change needed.

---

## Known deviations from the design

- ~~**Empty sections are not hidden.**~~ **Resolved by BMD-854 (PR#237, 2026-08-25.)** `buildProjectSummary` now filters `unitTypes` on a `visible` flag before rendering: area habitats is always visible, hedgerows and watercourses only when `projectHasHabitatData(project, type)` finds a non-empty array on **either** the baseline or the post-intervention document. A baseline with no hedgerows renders **two** sections, not three. **Any test asserting a fixed three sections now fails**, and the empty-section values it used to assert (`N/A` / `0.00 units` / no tag) are no longer reachable this way.

  **The condition is an OR across the two documents, and the same flag drives the nav** (`buildUnitTypeNavigation`, `unit-type-navigation.js:64,71`) — so a unit type disappears from the left navigation and the main page together, and only when **both** documents are empty for it. **BMD-898** (2026-09-02) is the ticket that states that as acceptance criteria, one AC per combination:

  | Scenario                    | Fixture                                                       | Sections rendered           |
  | --------------------------- | ------------------------------------------------------------- | --------------------------- |
  | Baseline only, no hedgerows | `watercourse-degraded-baseline.gpkg`                          | Area habitats, Watercourses |
  | Baseline + PI, no hedgerows | `watercourse-degraded.gpkg`                                   | Area habitats, Watercourses |
  | Baseline only, no rivers    | `trading-higher-deficit-not-covered-from-below-baseline.gpkg` | Area habitats, Hedgerows    |
  | Baseline + PI, no rivers    | `trading-higher-deficit-not-covered-from-below.gpkg`          | Area habitats, Hedgerows    |

  The "Baseline + PI" files carry **only the other** linear type, in both stages: the suppressed type is absent from both documents, while the other survives in both. Picking a file whose post-intervention tables carry the suppressed type silently tests a different behaviour (BMD-897's post-intervention-only variant).

- ~~**The three section headings are styled as links but are not links.**~~ **Resolved by BMD-854.** They are now real `<a class="govuk-link">` elements inside the `<h2>`, pointing at each unit type's drill-down page.
- **The post-intervention link is not post-intervention-specific.** Its text says "Upload on-site post intervention file" but its href is the generic file-type selection page (Step 3), where the user could equally pick baseline.
- **The post-intervention tile heading is spelled two ways.** Without post-intervention data it reads "On-site post intervention"; with it, "On-site post-**intervention**" (hyphenated) — `buildUnitSummary` picks the heading per variant (`project-summary/controller.js`). Nothing else on the page hyphenates it, and the baseline tile's counterpart wording does not change. A test that looks a tile up by its heading must use the right spelling for the variant under test, or it fails as a missing element rather than a wrong value. Raised from the BMD-852 source analysis (2026-08-18).
