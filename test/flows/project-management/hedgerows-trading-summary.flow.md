# Hedgerows Trading Summary User Flow

## Overview

The user drills from the [hedgerows summary](hedgerows-summary.flow.md) into the hedgerow trading rules: whether each distinctiveness band satisfies them, and the per-hedgerow-type unit changes the verdict is built from. The page shows figures; it decides nothing. The figures are calculated by the backend at post-intervention upload, and the Met / Not met statuses are derived from them on every read.

Added by **BMD-1028** (frontend PR#365, 2026-10-06). The links into it came from **BMD-1027** (PR#335). The figures are calculated by **BMD-994** (backend PR#403) and the statuses derived by **BMD-1003** (backend PR#453). It mirrors the [area trading summary](area-trading-summary.flow.md) through the shared `createTradingSummaryController`, with two differences: hedgerows trade on distinctiveness band alone (no broad-habitat grouping), and there is a third band, **Very low**.

## Steps

### Step 1 — View the hedgerows trading summary `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/hedgerows-trading-summary`
- **Template:** `src/server/hedgerows-trading-summary/index.njk` (extends `unit-type-page.njk`, renders the shared `trading-summary/macro.njk`)
- **Auth required:** Yes — active session + an approved `bng completer` role (`createProjectGetPlugin`); `id` must be a UUID v4 (Joi), else 400
- **Backend endpoint:** `GET /projects/{id}` (via `fetchProjectOrThrow`)
- **Description:** Renders `project.postIntervention.tradingRules.hedgerows` (the figures) and `project.tradingRuleStatuses.hedgerows` (`medium` / `low` / `veryLow` statuses).

  **Left navigation** — `buildUnitTypeNavigation`. Hedgerows expands to **Baseline → Post intervention → Trading rules**; Trading rules is the current item (no link). The Baseline child is absent when the baseline has no hedgerows (post-intervention-only hedgerows). Area habitats / Watercourses render only when the project has that habitat in baseline or post-intervention.

  **Heading** — project name caption, `<h1>Hedgerows trading summary</h1>`, and an "Upload file" button whose `returnUrl` is this page.

  **Trading summary** — `<section aria-labelledby="trading-summary-heading">`, a table with "Distinctiveness group" / "Status" columns and one row per band whose hedgerow types appear in `figures.habitatTypes` (`Medium`, `Low`, `Very low`), each with a green `Met` or red `Not met` tag. A row is listed when the band is **present in the figures**, but its tag comes from the **statuses**. Since **BMD-1242** (backend PR#788) the backend derives every band once the baseline has a hedgerow of **any** band, so a band whose hedgerows are only post-intervention gets a tag like any other — and as it cannot be in deficit, it reads `Met` (on its row and on its tile). Only a site with **no baseline hedgerow at all** leaves every band `null`, so its rows render with **no tag** (BMD-1247 handles that case).

  **Medium distinctiveness** (only when a Medium hedgerow type is present) — `<h2>` plus:

  | Element      | Content                                                                                                                                 |
  | ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
  | Deficit tile | "Medium distinctiveness unit deficit required to meet trading rules": `figures.medium.netUnitChange` as `{n} units` (2 dp) + Medium tag |
  | Grid         | columns "Habitat type" / "Unit change", one row per Medium hedgerow type, totals row "Total unit change"                                |

  **Low distinctiveness** (only when a Low hedgerow type is present) — `<h2>`, three tiles, then a grid ("Habitat type" / "Unit change", totals "Total unit change"):

  | Tile                                                           | Value                                                                 |
  | -------------------------------------------------------------- | --------------------------------------------------------------------- |
  | "Low distinctiveness net change in units"                      | `figures.low.netUnitChange`                                           |
  | "Medium units available to offset low distinctiveness deficit" | `max(0, figures.medium.netUnitChange)` — a deficit never carries down |
  | "Cumulative surplus of units"                                  | `figures.low.cumulativeAvailability` + the Low tag                    |

  **Very low distinctiveness** (only when a Very low hedgerow type is present) — the same shape:

  | Tile                                                                        | Value                                                       |
  | --------------------------------------------------------------------------- | ----------------------------------------------------------- |
  | "Very low distinctiveness net change in units"                              | `figures.veryLow.netUnitChange`                             |
  | "Medium and low units available to offset very low distinctiveness deficit" | `max(0, figures.low.cumulativeAvailability)`                |
  | "Cumulative surplus of units"                                               | `figures.veryLow.cumulativeAvailability` + the Very low tag |

  High and very high distinctiveness hedgerows are outside these trading rules and never appear.

  **Display rounding vs. the verdict.** As on the area page, values render to 2 dp while the statuses are decided on full precision, so a fraction-of-a-unit deficit can read "0.00 units" beside a red "Not met".

- **On success:** Renders with page title "Hedgerows trading summary - {serviceName}"
- **On error:**
  - No baseline → 302 to `/projects/{id}/project-summary`
  - No hedgerows in baseline **or** post-intervention → 302 to `/projects/{id}/project-summary`
  - No post-intervention document → 302 to `/projects/{id}/hedgerows-summary` (nothing to trade against; the page is not linked before then)
  - Post-intervention document without hedgerow figures → inset text "Trading rules have not been calculated for this project. Upload the post-intervention file again to calculate them." and no tables
  - Backend 404 / unreachable → `error/index` (404 / 502), as every unit-type page

---

## Entry points

| From                                                                                | Element                                                                 | When                                                         |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------ |
| Hedgerows summary, hedgerows baseline, hedgerows post intervention                  | "Trading rules" child under Hedgerows in the left nav                   | post-intervention uploaded                                   |
| Project summary, hedgerows summary, hedgerows baseline, hedgerows post intervention | "View hedgerows trading rules" link in the hedgerows Trading Rules tile | post-intervention uploaded **and** the project has hedgerows |

Before a post-intervention file exists the tile holds the inert text "View trading rules" instead of the link.

---

## Journey coverage

Added 2026-10-08 by `/validate-ac-automated` against the BMD-1003 ACs — `test/specs/project-management/hedgerows-trading-summary.spec.js` (domain tag `@project-management`). Its page object is `test/pages/hedgerows-trading-summary.page.js`.

The frontend unit suite renders this page against a **mocked** backend (`hedgerows-trading-summary/controller.test.js`); the backend derives the statuses from synthetic figures (`hedgerow-trading-rule-statuses.test.js`). No integration test asserts `tradingRuleStatuses.hedgerows`, so the journey tests are the only end-to-end check from a real upload.

Every project is a BNG Service template file in `test/example-files/service-template/`, uploaded at the baseline + post-intervention upload through `@utils/run-projects.js`.

| Test                                                                                | Fixture                                               | Data family witnessed                                                                                 |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| a Medium deficit reads "Not met" and the Very low band is not listed                | `trading-higher-deficit-not-covered-from-below.gpkg`  | `tradingRuleStatuses.hedgerows.medium` (Not met), `.low` (Met); band-row presence                     |
| a Low loss covered by the Medium surplus reads "Met"                                | `trading-lower-deficit-covered-from-above.gpkg`       | the Medium→Low cascade: Low net change −1.24, cumulative +3.98, Met                                   |
| a Low and a Very low running total below zero each read "Not met"                   | `small-site.gpkg`, `trading-lost-to-development.gpkg` | `.low` (Not met, −0.11) on the small site; `.veryLow` (Not met, −0.33) under Met Medium and Low bands |
| a Very low band with hedgerows only in post-intervention reads "Met" (BMD-1242 AC4) | `default-site.gpkg`                                   | a band whose hedgerows are all Created (HG008, HG014) gets a status in its row and on its tile        |

No single file has Low and Very low both below zero, so each band's Not met is read on its own project.

The overall status (`tradingRuleStatuses.hedgerows.overall`) shown in the Trading Rules tile is covered on the four pages that display it — see [project-summary](project-summary.flow.md), [hedgerows-summary](hedgerows-summary.flow.md), [hedgerows-baseline](hedgerows-baseline.flow.md) and [hedgerows-post-intervention](hedgerows-post-intervention.flow.md).

**Entry points (BMD-1027)** — added 2026-10-09 by `/validate-ac-automated`. The nav-child click-through is followed in `hedgerows-trading-summary.spec.js` (describe "Hedgerows trading summary — entry points") and the project summary tile link in `project-summary.spec.js` ("the hedgerows Trading Rules tile opens the hedgerows trading summary"); the nav child arrives on this page with Hedgerows expanded to Baseline → Post intervention → Trading rules, Trading rules current. The links' presence once a post-intervention file exists (AC1, AC3), and their absence before one (AC2, AC4), are asserted on each source page in `project-summary.spec.js`, `hedgerows-summary.spec.js`, `hedgerows-baseline.spec.js` and `hedgerows-post-intervention.spec.js`.

**BMD-1028's own ACs** — added 2026-10-22 by `/validate-ac-automated`.

| Test (describe)                                                                 | Fixture                                              | Covers                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| band statuses — Medium deficit test (extended)                                  | `trading-higher-deficit-not-covered-from-below.gpkg` | AC3a column headings; AC4 tile tag (Not met); AC6 Tile 2 floor — Low 2.35 / **0.00** / 2.35                                                                                                                                                                                                                                    |
| band statuses — covered test (extended)                                         | `trading-lower-deficit-covered-from-above.gpkg`      | AC4 tile tag (Met); AC6 Tile 2 carries the Medium surplus (5.22)                                                                                                                                                                                                                                                               |
| band sections — Medium and Low section tests                                    | `default-site.gpkg`                                  | AC4–AC7, AC9: every tile, the cumulative-tile-only tag, each grid with its "Total unit change" row (Medium +3.76; Low −1.45, cumulative +2.30, Met)                                                                                                                                                                            |
| band sections — a Low surplus carries down into the Very low band               | `trading-all-met.gpkg`                               | AC8 Tile 2 fed the Low **cumulative** figure (1.12); a real-data Very low "Met"                                                                                                                                                                                                                                                |
| BNG Service template bands — Very low section, Low surplus carried down         | `default-site.gpkg`                                  | AC8: Very low 0.96 / 2.30 / 3.27, grid with its total                                                                                                                                                                                                                                                                          |
| BNG Service template bands — Very low section, Low deficit carried down as 0.00 | `trading-trade-down.gpkg`                            | AC8 Tile 2 floor: Low −1.38, Very low 0.68 / **0.00** / 0.68                                                                                                                                                                                                                                                                   |
| navigation — each left-navigation link                                          | `default-site.gpkg`                                  | AC10 (all six hrefs, incl. Baseline → `hedgerows-baseline` and AC1's Watercourses-present branch; see **Nav click witnesses** in [`area-summary.flow.md`](area-summary.flow.md) for the test that clicks each link); AC11 is the upload `returnUrl` asserted in the entry-points test, followed from `project-summary.spec.js` |
| entry points — Trading rules nav child (extended)                               | `trading-lower-deficit-covered-from-above.gpkg`      | AC1 rest of the nav + Watercourses absent (no rivers); AC2 caption + upload button `returnUrl`                                                                                                                                                                                                                                 |

The "band sections" describe is the sole real-data witness for `tradingRules.hedgerows.habitatTypes` (no integration test asserts it). Bold on the current nav item is styling and is not asserted; `aria-current="page"` is.

**A band with no hedgerows, and Incomplete hedgerows (BMD-1263)** — added 2026-12-17. A band is listed only where the site has a hedgerow of it with a habitat type, in the baseline or in post-intervention, Complete or Incomplete; an Incomplete hedgerow counts at the units saved for it. The backend tests which hedgerow types it lists on documents it builds itself (`enrich-post-intervention-hedgerow-trading-rules.test.js`).

| AC       | Test                                                                                                    | Fixture                                         | Witnesses                                                                                                                                                                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC3      | the Very low section shows a Low deficit carried down as 0.00 … (existing)                              | `trading-trade-down.gpkg`                       | status table `[Low, Very low]`; no Medium section                                                                                                                                                                                                                   |
| AC3      | a site with no Low hedgerow lists the Medium and Very low bands, and no Low one                         | `hedgerows-no-low.gpkg`                         | status table `[Medium, Very low]`; no Low section; Medium 3.76 Met; Very low 0.96 / 3.76 / 4.72, the Medium surplus carried through                                                                                                                                 |
| AC3      | a Medium deficit reads "Not met" and the Very low band is not listed (existing)                         | higher-deficit                                  | status table `[Medium, Low]`; no Very low section                                                                                                                                                                                                                   |
| AC2      | an Incomplete hedgerow is counted with the Complete ones of its type, and not marked                    | `hedgerow-created-no-condition-or-timing.gpkg`  | Native hedgerow with trees listed once, 1.91 (3.97 on the default site); Medium 1.70 Met; the page nowhere reads "Incomplete"                                                                                                                                       |
| AC1, AC4 | an Incomplete hedgerow brings its band onto the page, and clearing its habitat type takes the band away | `hedgerows-no-low.gpkg`, its own upload, edited | HG015 saved as Native hedgerow with no target condition: status table `[Medium, Low, Very low]`, Low 0.00 / 1.70 / 1.70 Met, grid Native hedgerow 0.00, the page nowhere reads "Incomplete"; its habitat type then cleared: `[Medium, Very low]` and no Low section |

An Incomplete hedgerow is saved at 0 units, so the AC2 test would pass without the backend's change: its type is listed for the Complete hedgerows anyway. The AC1 test, added 2026-12-21, is the one that would fail without it on this page. No example file has a band whose only hedgerow is Incomplete, so it makes one through the edit form.

**Not covered yet:**

| Element                                                               | Coverage                                                                                                            |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Redirects (no PI → hedgerows summary; no hedgerows → project summary) | No journey test (outside BMD-1028's ACs)                                                                            |
| "Trading rules have not been calculated" inset                        | `[BLOCKED: needs a post-intervention document saved without hedgerow figures — not producible by a current upload]` |

---

## Fixtures

The figures are the backend's for these harness corpus files (harness 95b3ff2; ebe73bf for `trading-trade-down.gpkg`).

| File                                                 | Hedgerow shape                                                                                             |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `trading-higher-deficit-not-covered-from-below.gpkg` | Medium −2.49 (Not met), Low +2.35 (Met), no Very low                                                       |
| `trading-lower-deficit-covered-from-above.gpkg`      | Medium +5.22 (Met), Low −1.24 covered → cumulative +3.98 (Met); overall Met                                |
| `default-site.gpkg`                                  | Medium +3.76 (Met), Low −1.45 → cumulative +2.30 (Met), Very low (Created only) +0.96 → +3.27 (Met)        |
| `small-site.gpkg`                                    | Low −0.11 (Not met), no Very low                                                                           |
| `trading-lost-to-development.gpkg`                   | Medium / Low Met, Very low −0.33 (Not met) — a Very low hedgerow lost to development                       |
| `trading-all-met.gpkg`                               | Low cumulative +1.12 carried down; Very low 0.00 → +1.12; all three bands Met                              |
| `trading-trade-down.gpkg`                            | a Low hedgerow (−1.38) replaced by two Very low ones (+0.68), no Medium; Low Not met, nothing carried down |
