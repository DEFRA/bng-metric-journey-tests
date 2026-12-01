# Upload Baseline File User Flow

## Overview

A BNG Completer uploads a GeoPackage (.gpkg) file containing the on-site baseline habitat
data for a project. The file is submitted directly to the CDP Uploader service; the app
then polls for upload status, validates the file via the backend, and routes the user
to the project summary on success (BMD-870 — it was the baseline habitat list before),
or a structured error dropout page on failure.

The baseline and post-intervention upload journeys now share parameterised controllers and
templates (keyed by `HABITAT_UPLOAD_TYPES`); the post-intervention variant is documented in
its own flow doc.

## Entry point

**BMD-850 (frontend PR#207) put a file-type selection page in front of this flow.** Every
"Upload file" button — on the project summary and on each unit-type page — links to
`GET /projects/{id}/upload-file` — **not** straight to the upload form. (Until BMD-1043,
frontend PR#352, the project task list and the baseline habitat list did too; both were
removed.) The user picks
"Baseline Biodiversity Net Gain GeoPackage (.gpkg) file" there and is redirected into Step 1
below with a `returnUrl` query param. See
[`test/flows/upload-file/choose-upload-type.flow.md`](../upload-file/choose-upload-type.flow.md).

The upload form remains directly reachable by URL, so Step 1 is still testable on its own —
but a test that navigates the **UI** now passes through the selection page first.

## Steps

### Step 1 — View file upload form `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/upload-baseline-file?returnUrl={returnUrl}` (`returnUrl` optional)
- **Template:** `src/server/habitat-upload-file/habitat-upload-file.njk` (shared; controller is `createUploadFileController(HABITAT_UPLOAD_TYPES.baseline)`)
- **Auth required:** Yes (session + approved BNG Completer role — Defra ID enrolment status 3, scoped to `currentRelationshipId` when present)
- **Backend endpoints:**
  - `GET /projects/{id}` — fetches project name for the caption
  - `POST /upload/initiate` — creates a CDP upload session; returns `uploadId` and `uploadUrl`
- **Description:** Renders a GOV.UK file-upload form whose `action` points directly to the CDP Uploader URL (not the app). The handler reads and immediately clears any `uploadError` flash from the session (set by previous failed/timed-out attempts) and stores the new `uploadId` in the session as `pendingUploadId`. The response sets `Cache-Control: no-store` to ensure the short-lived upload URL is always fresh. **Back link and Cancel link both navigate to the file-type selection page** — `uploadFileHref(projectId, safeUploadReturnUrl(request.query.returnUrl, projectId))`, i.e. `/projects/{projectId}/upload-file?returnUrl=<safe>` (BMD-850, frontend PR#207). They pointed at `/add-project-details/{projectId}` before that change; that path is now only what the sanitised `returnUrl` **defaults** to when none is supplied. The controller delegates to the shared upload-file factory; upload metadata sent to the CDP Uploader includes `uploadType: 'baseline'`, and backend calls forward the user's Defra ID bearer via `backendRequest` (BMD-511).
- **Validation:** Server-side, none (display-only). If `uploadUrl` is absent the template renders a fallback message ("Unable to start file upload") instead of the form.
- **Client-side validation (progressive enhancement):** `src/client/javascripts/file-upload-validation.js` wires the pure rules in `file-validation-rules.js` into the form. It fires on **form submit — i.e. when Continue is pressed — not when the file is selected** (**changed by BMD-958**, frontend PR#290; it previously validated on the input's `change` event and cleared the selection). Choosing a file now only _clears_ any existing errors. The rules check extension (`.gpkg`), size (100 MB) and filename (≤ 255 chars, `SAFE_FILENAME_RE`), and on failure the handler calls `preventDefault()` and renders a GOV.UK error summary whose entries are links naming each message — which is why the journey tests match the error by link role. Degrades gracefully: with JS off, the server and the filename rule in Step 3 still apply.
- **Route parameters:** `{id}` is **not** validated (no Joi `params` schema on this route). A non-UUID id does not 400 — `GET /projects/{id}` fails, the caption falls back to "Project", and the form still renders. The same applies to `upload-received`. (Contrast `/projects/{id}/upload-file`, which **does** require a uuidv4.)
- **Query parameters:** `returnUrl` is read from `request.query` but is **not** Joi-validated; it is sanitised by `safeUploadReturnUrl` (must start with a single `/`, no `\`), falling back to `/projects/{projectId}/project-summary` (BMD-1043; it was the removed task list).
- **On success:** Renders the file-upload form
- **On error:** Renders the form with the session flash error message in a GOV.UK error summary (then cleared)

---

### Step 2 — Submit file to CDP Uploader `[IMPLEMENTED]`

- **Route:** `POST <uploadUrl>` (external — CDP Uploader service, not this app)
- **Template:** N/A
- **Auth required:** N/A (handled by the CDP Uploader)
- **Backend endpoint:** N/A
- **Description:** The browser submits the multipart form directly to the CDP Uploader. The uploader processes the file and redirects the browser to the `redirect` URL registered at session initiation: `GET /projects/{id}/upload-received`.
- **Validation:** CDP Uploader rejects files that fail MIME-type or size checks; the outcome is reflected as `rejected` status on the status endpoint (resolved in Step 3).
- **On success:** Browser is redirected to `GET /projects/{id}/upload-received`
- **On error:** Upload status becomes `rejected`; handled in Step 3

---

### Step 3 — Poll upload and validation status `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/upload-received`
- **Template:** `src/server/upload-received/upload-received.njk`
- **Auth required:** Yes (session + approved BNG Completer role — Defra ID enrolment status 3, scoped to `currentRelationshipId` when present)
- **Backend endpoints:**
  - `GET /upload/{uploadId}/status` — polls upload status (treats `numberOfRejectedFiles > 0` as `rejected`)
  - **Filename rule (BMD-958)** — before any content validation, the upload metadata is checked
    against `habitatDataSchema`. The filename must be **≤ 255 characters** and match
    `/^[ ._()-]*[a-z0-9][a-z0-9 ._()-]*\.gpkg$/i`: it must end `.gpkg`, contain at least one
    letter or digit in the stem, and may otherwise contain only letters, digits, spaces, dots,
    underscores, hyphens and **round brackets**. BMD-958 **added `(` and `)`** to that set —
    the original pattern was `/^[a-z0-9][a-z0-9 ._-]*\.gpkg$/i`, so a file such as
    `site survey (final).gpkg` used to be rejected and is now accepted. BMD-958 also **dropped
    the leading-alphanumeric requirement** (the `[ ._()-]*` prefix), so `(Baseline).gpkg` is
    now accepted too; an interim build rejected it, which is what sent the ticket back to dev
    on 2026-09-09. Note the set is **round** brackets only — `Baseline [invalid chars].gpkg`
    is still rejected, even though the user-facing copy says "brackets". A rejection produces
    `INVALID_FILENAME` (see Step 4), split out by `makeMetadataError` from the
    `INVALID_FILE_METADATA` it used to share. **The frontend mirrors this exact regex**
    (`src/client/javascripts/file-validation-rules.js`), so an invalid name is normally caught
    in the browser on Continue and never reaches this check — see Step 1.
  - `POST /baseline/validate/{uploadId}` (body: `{ projectId }`) — triggered once status is `ready`; validates the file contents and persists the baseline; forwards the user's Defra ID bearer via `backendRequest`. Content validation includes a distinctiveness-scope check (BMD-352): any habitat — area habitats, hedgerows, or watercourses — whose distinctiveness is **High** or **Very high** is rejected with error code `HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE` (the error names the offending feature ref; allowed bands are Medium, Low, Very low). This drives the structured-error branch below. Content validation also rejects (BMD-883) any habitat that sets **both** "Habitat created in advance/years" and "Delay in starting habitat creation/years" — error code `ADVANCE_AND_DELAY_BOTH_SET` — naming the offending feature refs; use one or the other, not both.
- **Description:** Rendered by the shared `createUploadReceivedController(HABITAT_UPLOAD_TYPES.baseline, validateBaseline)` factory. The template renders a "Checking your file" message with a `<meta http-equiv="refresh" content="5">` tag so the browser re-hits the handler every 5 seconds. On each request the handler checks `pendingUploadId` from the session, polls upload status, and tracks elapsed time in `uploadStartedAt`. Once status is `ready` it calls baseline validation and clears both session keys. The rejected and structured-error branches also set `validationUploadType = 'baseline'` in session (consumed by the shared error-file page). Possible outcomes are listed below.
- **Validation / branching:**
  - `pendingUploadId` missing → redirect to `GET /projects/{id}/upload-baseline-file`
  - Status `rejected` → clear session keys, set empty `baselineValidationErrors` and `baselineValidationErrorsProjectId` in session, redirect to `GET /error-file`
  - Status `ready` + validation invalid + error code is `GPKG_INVALID_FILE` or `GPKG_NOT_A_GEOPACKAGE` → set `uploadError` flash "The selected file must be a GeoPackage (.gpkg)" → redirect to upload form
  - Status `ready` + validation invalid + **text-value check** (BMD-1175, backend PR#615, 2026-11-11) → the same structured-error branch. It runs right after the format gate and before every feature rule, on legacy and BNG Service template files alike, whatever the service-template flag. `TEXT_TOO_LONG`: a text value over its limit, counted in characters once trimmed (99 for a ref, Parent Ref, Location and every drop-down or filled-in column; 255 for Spatial risk category; 999 for a comment and the other Red Line Boundary details). `VALUE_NOT_ALLOWED`: a drop-down or filled-in value its column's list does not offer (bng-library `TEMPLATE_ALLOWED_VALUES`). A blank (`NULL`, `''`, `Null`) is not checked. Because it runs first, **a fixture built for a later rule must carry only listed words**, or it is refused here instead: legacy Urban Trees take Tree Type `Native` / `Non-native`, Rural or Urban Tree `Urban tree` / `Rural tree` and Category `Existing` / `Newly Planted` (harness PR#222; `rewrite_template_tree_words()` in `test/example-files/fixture-mutations.py`). Both codes use the `list` layout; their copy comes from frontend PR#474.
  - Status `ready` + validation invalid + other error codes (e.g. `HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE`, `PARCEL_OVERLAPS`, `AREA_PARCELS_OUTSIDE_REDLINE`) → store structured `baselineValidationErrors` and `baselineValidationErrorsProjectId` in session → redirect to `GET /error-file`
  - Status `ready` + validation passes → redirect to `GET /projects/{id}/project-summary` (**changed by BMD-870** — see below)
  - Elapsed > 120 seconds → clear session keys, set `uploadError` flash "The file check timed out. Please try again." → redirect to upload form
  - Any other status (e.g. `pending`, `unknown`, `error`) → re-render the polling page
- **On success:** Redirects to `GET /projects/{id}/project-summary`

  **BMD-870 (frontend PR#219, 2026-08-14).** This was `GET /projects/{id}/baseline-habitat-list` until BMD-870. `HABITAT_UPLOAD_TYPES.baseline` gained `successRoute: 'project-summary'`, and the shared received-controller now redirects to `` `/projects/${projectId}/${uploadType.successRoute ?? uploadType.listRoute}` ``. BMD-1043 (frontend PR#352) gave the post-intervention upload type the same `successRoute` and removed both `listRoute`s, so both uploads now land on the summary.

  The summary renders for any project with a baseline (BMD-852 widened its guard from baseline-only), so this redirect always lands on a rendered page. Backend BMD-850 (`a2f2985`) additionally deletes `postIntervention` from the project JSONB on baseline replacement, so a replacement returns the project to the summary's baseline-only variant. See [`../project-management/project-summary.flow.md`](../project-management/project-summary.flow.md).

- **On error:** Redirects to `GET /error-file` (structured errors) or `GET /projects/{id}/upload-baseline-file` (format / timeout flash errors)

---

### Step 4 — View validation error dropout page `[IMPLEMENTED]`

- **Route:** `GET /error-file`
- **Template:** `src/server/error-file/index.njk`
- **Auth required:** Yes (session required)
- **Backend endpoint:** None
- **Description:** The page is shared by the baseline and post-intervention flows. It reads
  `validationUploadType` from the session to select the upload type (defaulting to baseline),
  then reads that type's structured-error array and projectId — for baseline these remain
  `baselineValidationErrors` and `baselineValidationErrorsProjectId`. It clears all upload-type
  session keys immediately so a refresh does not re-display stale data. The page then renders
  one of three layouts depending on the error array:
  1. **Exactly one error (BMD-405):** a dedicated single-error page whose H1 and body copy are
     resolved per error code (`error-file/single-error-copy.js`, copy verbatim from the BMD-405
     ACs). Four variants:
     - `text` — `HABITAT_REF_MISSING`, `HABITAT_REF_INVALID_CHARACTERS` and, with the
       service-template flag on, `LEGACY_TEMPLATE_NOT_ACCEPTED`: H1 + H2 + one sentence, no inline
       link; keeps the "Upload a different file" button and "Back to project" link (frontend
       PR #452).
     - `standard` — H1 (personalised with the offending feature ref(s) for
       `AREA_PARCELS_INVALID_GEOMETRY`, `PARCEL_OVERLAPS`, `AREA_PARCELS_TOO_SMALL`,
       `AREA_PARCELS_OUTSIDE_REDLINE`, `HEDGEROWS_OUTSIDE_REDLINE`,
       `WATERCOURSES_OUTSIDE_REDLINE`; otherwise
       "Your Geopackage (.gpkg) file contains an error") plus an instruction sentence ending in
       an inline "upload a new file" link back to the upload form. When projectId is unknown the
       link is dropped and the sentence is closed with a full stop.
     - `PARCEL_OVERLAPS` specifically falls back to different body copy ("Some parcels in this
       file are overlapping. Draw the affected parcels again and…") — not the generic catch-all
       — when the sample doesn't carry both `feature_ref_a`/`feature_ref_b` (or `_a`/`_b` `fid`)
       values, keeping the generic H1 in that case too.
     - `distinctiveness` — `HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE` renders H1 "Very high and high
       distinctiveness habitats are not yet included in this service" and a link to the statutory
       biodiversity metric tool on GOV.UK (opens in a new tab).
     - `placeholder` — `REDLINE_OUTSIDE_ENGLAND`, `REDLINE_AREA_TOO_LARGE`,
       `IGGIS_OUTSIDE_REDLINE`, `TREES_OUTSIDE_REDLINE`, `AREA_SUM_MISMATCH` render
       "PLACEHOLDER (AWAITING UCD)" + the raw backend message, pending BMD-592.
     - `INVALID_FILENAME` (**BMD-958**, frontend PR#236 / backend PR#280, 2026-08-24) — the
       uploaded file's _own name_ was rejected. Copy: "The file name contains characters we
       cannot accept. Rename the file using letters, numbers, spaces, hyphens, underscores or
       brackets and …". It is the **only** entry that overrides the shared link text, closing
       with **"upload the renamed file"** rather than "upload a new file" — a test matching the
       usual link text will not find this one.
     - `GPKG_TOO_MANY_FEATURES` (**BMD-869**, frontend PR#274, 2026-09-10) — the file is too big
       for the service to check, not broken. The backend pushes this from
       `geopackage-internals-validate-features.js` against `VALIDATION_MAX_FEATURE_COUNT`.
       Like the distinctiveness entry it carries **its own H1** — "Your Geopackage (.gpkg) file
       contains too many features" — not the shared `GEOPACKAGE_ERROR_H1`, deliberately, because
       nothing is wrong with the file and "contains an error" would say the wrong thing. Without
       this entry it fell through to the catch-all and sent users off renaming columns that were
       perfectly correct.

       The help text is **count-dependent and has two forms**. `featureCount` and
       `maxFeatureCount` ride on `error.details` (not parsed back out of the message), formatted
       with `toLocaleString('en-GB')` — so **thousands separators are expected**: "This file
       contains 250,000 features. This service can check up to 100,000." When either count is
       missing the sentence still has to stand up, and degrades to "This file contains more
       features than this service can check." A locator asserting the numeric form against a
       backend that stopped sending `details` will fail on the fallback, and vice versa.

       **Renamed in flight:** this code was `GPKG_TOO_MANY_PARCELS` until frontend PR#301
       (2026-09-18); the backend emits `GPKG_TOO_MANY_FEATURES`
       (`src/validation/geopackage/errors.js`). Nothing should still reference the old name.
       The limit is configurable per environment via `VALIDATION_MAX_FEATURE_COUNT`, and **zero
       turns the check off entirely** — so this error is not reachable by fixture alone unless
       the deployed environment has a non-zero limit below the fixture's feature count.

     - Any unmapped code falls back to the AC1 catch-all copy ("The layer names and column names
       do not match what is required by Natural England…"). Note `INVALID_FILE_METADATA`, the
       sibling code `INVALID_FILENAME` split off from, still lands here: it now means the
       document _structure_ is wrong, which the user cannot act on by renaming.
     - The page title is set to the single-error H1. The exactly-one check runs on the
       de-duplicated `visibleErrors` list (fixed in frontend PR#160) — i.e. it is judged
       **after** the sliver-suppression rule below, since `AREA_PARCELS_OUTSIDE_REDLINE`
       always co-fires with a correlated `SLIVERS_OUTSIDE_REDLINE` for the same escaping
       geometry, and checking the raw array left AC10's personalised copy unreachable.
     - **Where this is tested.** `resolveSingleErrorCopy` is a pure function, unit-tested
       exhaustively over all 21 error codes in
       `../bng-metric-frontend/src/server/error-file/single-error-copy.test.js` — including
       codes no GeoPackage fixture can reach alone (`SLIVERS_OUTSIDE_REDLINE`,
       `IGGIS_OUTSIDE_REDLINE`, `TREES_OUTSIDE_REDLINE`, `REDLINE_AREA_TOO_LARGE`,
       `AREA_PARCELS_TOO_SMALL`) and the `PARCEL_OVERLAPS` missing-ref fallback above.
       The journey suite therefore carries **one upload per rendered variant**
       (standard, catch-all, personalised, placeholder) to prove the resolver is wired
       into the page, not one per code. Do not add a fixture-backed journey test for a
       code purely to assert its copy — extend the unit test instead.
  2. **Multiple errors:** GOV.UK error summary plus error blocks grouped by error code; each block
     renders a heading, an optional note (e.g. allowed distinctiveness bands, display-mapped
     "V.High" → "Very high"), and a bulleted list of offending features with an "… and N more"
     tail when the backend truncated the sample. `AREA_PARCELS_TOO_SMALL` lists each offending
     parcel with its measured area (e.g. "Feature Ref H002 — ~0.81 sq m"). Suppression rule: when
     `AREA_PARCELS_OUTSIDE_REDLINE` is present, `SLIVERS_OUTSIDE_REDLINE` errors are hidden.
     **Where this is tested.** The block headings are the backend's own `error.message`, split
     on `': '` and rendered verbatim — they are built and unit-tested in
     `../bng-metric-backend/src/validation/geopackage/postgis/error-builders.js` /
     `error-builders.test.js`, and each underlying rule is detected against a real PostGIS in
     `../bng-metric-backend/integration-tests/postgis-validate-baseline-layers.test.js`. The
     "… and N more" truncation is unit-tested in
     `../bng-metric-frontend/src/server/error-file/controller.test.js`. The journey suite carries
     a parcel-level and a redline-level upload for this layout, plus the `AREA_PARCELS_TOO_SMALL`
     per-parcel detail rendering and the sliver-suppression rule — not one upload per gate.
  3. **Empty array (e.g. rejected upload):** generic "We couldn't accept your file" message.
     All layouts offer "Upload a different file" (back to the upload form) and "Back to project"
     links when `projectId` is known, or "Back to start" otherwise.
- **Validation:**
  - Session error array absent or empty → generic fallback message
  - Exactly one visible error (post-suppression) → single-error layout (per-code copy); two or
    more → grouped blocks layout
  - `projectId` absent → project-specific action links replaced with a "Back to start" root link,
    and the single-error inline upload link is trimmed to a plain sentence
- **On success:** Renders the error dropout page
- **On error:** N/A

---

### Schema mismatches short-circuit the feature gates — BMD-910 `[IMPLEMENTED]`

Backend PR#268 (`8f6687f`, 2026-08-20) rewrote the GeoPackage parse layer into a **single-pass reader** (`src/validation/geopackage/read-feature-tables.js`), which reads each layer's geometry types and its decoded geometry together instead of opening the file twice.

A consequence nobody documented: **the feature-count gates only run once the layer opens successfully.** They read `table.geometryTypes`, which the reader produces only after `gpkg_geometry_columns` resolves. So when a layer's registered geometry column is wrong — wrong type, wrong count, missing — the schema mismatch is reported _on its own_, and the derived "zero features found" error that used to accompany it never fires.

Observed changes, both confirmed on 2026-09-01:

| Upload                                                | Before                                                                               | Now                                                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Baseline, habitats layer with incorrect geometry      | `Layer "Habitats" baseline mismatch` **+** `Zero area habitat parcels in GeoPackage` | mismatch only                                                                                    |
| Post-intervention, RLB layer with wrong geometry type | type mismatch **+** `Zero red line boundaries in GeoPackage (expecting one)`         | mismatch only — which drops the page from the **multi-error** layout to the **single-error** one |

**The file is still rejected in both cases.** What disappeared is a consequence of the root cause, not the rejection — arguably an improvement, since the user saw a cascade where there was one fault. Worth confirming with the team that it was intended, because it was never called out in the PR.

**Testing impact.** A rejection test that asserts the _number_ of errors, or the multi-error layout, can flip to the single-error layout without the upload becoming any more valid. Assert the root-cause message rather than a derived one.

---

### A baseline upload ignores Created rows — BMD-1056/BMD-1066 `[IMPLEMENTED]`

Since backend PR#478 (2026-10-13) a baseline file is read as the baseline side of a combined
file: every row whose `Retention Category` is **Created** is skipped, because a Created habitat
has no pre-development baseline (`isBaselineRow` in `src/services/upload/baseline-rows.js`).
Every other row is kept, including one whose Baseline type is blank or a placeholder, so the
user can complete it.

So a baseline fixture that carries a `Retention Category` column stores fewer features than it
has rows. `Baseline - no hedgerows.gpkg` has 50 habitats, 7 of them Created, so the area
baseline lists **43** habitats plus 25 trees = **68** rows, not 75.

The opposite direction is in
[`upload-post-intervention-file.flow.md`](../upload-post-intervention/upload-post-intervention-file.flow.md):
a post-intervention upload now derives and **replaces** the baseline.

---

### Replacing a baseline discards post-intervention data — BMD-850 `[IMPLEMENTED]`

Backend BMD-850 (PR#219) changed `setProjectBaseline`
(`bng-metric-backend/src/db/persist-project.js`) to write the new baseline **and delete the
`postIntervention` key** in a single JSONB update (`${withBaseline} - 'postIntervention'`),
alongside the geometry cleanup in the same upload transaction. Previously the stored
post-intervention document was re-enriched against the new baseline
(`re-enrich-stored-post-intervention.js`, now deleted).

So a **second successful baseline upload wipes any post-intervention data already imported**
for that project. Visible effects:

- The project summary's unit-type sections offer the "Upload on-site post intervention
  file" link again in place of their post-intervention links.
- The post-intervention nav children and pages have no data to list.

The selection page used to warn about this with "Uploading a file will overwrite any previous
files you have uploaded."; BMD-1056 (frontend PR#377, 2026-10-13) removed that line, and the
post-intervention option no longer needs a baseline first. A test that uploads a baseline into a project that already
has post-intervention data must expect the post-intervention side to be **gone**, not
recalculated.

The replacement is wholesale on the baseline side too: the stored document is overwritten by
the new file's habitats (featureIds are carried forward by `ref`, but the habitat set itself
comes from the new upload). Re-uploading the _same_ fixture therefore proves nothing about
which file won — a replacement test must upload a **different** valid file and assert the new
file's data renders.

---

### A failed re-upload leaves the stored baseline intact — BMD-850 AC10 `[IMPLEMENTED]`

Validation runs **before** any write: `POST /baseline/validate/{uploadId}` only reaches
`setProjectBaseline` once the GeoPackage passes, so a file that drops out to `/error-file`
never touches the project. For a project that already holds a baseline this means the
previous data survives the failed attempt untouched — same habitats, same units, summary
results still rendered — and the post-intervention document (if any) survives with it, because the
`- 'postIntervention'` deletion is part of the same skipped write.

Worth pinning in a browser test rather than trusting by inspection: the destructive write and
the validation gate live in the same transaction, so a re-ordering there would silently wipe
a user's data on a bad upload.

---

### Sliver and area checks — what BMD-882 changed `[IMPLEMENTED]`

Backend BMD-882 (PR#185, frontend PR#190) removed one of three related rules. The
distinction matters when choosing a fixture, because two of them fire on the same
geometry from opposite directions:

| Rule                      | Status                   | What it means                                                                                                                             |
| ------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `SLIVERS_INSIDE_REDLINE`  | **removed** (BMD-882)    | Was a _derived_ check: tiny gaps inside the boundary no parcel covered, flagged at `0 < area < 1 m²`. Redundant — see `AREA_SUM_MISMATCH` |
| `SLIVERS_OUTSIDE_REDLINE` | kept, unchanged          | Scraps of parcel geometry poking **outside** the boundary, `> 0.5 m²`. Reported by WKT location, not by parcel                            |
| `AREA_SUM_MISMATCH`       | kept, unchanged          | `abs(sum(parcel areas) − redline area) > 0.5 m²`. This is what now catches unmapped regions, so removing the derived check loses nothing  |
| `AREA_PARCELS_TOO_SMALL`  | kept (the real "sliver") | A parcel **supplied in the file** whose own footprint is `< 1 m²`. Area only — shape is not measured, so a long thin parcel passes        |

Two consequences for tests:

- **A gap below the 0.5 m² tolerance is now accepted.** Both sides of this change are
  pinned in the backend rather than the browser — see _"accepts a small gap left between
  the parcels and the redline"_ and _"detects area sum mismatch"_ in
  `../bng-metric-backend/integration-tests/postgis-validate-baseline-layers.test.js`.
  The journey-level pair (fixtures `Baseline - tiny gap between parcels.gpkg` and
  `Baseline - area sum mismatch.gpkg`) was retired in the integration-overlap workshop;
  both fixtures were removed with it.
- **`AREA_PARCELS_TOO_SMALL` cannot currently reach the single-error layout.** The only
  fixture, `Baseline - parcel too small.gpkg`, leaves the shortfall uncompensated, so
  `AREA_SUM_MISMATCH` co-fires and the grouped multi-error layout renders instead. That
  grouped rendering — including the per-parcel `Feature Ref X — ~0.7 sq m` detail list —
  is covered at journey level; the rule itself is covered in the backend.

### Habitat reference rules — BMD-1058 `[IMPLEMENTED]`

Backend PR#475 and frontend PR#375 (2026-10-09) changed how the Parcel Ref is handled on
the area habitat, hedgerow and watercourse layers. Urban trees keep their own Tree Ref and
are not checked. The rules are the same for a post-intervention file.

| Rule                             | Outcome                                                                                                                                                                                                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `HABITAT_REF_MISSING`            | Dropout. A ref that is NULL, empty or only spaces. **One** collated error for every such habitat, on every layer. Single-error page, `text` variant: H1 "There is a problem with your project", H2 "Habitat parcels", body "Your file contains a habitat with no habitat reference." |
| `HABITAT_REF_INVALID_CHARACTERS` | Dropout. A ref that is not valid UTF-8, or holds U+FFFD. One collated error. `text` variant: same H1 and H2, body "This habitat reference contains characters that are not allowed."                                                                                                 |
| Trim                             | Leading and trailing spaces are removed before the ref is saved (`cleanHabitatRef`)                                                                                                                                                                                                  |
| Length                           | A ref over 99 characters (once trimmed) is refused with `TEXT_TOO_LONG` (BMD-1175, backend PR#615). Until then a ref over 100 characters was saved as its first 100                                                                                                                  |
| Duplicates                       | **Allowed.** `DUPLICATE_HABITAT_REF` was deleted, so habitats may share a ref                                                                                                                                                                                                        |

The copy for both dropouts comes from the BMD-1110 dropout spreadsheet (frontend PR #452).

**Where this is tested.**

- The rules themselves are covered by backend unit tests: `habitat-ref-check.test.js`, and
  the trim/truncate cases in `extract-habitat-data.test.js` and
  `extract-post-intervention.test.js`.
- The journey suite carries one real-file upload per dropout code. These are the only
  tests that show a real file reaching the page:
  - `HABITAT_REF_INVALID_CHARACTERS` → `Baseline - habitat ref invalid UTF-8 bytes.gpkg`
  - `HABITAT_REF_MISSING` → `Baseline - missing habitat refs on every layer.gpkg`, which
    also proves the collation: four habitats on three layers give one error
  - duplicates allowed → `Baseline - duplicate habitat ref.gpkg`, which now uploads
- Trim and truncate are checked on the details pages, in
  `test/specs/habitat-details/baseline-habitat-details.spec.js`.
- The grid display (first 10 characters, then "…") is checked in
  `test/flows/project-management/area-baseline.flow.md`.

### Import normalisation — BMD-1059 `[IMPLEMENTED]`

Backend PR#476 (2026-10-13) normalises each habitat's attributes **after** validation passes and before enrichment (`normaliseImportedDocument`, called from `save-upload-for-project.js`). It never causes a dropout. The upload succeeds, and the affected features land as **Incomplete**.

| Field                                                              | Rule                                                                                                                                          |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Broad habitat, habitat type, condition (every layer)               | Blank, missing or not in the engine reference data → saved as `null`. A condition prefix is stripped first                                    |
| Watercourse and riparian encroachment                              | Blank, missing or unrecognised → `null`. It no longer counts as "no encroachment, ×1", so the feature is Incomplete and its units are cleared |
| Null broad habitat (area habitats, trees)                          | Also nulls the habitat type                                                                                                                   |
| Null habitat type                                                  | Also nulls condition, plus both encroachments on watercourses                                                                                 |
| Null habitat type on the proposed side of a Post intervention file | Also nulls strategic significance, advance years and delay years                                                                              |

A post-intervention file gets the same normalisation on both its `baseline` and `proposed` sides. Whether a type is valid for its broad habitat is a separate check (BMD-1060). Logging the nulled values is deferred to BMD-1072. Covered by backend `normalise-imported-attributes.test.js` and `integration-tests/import-attributes.test.js` (real files, never rendered). One journey test shows what the user sees: `watercourses-baseline.spec.js`, "blank encroachment on import", using `Baseline - blank riparian encroachment.gpkg`. Since BMD-1175 an unrecognised encroachment is refused at upload with `VALUE_NOT_ALLOWED`, so only a blank one reaches this normalisation. The upload is accepted, and the watercourse has no units and an empty select (see [watercourses-baseline.flow.md](../project-management/watercourses-baseline.flow.md)). The other layers and the Post intervention side run through the same normaliser function, so they are variants with no journey test of their own.

---

### The BNG Service template run — BMD-1088 `[IMPLEMENTED]`

With `SERVICE_TEMPLATE_ENABLED=true` the baseline upload takes only a BNG Service template file, read for its Red Line Boundary and Baseline tables. The happy path (`small-site-baseline.gpkg`), replacing a baseline (`default-site-baseline.gpkg`, `default-site.gpkg`, then `small-site-baseline.gpkg`: HG010 gone), a failed replacement (`vertical-area-missing.gpkg` over the small site: refused on "This vertical area habitat V004 contains an error", HG001 and HG005 kept, and HG010, which only the refused file has, not stored), cross-user access, no pending upload, the format error and CDP Uploader rejection run in both runs with the run's files. The legacy file checks (structural, parcel size, slivers, distinctiveness, field and geometric checks, the single-error drop-outs) and the filename rule are `@legacy-only`: they show legacy checks, or a rule that runs before the file is read, the same for either template. What a BNG Service template file can get wrong at upload is in [the post-intervention flow](../upload-post-intervention/upload-post-intervention-file.flow.md). Among the BNG Service template file checks (`@service-template-only`), two show the drop-out page's two layouts for one code: `crossed-parcel-alone-baseline.gpkg`, H002's outline crossing itself with nothing else wrong, reaches the page that names the parcel ("This parcel H002 contains an error"), and `distinctiveness-out-of-scope-and-comment-invalid.gpkg`, out-of-scope habitats with a comment that is not valid UTF-8, the problems list, where they are listed under "Allowed distinctiveness: Medium, Low and Very low.". The service does not accept irreplaceable habitats (`IRREPLACEABLE_HABITAT`): `irreplaceable-tree.gpkg`, `irreplaceable-area-habitat.gpkg` and `irreplaceable-area-habitat-blank.gpkg` (a woodland left blank), each with nothing else wrong, reach the service eligibility page, which sends the user to the metric tool; `irreplaceable-area-habitat-and-comment-invalid.gpkg`, the woodland marked Yes with a comment that is not valid UTF-8, reaches the problems list, which names it "Area Habitats Baseline H002 — Other woodland; broadleaved".

### Landing — project summary (separate flow)

On a successful upload the user lands on `GET /projects/{id}/project-summary` (BMD-870; it was `GET /projects/{id}/baseline-habitat-list` before, a page BMD-1043 removed). That page, the unit-type baseline pages that list the habitats, and the habitat-detail edit journey are documented in their own flow docs and are **out of scope** for this flow:

- `test/flows/project-management/project-summary.flow.md` — the landing page for every project
- `test/flows/project-management/area-baseline.flow.md`, `hedgerows-baseline.flow.md`, `watercourses-baseline.flow.md` — the baseline grids
- `test/flows/habitat-details/habitat-details.flow.md` — edit a baseline habitat detail
