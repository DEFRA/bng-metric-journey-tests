# Flags User Flow

## Overview

The user opens the **Flags** page for a project, from the left navigation or from the project summary's Actions row, and reads every orange flag the backend raised on its habitats: one row per flagged habitat, with its stage, Ref, unit type, habitat type, the flag wording and its supporting information. The Ref links to the habitat's details page. Display only; nothing here is saved.

Added by **BMD-1137** (frontend PR#575, 2026-12-02). **BMD-1202** (frontend PR#576, 2026-12-02) linked it from the project summary's Actions table. **BMD-1179** (frontend PR#590, 2026-12-04) moved the left navigation item up to between Summary and Area habitats, and shows it only when something is flagged. The flags themselves are derived by the backend on import (**BMD-822**, backend PR#695) and saved as codes on each feature (`orangeFlags: ['FLAG1', …]`, both documents, all five layers). The words are the frontend's (`ORANGE_FLAG_TEXT`, `src/server/common/helpers/orange-flags.js`).

## Steps

### Step 1 — Open the Flags page `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/flags`
- **Template:** `src/server/flags/index.njk`, table built by `src/server/flags/flags-table.js`
- **Auth required:** Yes — active session + an **approved (status 3)** `bng completer` role (`createProjectGetPlugin` → `requireBngCompleterRole`; redirects to `/auth/forbidden` otherwise)
- **Backend endpoint:** `GET /projects/{id}` via `fetchProjectOrThrow`
- **Entry points:**

  | From                                | Link                                               | When                                                                                                                                                                                                                                                                              |
  | ----------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Left navigation, every project page | "Flags", between **Summary** and **Area habitats** | the project has a baseline (`hasBaselineData`) **and** at least one flag (`countOrangeFlags > 0`, the count the Actions row uses), or this is the Flags page itself (BMD-1179). Otherwise there is no item at all, not a disabled one, and Area habitats follows Summary directly |
  | Project summary's Actions table     | "View flags"                                       | at least one flag; description `{n} flag(s) to review` (BMD-1202, Step 3)                                                                                                                                                                                                         |

- **Description:** Wide two-column layout. The navigation landmark is named **"Flags"** (`appProjectNavigation({ label: "Flags" })`), with "Flags" as the current item. The main column shows the project name as a `govuk-caption-l`, `<h1>Flags</h1>` and an **"Upload file"** button (`data-testid="upload-file-button"`, `returnUrl` this page). Then one of three states:

  | State                | When                                                                                  | Shown                                                                                                                                                                                                                     |
  | -------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Flags                | at least one flaggable habitat has a known flag code                                  | the table (`data-testid="flags-table"`, inside a `role="region"` named "Flags")                                                                                                                                           |
  | No flags             | no flagged habitat, and every flaggable habitat has an `orangeFlags` array            | `<p data-testid="no-flags-message">No orange flags</p>`                                                                                                                                                                   |
  | Flags not worked out | any flaggable habitat has **no** `orangeFlags` array (a project saved before BMD-822) | inset `data-testid="flags-not-worked-out-message"`: "Flags have not been checked for every habitat in this project. Upload the file again to check them." — above the table if there are flags; no "No orange flags" line |

  **Which habitats are listed.** Every baseline habitat, and only the **Created** and **Enhanced** post-intervention ones (`featureRetentionCategory`); a Retained habitat is never listed (the backend raises none on it). Layers: habitats, vertical habitats and trees (unit type **Area**), hedgerows (**Hedgerow**), watercourses (**Watercourse**). A code the frontend has no wording for is dropped.

  **Columns:** Stage (`Baseline` / `Created` / `Enhanced`), Ref, Unit type, Habitat type (baseline `type`; post-intervention `proposed.type`, else `type`), Flag, Supporting information.

  - **Flag** — one list item per code, in **FLAG1 → FLAG11 order** whatever order the backend saved them:

    | Code   | Wording                                                                                                         |
    | ------ | --------------------------------------------------------------------------------------------------------------- |
    | FLAG1  | Provide evidence that the habitat has reached target condition.                                                 |
    | FLAG2  | Provide evidence that habitat creation has started and that 'poor' condition has been reached.                  |
    | FLAG3  | Provide evidence that habitat creation has started or is in place.                                              |
    | FLAG4  | Provide evidence that habitat creation has started or is in place.                                              |
    | FLAG5  | Check that the habitat you are delaying starting is in the required condition.                                  |
    | FLAG6  | 'Low' difficulty only applies if the new habitat is fully implemented before removing any others.               |
    | FLAG7  | Provide evidence to show that the 'fairly' category has been used correctly.                                    |
    | FLAG8  | Ensure that the change in habitat type is BNG compliant.                                                        |
    | FLAG9  | A time-to-target condition of more than 30 years may require a non-standard agreement.                          |
    | FLAG10 | Ensure watercourse details are provided.                                                                        |
    | FLAG11 | The enhanced length of this watercourse is longer than its baseline length. Check that the lengths are correct. |

    FLAG11 (Check lengths, **BMD-1244**, backend PR#816, frontend PR#636) is saved against a **baseline watercourse** only, never its Enhanced one: none of it is retained, and the Enhanced watercourses linked to it are in total longer than it is, by more than 0.01 m. It rests on the post-intervention lengths, so it is worked out when a baseline + post-intervention file is imported. Its wording is interim until the content team confirms it.

  - **Supporting information** — the habitat's comment as saved, or `No data`.
  - **Ref** — a link (same tab) to `/baseline-habitat-details?featureId=…&projectId=…` plus `&returnUrl=/projects/{id}/flags` for a Baseline row, so Back and Cancel on baseline habitat details come back to this page (BMD-962, frontend PR#601). A Created or Enhanced row links to `/post-intervention-habitat-details?…` with no `returnUrl`: that page accepts only its own list as a return target, so its Back still goes to the habitat's list.

  **Order and sorting.** Rows render Ref ascending (numeric-aware), and rows sharing a Ref fall back to stage order Baseline → Created → Enhanced. The table is an MoJ sortable table (`HabitatDetailsSortableTable`): Stage, Ref, Unit type and Habitat type sort; Flag and Supporting information do not. Stage, Unit type and Habitat type carry `data-sort-ties-by-ref`, so tied rows stay in ascending Ref order in **both** directions. The table names its Ref column (`data-ref-column="1"`) because Ref is not its first column — the only grid where that is so.

- **Validation:** `id` path param must be a valid **uuidv4** (Joi); otherwise 400
- **On success:** Renders `flags/index`, page title "Flags"
- **On error:**
  - **No baseline** → 302 to `/projects/{id}/project-summary`, which in turn redirects to the upload-type page (BMD-1076). The nav item is not shown without a baseline.
  - Project missing or not visible to the user → `Boom.notFound` → the global 404 page
  - Backend unreachable or non-2xx → `Boom.badGateway` (502)

---

### Step 2 — Open a flagged habitat's details `[IMPLEMENTED]`

- **Route:** `GET /baseline-habitat-details?featureId={featureId}&projectId={id}` or `GET /post-intervention-habitat-details?featureId={featureId}&projectId={id}`
- **Template:** see [`../habitat-details/habitat-details.flow.md`](../habitat-details/habitat-details.flow.md) and [`../habitat-details/post-intervention-habitat-details.flow.md`](../habitat-details/post-intervention-habitat-details.flow.md)
- **Auth required:** Yes — as Step 1
- **Backend endpoint:** `GET /projects/{id}`
- **Description:** The user follows a row's Ref link to that habitat's details page, to change what raised the flag.
- **Validation:** As the details pages
- **On success:** The habitat's details page
- **On error:** As the details pages

---

### Step 3 — Follow the Actions row to the Flags page `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/project-summary`, then the row's "View flags" link
- **Template:** `src/server/project-summary/index.njk`, row built by `flagsRow` in `src/server/project-summary/action-rows.js`
- **Auth required:** Yes — as Step 1
- **Backend endpoint:** `GET /projects/{id}`
- **Description:** **BMD-1202.** The Actions table shows `{n} flag to review` / `{n} flags to review` with a "View flags" link (`data-testid="action-flags"`) to `/projects/{id}/flags`, after the incomplete-habitat rows and before the project details and download rows. `n` counts **flags, not habitats** (`countOrangeFlags`): a habitat with three codes counts three. So `n` equals the number of Flag list items on the Flags page. No flags → no row. See [`project-summary.flow.md`](project-summary.flow.md) Step 4.
- **Validation:** As Step 1
- **On success:** The Flags page
- **On error:** As Step 1

---

## Fixtures

The BNG Service template projects the specs already share give both states without an upload of their own:

| State                       | Project (`@utils/run-projects.js`)      | File                                                          | Flags                                                                                                                           |
| --------------------------- | --------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| A few flags, both stages    | `getWatercourseDegradedProject`         | `watercourse-degraded.gpkg`                                   | 4: Baseline R003 Ditches (FLAG7, no comment); Created R003 Ditches (FLAG1, FLAG6, FLAG7, comment); Retained H001/R001/R002 none |
| One flag, baseline only     | `getWatercourseDegradedBaselineProject` | `watercourse-degraded-baseline.gpkg`                          | 1: Baseline R003 (FLAG7) — the singular "1 flag to review"                                                                      |
| Many flags, every unit type | `getDefaultSiteProject`                 | `default-site.gpkg`                                           | ~65 rows: Area, Hedgerow and Watercourse; Baseline, Created and Enhanced                                                        |
| No flags                    | `getAreaTradingDeficitBaselineProject`  | `trading-higher-deficit-not-covered-from-below-baseline.gpkg` | none — every habitat has an empty `orangeFlags` (the small site's baseline is **not** flag-free: 9 rows)                        |

## Testing notes

- The **flags-not-worked-out** inset needs a project saved before BMD-822. Every upload now works the flags out, so a journey test cannot reach it; `flags/controller.test.js` covers its rendering against a fabricated project. Not a placeholder: the state disappears as old projects are re-uploaded.
- The frontend unit tests (`flags/controller.test.js`, `orange-flags.test.js`, `action-rows.test.js`) hand the page fabricated projects. Only a journey test shows that the codes the backend really saves reach the page, in the right stage, and that the Actions count matches the page.
- **Every stage and unit type.** `flags.spec.js` › _every stage and unit type_ reads the default site's page: Baseline, Created **and Enhanced** rows, Area, Hedgerow and Watercourse, known rows pinned with their stage, unit type and flags (FLAG2, 5, 7, 9 and 11 in Flag ref order), FLAG11 on no row but a Baseline one, every flag worded, rows in Ref order with Ref marked ascending, and the Enhanced H024 (also flagged at Baseline) opening its post-intervention details page. It is the only journey test to render an **Enhanced** row from a real upload; `orange-flags.test.js` and `flags/controller.test.js` use fabricated projects, and no backend integration test reads the flags an imported file saves (`integration-tests/orange-flags.test.js` went with legacy support, backend PR#802).
- **Actions row (BMD-1202).** `flags.spec.js` › _entry points_ reads the plural row against the page's Flag lines (4 flags on 2 rows: the count is of flags, not rows) and the singular `1 flag to review` from the baseline-stage file; › _no flags_ reads the whole Actions list (project details and download only). The flags-only shape (no habitat or details row left) is read by `project-summary.spec.js` once the small site's details are saved. `action-rows.test.js` and `project-summary/controller.test.js` cover the same rules against fabricated projects.
- **Habitat details link (BMD-962).** `flags.spec.js` › _a row's Ref opens that habitat's details page for its stage_ checks the Baseline link carries this page as its `returnUrl` and the Created one carries none, then clicks Back and Cancel on the locked baseline R003, separately, and lands back on this page each time. Before each click it loads the details page again with no Referer (`page.goto`), since the click's Referer would name this page too. That makes it the journey check that the Flags page's `returnUrl` is honoured; from a baseline list the `returnUrl` and the fallback are the same URL.
- **Upload file button.** _page content_ checks the button links to the upload-type page with this page as its `returnUrl`, as every other project page's spec does. Following it is witnessed by `project-summary.spec.js`, which clicks the same macro.
- **#FLAG8** is never read on this page by a journey test. No backend integration test reads the flags an imported file saves. `post-intervention-edit-rules.test.js` (BMD-1136, PR #783) saves FLAG8 and FLAG10, but on seeded projects. `post-intervention-habitat-details.spec.js` › _flags_ shows FLAG8 in a details page's Flags panel (every-orange-flag H003). **#FLAG10** is not read on this page from an upload (every-orange-flag's Created H001 raises it, and only its details page is read); `baseline-habitat-details.spec.js` › _flags_ raises it through a real save (a Watercourse footprint type on H004) and reads it both in the details page's Flags panel and on this page (BMD-1209).
- **After a baseline save (BMD-1209 AC7).** `baseline-habitat-details.spec.js` › _flags_ › "shows the flags worked out again after a save…" reads this page after saves on default-site-baseline. Baseline H001 is gone (Fairly Poor → Poor), Baseline H003 is listed with only FLAG7 (Good → Fairly Good), and Baseline H004 is listed with only FLAG10 (Watercourse footprint).
- **After a post-intervention save (BMD-1136 AC11).** `post-intervention-habitat-details.spec.js` › _flags_ › "shows the flags worked out again after a save…" reads this page after two saves on every-orange-flag. Enhanced R005 is then listed with only its new FLAG5, and Enhanced R002, left with no flag, is no longer listed. The page reads the same stored `orangeFlags` as the details panel (`orange-flags.js`). A project left with no flags by a save renders the _no flags_ state that `flags.spec.js` already reads from an upload.
- **Check lengths, FLAG11 (BMD-1244).** `flags.spec.js` › _every stage and unit type_ reads it as the only flag on the default site's Baseline R006 (0.1286 km enhanced to 0.1439 km). The after-a-save test above reads every-orange-flag's Baseline R005 with FLAG7 and FLAG11 on one row, before and after its Enhanced R005 is saved, and FLAG11 on no other row, R002 being enhanced at its own length. `upload-post-intervention.spec.js` › _re-uploading replaces…_ reads it on R006 only, then on R005 only once the second file is uploaded. The 0.01 m tolerance is covered by the backend's `baseline-check-lengths-flag.test.js`.
- **Left navigation (BMD-1179).** `flags.spec.js` › _no flags_ shows there is no Flags item when nothing is flagged, and that Area habitats follows Summary directly. › _entry points_ reads the item between Summary and Area habitats, follows it, and checks it keeps that place on the Flags page as the only current item (every other item still a link). It is the only test to read the **position** from real data; the frontend's `unit-type-navigation.test.js` checks it against fabricated projects.
