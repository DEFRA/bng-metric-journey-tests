# Habitat Details User Flow

## Overview

A BNG Completer views and edits the habitat reference and dropdown fields for a single
baseline feature (area habitat, vertical area habitat, hedgerow, or watercourse). On save
the backend recomputes derived values (distinctiveness, condition score, habitat units, status) and the user is
returned to the feature type's unit-type baseline page — `area-baseline`,
`hedgerows-baseline` or `watercourses-baseline-summary` (BMD-1043, frontend PR#352; it was
the baseline habitat list, anchored to the edited row or tab, now removed). Watercourse
features are fully editable: saves persist the encroachment selections and
recompute units from the engine's encroachment multipliers (BMD-597).

The [Flags page](../project-management/flags.flow.md) (BMD-1137) also links here, from a
Baseline row's Ref. Since BMD-962 (frontend PR#601) that link carries the Flags page as its
`returnUrl`, so Back and Cancel go back to the Flags page.

Once the project has post-intervention data, its baseline is locked (BMD-1194, frontend
PR#556): the page shows every value as text under its usual label, the supporting
information in full with its line breaks (or "No data"), and no form or Save button;
Back and Cancel stay. A save from a page opened before the upload, or a direct POST,
saves nothing and renders the locked page. The BNG Service template run edits baselines on
baseline-stage projects, and checks the lock on the default site, including a save from a
tab opened before its post-intervention upload, and the locked page of an area (H003),
individual tree (T010, its size class as text), hedgerow (HG010) and watercourse (R006, with its encroachments): no input, dropdown, hint
or message, and Back and Cancel returning to the grid. The legacy run's baseline edits are still
made on projects with both stages, so they meet the lock until that run is brought back.

## Steps

### Step 1 — View habitat details `[IMPLEMENTED]`

- **Route:** `GET /baseline-habitat-details`
- **Template:** `src/server/habitat-details/habitat-details.njk` (shared template rendered as `habitat-details/habitat-details`; the GET/POST handlers come from the `createHabitatDetailsControllers` factory in `src/server/common/helpers/habitat-details-controller.js`)
- **Auth required:** Yes (session + BNG Completer role)
- **Backend endpoints:**
  - `GET /projects/{projectId}/features/{featureId}` — fetches the feature with its type discriminator (`habitat`, `hedgerow`, or `watercourse`); 404 if not found
  - `GET /projects/{projectId}` — fetches the project name for the page caption/title; failures are swallowed and fall back to `"Project"` (non-blocking)
  - For area habitats:
    - `GET /reference/habitat-types-by-broad` — all habitat types grouped by broad (cached in-process)
    - `GET /reference/trading-rules` — trading rules by distinctiveness band (cached in-process)
    - `GET /reference/conditions?habitatType={broadType} - {type}` — condition options (only when both broadType and type are set)
  - For hedgerows:
    - `GET /reference/hedgerow-types` — hedgerow habitat types (cached in-process)
    - `GET /reference/trading-rules` — trading rules by distinctiveness band (cached in-process)
    - `GET /reference/conditions?habitatType={type}&featureType=hedgerow` — hedgerow condition options (only when type is set)
  - For watercourses:
    - `GET /reference/watercourse-types` — watercourse habitat types, filtered to the in-scope V.Low/Low/Medium distinctiveness bands (High/V.High excluded, e.g. "Priority habitat" and "Other rivers and streams") (cached in-process) (BMD-597)
    - `GET /reference/trading-rules?featureType=watercourse` — watercourse trading rules (cached in-process)
    - `GET /reference/watercourse-encroachments` — watercourse + riparian encroachment option lists (cached in-process)
    - `GET /reference/conditions?habitatType={type}&featureType=watercourse` — watercourse condition options (only when type is set)
- **Description:** Feature type is resolved by the backend; the area (also used for individual trees), vertical area, hedgerow and watercourse strategies render the shared stacked-field form. The editable **Habitat reference** input starts with the saved ref and stops at 99 characters (`maxlength`, frontend PR#474; was 100). A vertical area habitat is sized in square metres and its habitat type list is narrowed to vertical habitats. Size is read-only: **Size (hectares)** for areas and **Length (km)** for linear features. Other read-only fields are Distinctiveness, **Strategic significance** (fixed "Low (1)"), Required action to meet trading rules, and the final Units in this habitat summary row. Broad habitat (areas only), Habitat type and Condition are editable selects. Watercourses also show editable Watercourse encroachment followed by Riparian encroachment; these are form controls, not summary-list terms. Their options remain culvert-aware (BMD-597). The JSON reference script supports client-side preview updates. Back and Cancel targets are described below. `[IMPLEMENTED]`

- **Flags panel — the habitat's saved orange flags (BMD-1114, frontend PR#587) `[IMPLEMENTED]`:** when the stored feature has at least one known flag code in `orangeFlags`, a GOV.UK summary card (`data-testid="habitat-flags"`, `aria-labelledby` its `<h2>` "Flags") sits below the `<h1>` and above the "Baseline details" heading. It holds a bulleted list with one item per code, using the Flags page wording (`orangeFlagTexts`, `src/server/common/helpers/orange-flags.js`), de-duplicated and in numeric Flag ID order (FLAG7 before FLAG10). Plain text only: no link, icon or control. With no flags (or none the frontend has wording for, or no `orangeFlags` array at all) there is no panel. It is shown on the locked page too. The panel reads the **saved** feature, never the form: an unsaved change or a refused save leaves it as it was, and after a successful save it shows whatever the backend worked out again (backend PR#695, `withOrangeFlags` in `apply-feature-update.js`). **Which flags a baseline habitat can have:** only FLAG7 ("Fairly Good"/"Fairly Poor" on an area habitat or a Ditches watercourse) and FLAG10 (a "Watercourse footprint" area habitat). Watercourse footprint only allows "N/A - Other", and import nulls a condition its type does not allow, so a real baseline habitat never has more than one flag; a hedgerow never has any. The multi-flag ordering is therefore covered only by the frontend's `controller-flags.test.js`. See `baseline-habitat-details.spec.js` › _flags_ (default site: H001 Fairly Poor and H002 Fairly Good carry FLAG7; H003, R001 and HG001 none; a save retyping H004 to Watercourse footprint raises FLAG10, and retyping it back drops it) and `flags.spec.js` › _habitat details link_ (locked watercourse R003). **Save re-evaluates the flags (BMD-1209) `[IMPLEMENTED]`:** each successful save removes the habitat's flags and works them out again from its saved values, for that habitat only. A refused save or a Cancel changes nothing. The rule is covered by backend `integration-tests/baseline-edit-orange-flags.test.js` (PR #766). The _flags_ save test is the real-data witness: H001 → Poor drops FLAG7, H003 → Fairly Good raises it, and H004 → Watercourse footprint raises FLAG10. It also reads the **Flags page** after those saves (BMD-1209 AC7): no Baseline H001 row, Baseline H003 with FLAG7 only, Baseline H004 with FLAG10 only.
- **Individual tree — Tree size (BMD-1172, BMD-1117; frontend PR#600, backend PR#771) `[IMPLEMENTED]`:** a tree uses the tree strategy (`baseline-habitat-details/strategies/tree.js`). Broad habitat is fixed text "Individual trees" (sent in a hidden input), and Habitat type offers only Urban tree and Rural tree; a tree with a type gets no blank choice. **Tree size** sits between the Habitat reference input and Size (hectares). On a BNG Service template tree it is a `#treeSize` select: "Choose tree size" (value `''`), then `Small (0.0041)`, `Medium (0.0163)`, `Large (0.0366)` and `Very large (0.0765)` (`treeSizeItems`, `common/helpers/tree-details.js`), with the saved size selected. A legacy tree's size is read-only text, followed by **Number of trees**. A BNG Service template tree has no Count, so it shows no number of trees. A tree **saved with no size class** (or with one the list does not offer, such as `N/A`) has "Choose tree size" selected and shows **"No data"** for Size (hectares) and for Units in this habitat. Save is still offered. A refused save shown again follows the **saved** size class, not the chosen one, because units change only on save. Changing the size has no client-side handler, so nothing (Habitat type, Condition, Size, Units) changes until Save. On the **locked** page (BMD-1194) the size class is text under the "Tree size" heading, in the same position. See `baseline-habitat-details.spec.js` › _BNG Service template tree size_ (small site, baseline only: T001 page render; T004 saved Small; T003 saved with no size class) and › _shows a locked area, tree, hedgerow and watercourse …_ (default site T010).
- **Supporting information — the habitat's comment (BMD-1112, frontend PR#500; backend PRs #625/#628/#629) `[IMPLEMENTED]`:** every baseline feature type (area, vertical area, hedgerow, watercourse, individual tree) shows a GOV.UK textarea `#comment`, labelled "Supporting information" (`govuk-label--m`) with the hint "Add information to help the Local Planning Authority understand the baseline metric.". It sits below the Retained, Enhanced and Lost table (BMD-1205, below) and above Save / Cancel. It is pre-filled from the stored comment with its line breaks, or empty when there is none. There is no character count and no client-side handling, so nothing changes until Save. Post-intervention details pages show no box and submit no comment (`showCommentRow` unset). **Where an imported comment lands:** a post-intervention upload puts the file's comment on the baseline habitat only for Retained and Lost rows. An Enhanced or Created row keeps it on its post-intervention habitat, so its baseline box is empty (backend `comment-check.test.js:93`). Baseline and Retained habitats share the baseline comment, which is editable only here. See `baseline-habitat-details.spec.js` › _supporting information_.
- **Retained, Enhanced and Lost table (BMD-1205, frontend PR#602; zero shares BMD-1206, frontend PR#616) `[IMPLEMENTED]`:** a GOV.UK table (`data-testid="baseline-outcomes"`) sits below the "Units in this habitat" row and above "Supporting information", on the editable page (outside the form's fields) and on the locked page alike. Its columns are "Intervention" and "Units (hectares)" for area habitats (trees included), or "Units (kilometres)" for hedgerows and watercourses. Its rows are Retained, Enhanced and Lost, in that order, each reading `{units} ({size}{ha|km})`: the figures the import saved in `postIntervention.baselineOutcomes` (retained and enhanced by BMD-1083, lost by BMD-1206 AC6), built by `baseline-outcome-table.js`. They are the same as the habitat's Retained, Enhanced and Lost cells on its baseline grid. Units are 2 dp; a size keeps the Size column's significant figures, and a share of no size reads `0.00ha` / `0.00km` (frontend PR#616; it read `0ha` before). The table is display only. **"No data":** with no post-intervention data (a baseline-only project, or one whose post-intervention data a later baseline-only upload cleared, as the backend then sends no `postIntervention`), each row is a single "No data". A change submitted on the editable page and shown again, refused, does not recalculate it. Where an enhanced habitat linked to the habitat is Incomplete, the Enhanced units read "No data" before the size, e.g. `No data (0.8959395471ha)`, and so do the Lost units where a share is lost; a habitat enhanced whole keeps its `0.00 (0.00ha)` Lost row. See `baseline-details-outcomes.spec.js`. Its _AC1–AC3_ tests open a habitat with a non-zero Lost share in each unit type: H008 of `retained-enhanced-lost-parcels.gpkg` (Retained, Enhanced and Lost all non-zero), and the default site's HG018 and R007 (partly retained, partly lost, nothing enhanced). Its _AC5_ tests cover the Incomplete enhancements, and its _AC4_ / _AC8_ tests the baseline-only project. The position, headings and alignment are covered by the frontend's `controller-outcomes.test.js`. The backend's `integration-tests/service-template-lineage-outcomes.test.js` covers the saved figures and their clearing by a baseline-only upload.
- **The heading shows the ref as saved (BMD-1058) `[IMPLEMENTED]`:** the `<h1>` is `"{Habitat|Hedgerow|Watercourse} {ref}"`, built in `habitat-details-controller.js` from the stored ref with no trimming of its own. The grids do trim refs when they display them, which hides what was saved. So the details heading is where the journey suite checks the backend's clean (`cleanHabitatRef`): the raw `textContent` of the `<h1>` must be exactly `"Habitat H001"` for the file's `"␣␣H001␣␣"` (trimmed), and `"Habitat "` plus all 99 characters for a ref at the limit (saved whole; a longer ref is refused at upload since BMD-1175). `toHaveText` would normalise whitespace and hide a failure, so the tests compare the raw text. See `baseline-habitat-details.spec.js` › _habitat reference cleaning_.
- **Back and Cancel link targets (BMD-962, frontend PR#601; supersedes BMD-878 / BMD-935) `[IMPLEMENTED]`:** both links go back to the page in the service the user opened the details page from. `requestReturnHref` in `src/server/common/helpers/habitat-details-return.js` picks the target, in this order:
  1. **`returnUrl` in the query**, when it is a same-site path (`isSafeRelativePath`) and not `/baseline-habitat-details` itself. Every page that links here names itself: the area, hedgerow and watercourse baseline lists (`baseline-habitat-grid.js`), the Flags page's Baseline rows (`flags/flags-table.js`), and "View baseline details" on every post-intervention details page — Retained, Enhanced and Created pages, their edit forms and refused saves (`withBaselineReturn` in `post-intervention-habitat-details/navigation.js`). That `returnUrl` is the post-intervention page's whole URL, its own `returnUrl` included, so its Back still goes to the right list.
  2. **The `Referer`**, when it is a page on this host (path + query), so a page that links here later without `returnUrl` still works.
  3. **The habitat's own baseline page** (each strategy's `backHref` / `cancelHref`): `/projects/{projectId}/area-baseline`, `/projects/{projectId}/hedgerows-baseline` or `/projects/{projectId}/watercourses-baseline-summary`. This is the bookmark case (out of scope for BMD-962) and anything else with no page to return to. **Changed by BMD-1043 (frontend PR#352):** this was the baseline habitat list, with Cancel anchored to the area row (`#habitat-{featureId}`) and Back not, and linear features on `#hedgerows` / `#watercourses`.
  - Back and Cancel resolve to the same value (`returnHref ?? viewModel.backHref` / `cancelHref`), so on any page they are the same href twice. **After a refused save** and on the **locked** page (BMD-1194), the target travels in the form's hidden `returnUrl` field, so both stay right. After **Save** the page still redirects to the baseline list; BMD-962 covers Back and Cancel only.
  - **Testing note:** from a baseline list, the `returnUrl` and the fallback are the same URL, so a list click-through cannot tell them apart. A click from the Flags page, or from a post-intervention page opened from its grid, sends a Referer whose path and query equal the link's `returnUrl`, so the Referer branch would give the same target. To show that `returnUrl` itself is honoured, a test must drop the Referer: `flags.spec.js` loads the details page again with `page.goto(page.url())`, which sends none. The Retained tests separate the branches by URL instead: they open the post-intervention page by `detailsUrl()` (projectId first) while `withBaselineReturn` writes featureId first, so the exact href checks fail if the Referer is used. A `page.goto()` to a URL with no `returnUrl` always gets the fallback.
  - **Testing note:** the two links render the same href, so a check that looks for that string in the markup passes off whichever link still carries it. Assert Back and Cancel separately, and click each. The frontend's `baseline-habitat-details/controller-return.test.js` reads them separately.
  - **Journey coverage:** baseline lists — `baseline-habitat-details.spec.js` › _AC1 — page pathname … Back returns to the area habitats baseline_ (legacy) and › _shows a locked area, tree, hedgerow and watercourse …_ (BNG Service template, every type). Flags page — `flags.spec.js` › _a row's Ref opens that habitat's details page for its stage_ clicks Back and Cancel. Retained post-intervention page — `post-intervention-habitat-details.spec.js` › _"View baseline details" on a Retained area habitat …_ (and the legacy H1 test). Enhanced edit form — › _an Enhanced area habitat opens the area edit form …_ (BNG Service template H001); this is the only journey check that the edit form's link names its page, its own `returnUrl` (the grid it was opened from) included. `expectReturnLinksToPiDetails` compares the named page with the post-intervention URL it was followed from, ignoring parameter order.
- **Where each strategy is tested `[IMPORTANT]`:** the frontend controller unit tests
  (`../bng-metric-frontend/src/server/baseline-habitat-details/controller.test.js`) have a
  `GET` describe for **area** and a `GET (hedgerow strategy)` describe — but **none for
  watercourse**; every watercourse reference in that file is POST/redirect/encroachment
  forwarding. The journey suite's consolidated `AC2–AC13` watercourse panel test is
  therefore the **only** coverage of the watercourse page render anywhere, and it is
  deliberately exhaustive. Keep it that way, and prefer adding assertions to it over
  splitting it back into per-field tests. See `workshop/integration-overlap-ledger.md`
  (chunk 4) for the audit.
- **Client-side dropdown behaviour (area habitats; display-only, no DB writes until Save — `src/client/javascripts/baseline-habitat-details.js`):**
  - **Change condition** — no handler; the new value is simply the visible selection. Distinctiveness, trading rules and the Units row are untouched.
  - **Select a valid habitat type** — `#distinctivenessDisplay` and `#tradingRuleDisplay` update for the new type; the Condition select resets to "Choose condition" and is repopulated for the new type via the conditions proxy (Step 3). Units row is untouched.
  - **Deselect habitat type** ("Choose habitat type") — `#distinctivenessDisplay` and `#tradingRuleDisplay` are cleared; Condition resets to "Choose condition". Units row is untouched.
  - **Select a new broad habitat** — derived displays cleared; the Habitat type select is repopulated for the new broad and reverts to "Choose habitat type"; Condition resets to "Choose condition". Units row is untouched.
  - **Deselect broad habitat** ("Choose broad habitat") — derived displays cleared; Habitat type reverts to "Choose habitat type" (single placeholder option); Condition resets to "Choose condition". Units row is untouched.
- **Client-side dropdown behaviour (hedgerows; display-only, no DB writes until Save):** hedgerows have no broad-habitat dimension, so only Habitat type + Condition are editable.
  - **Change condition** — no handler; the new value is simply the visible selection. Derived displays and the Units row are untouched.
  - **Select a valid habitat type** — `#distinctivenessDisplay` and `#tradingRuleDisplay` update for the new type; the Condition select resets to "Choose condition" (hedgerow types share the same Good/Moderate/Poor condition set, so the options are unchanged but the selection still resets). Units row is untouched.
  - **Deselect habitat type** ("Choose habitat type") — `#distinctivenessDisplay` and `#tradingRuleDisplay` are cleared; Condition resets to "Choose condition". Units row is untouched.
- **Client-side dropdown behaviour (watercourses; display-only, no DB writes until Save — BMD-597):** watercourses have no broad-habitat dimension; Habitat type, Condition, Watercourse encroachment and Riparian encroachment are editable.
  - **Change condition** — no handler; the new value is simply the visible selection. Derived displays and the Units row are untouched.
  - **Select a valid habitat type** — `#distinctivenessDisplay` and `#tradingRuleDisplay` update for the new type; the Condition select resets to "Choose condition" and repopulates via the conditions proxy; both encroachment selects reset to their "Choose …" placeholders and repopulate culvert-aware (Culvert → only "N/A - Culvert"; any other type → the graded options without it).
  - **Deselect habitat type** ("Choose habitat type") — derived displays cleared; Condition resets to "Choose condition"; both encroachment selects reset to their placeholders only. Units row is untouched.
- **Validation (query params):**
  - `featureId` required, must be a valid UUID → 400 if missing or invalid
  - `projectId` required, must be a valid UUID → 400 if missing or invalid
  - BNG Completer role required → redirects to `/auth/forbidden` if missing
  - Unauthenticated (no session) → redirects to `/auth/forbidden`
  - Feature not found → 404
  - Watercourse features are viewable (200) via the registered watercourse strategy (BMD-502); a genuinely unknown feature type → 500 (Boom.badImplementation in strategy lookup)
- **On success:** Renders the habitat details form
- **On error:** 400 for invalid/missing query params; 404 if feature does not exist

---

### Step 2 — Save habitat details `[IMPLEMENTED]`

- **Route:** `POST /baseline-habitat-details`
- **Template:** None on success (redirect). A refused reference re-renders `src/server/habitat-details/habitat-details.njk`.
- **Auth required:** Yes (session + BNG Completer role)
- **Backend endpoint:** `PUT /projects/{projectId}/features/{featureId}` — persists ref (optional; left out, the stored ref is kept) and broadType / habitatType / condition (plus watercourseEncroachment / riparianEncroachment from the watercourse form); recomputes distinctiveness, condition score, habitat units, Complete/Incomplete status and the feature's orange flags (BMD-822/BMD-1114); uses row-level locking with a 5 s timeout; returns `{ type, feature }`. Watercourse saves persist the encroachment selections and recompute units from the engine's encroachment multipliers (BMD-597).
- **Description:** Submits the habitat reference and dropdown selections. Only a reference the user changed is checked and sent, trimmed, so a habitat imported before BMD-1058 can still have its dropdowns saved. Empty dropdowns are sent as null by the frontend. A rename is carried onto the post-intervention rows joined to the feature and onto its stored geometry rows. A save that leaves any required input empty (a deselected dropdown, or a watercourse encroachment) cannot be priced, so the feature is saved with `units: null` and status `Incomplete` (BMD-1070, backend PR #498 — it used to save `0`). Its Units cell on the baseline grid is then blank. **A tree's size class (BMD-1117, backend PR#771):** the frontend sends `treeSize` only when it changed (`treeSizeToSave`). A new size class re-prices the tree: Size becomes that class's area per tree, units are recalculated, the tree is saved Complete, and the area totals move with it. The blank choice is sent as `treeSize: null`, which saves the tree Incomplete with `units: null`. Its saved area is **kept**, so its Size cell on the grid and the size total stay as they were, while the units total drops by its old units. No error is shown. The redirect target is determined by the feature type returned in the backend response.
- **Validation (payload):**
  - `projectId` required UUID
  - `featureId` required UUID
  - `habitatRef` optional string, allow empty string
  - `returnUrl` optional string, allow empty string
  - `broadHabitat` optional string, allow empty string
  - `habitatType` optional string, allow empty string
  - `condition` optional string, allow empty string
  - `watercourseEncroachment` optional string, allow empty string (watercourse form only)
  - `riparianEncroachment` optional string, allow empty string (watercourse form only)
  - `treeSize` optional, `''` or one of Small / Medium / Large / Very large (BNG Service template tree form only; BMD-1117)
  - `comment` optional string, allow empty string (sent only by a page that shows the box; left out, the stored comment is kept) (BMD-1112)
  - `crumb` optional (CSRF token injected by `appForm` macro)
- **On success** (`habitatDetailsDestination(projectId, payload.type, 'baseline')`, `src/server/common/helpers/habitat-details-destination.js`; BMD-1043 — these were anchors on the removed baseline habitat list):
  - Area habitat or tree: Redirects to `/projects/{projectId}/area-baseline`
  - Hedgerow: Redirects to `/projects/{projectId}/hedgerows-baseline`
  - Watercourse: Redirects to `/projects/{projectId}/watercourses-baseline-summary`
- **On error:**
  - **Invalid reference** (blank, whitespace only, U+FFFD or a lone surrogate) → 400. The page re-renders with the summary "You have entered an invalid habitat reference." and inline "Enter a valid habitat reference.", title prefixed `Error:`. The heading keeps the saved ref, the input and dropdowns keep what was submitted, nothing is saved.
  - **More than 99 characters** once trimmed → 400 with "Enter a habitat reference of 99 characters or fewer.", keeping what was typed; nothing is saved (frontend PR#474, BMD-1175). Until then the backend truncated to 100.
  - **Supporting information refused (BMD-1112)** → 400, checked by the frontend before anything is sent, so nothing is saved, including changes to other fields. CRLF/CR line breaks are first turned back into LF, then outer whitespace is trimmed and the length is counted in code points. Over 999 characters → summary "The supporting information is too long.", inline "Supporting information must be 999 characters or less.". U+FFFD or a lone surrogate → summary "The supporting information uses invalid characters.", inline "The supporting information can only use UTF-8 characters.". A comment can break both rules: characters first, then length, each a summary entry linking to `#comment`, after any reference error. Every typed value is kept. An empty or whitespace-only comment is valid and saved as no value. All wording is interim (error-text.yaml `wording: interim`).
  - **Rename onto a ref already in use, legacy template project only** (decision 17 Nov 2026, backend PR#620, frontend PR#482) → backend 422 `HABITAT_REF_IN_USE`, shown as 400 with summary "Another habitat already has this habitat reference." and inline "Enter a habitat reference that no other habitat has." (interim wording), keeping what was typed; nothing is saved. Area habitats are checked within their layer; hedgerows and watercourses are checked together. Keeping a ref never clashes, and imports may still repeat one. On a BNG Service template project the duplicate is saved: its rows join by feature id and parent id, not by ref. The backend decides by the project's own `template` record (`isTemplateUpload`), not the `SERVICE_TEMPLATE_ENABLED` flag, though a template project can only be created with the flag on.
  - **Other backend refusals:** 400 with a ref sent shows the invalid-reference page; 400 without one is an error page; 404 → 404; 409 (lock timeout) → 409; anything else, including 422 out-of-scope distinctiveness → 502. An expired session passes through to sign-in.

---

### Step 3 — Fetch condition options (client-side proxy) `[IMPLEMENTED]`

- **Route:** `GET /api/reference/conditions`
- **Template:** None (JSON response)
- **Auth required:** Yes (session + BNG Completer role)
- **Backend endpoint:** `GET /reference/conditions?habitatType={habitatType}[&featureType=hedgerow|watercourse]` — returns condition options; `featureType` selects the hedgerow or watercourse conditions table instead of area habitats
- **Description:** Thin frontend proxy consumed by client-side JS when the user changes the Habitat type dropdown. Refreshes the Condition select options without a full page reload.
- **Validation (query params):**
  - `habitatType` required, min length 1 → 400 if missing or empty
  - `featureType` optional; must be `'habitat'`, `'hedgerow'`, or `'watercourse'` if provided → 400 otherwise
  - BNG Completer role required → redirects to `/auth/forbidden` if missing
- **On success:** Returns JSON array of condition objects from the backend
- **On error:** Backend returns 4xx or 5xx → 502 Bad Gateway
