# Upload Post-intervention File User Flow

## Overview

A BNG Completer uploads a GeoPackage (.gpkg) file containing the on-site post-intervention
habitat data for a project. The file is submitted directly to the CDP Uploader service; the
app then polls for upload status, validates the file via the backend, and routes the user to
the project summary on success (BMD-1043, frontend PR#352 — it was the post-intervention
habitat list, now removed), or a structured error dropout page on failure.

This flow shares its controllers and templates with the baseline upload flow via the
`HABITAT_UPLOAD_TYPES.postIntervention` configuration; only the routes, session keys, backend
path, and page copy differ. The baseline variant is documented in
`test/flows/upload-baseline/upload-baseline-file.flow.md`.

An acceptance-criteria coverage matrix for this flow — mirrored from the baseline ACs by
workshop title and reconciled against the live implementation — lives alongside this doc in
[`upload-post-intervention-file.ac.md`](upload-post-intervention-file.ac.md).

## Entry point

**BMD-850 (frontend PR#207) put a file-type selection page in front of this flow.** Since
BMD-1043 (frontend PR#352) the flow is entered from the project summary or a unit-type page:
every "Upload file" button, and the summary's "Upload on-site post intervention file" link
(shown in each unit-type section while `project.postIntervention` is absent), links to
`GET /projects/{id}/upload-file`. Before BMD-1043 the entry was the project task list's
"On-site post intervention habitats" row and, once uploaded, the post-intervention habitat
list's "Upload a different file" button — both pages were removed.

On the selection page the user picks "Post-intervention" (the label since BMD-1056, frontend
PR#377) and is redirected into Step 1 with a `returnUrl` query param. See
[`test/flows/upload-file/choose-upload-type.flow.md`](../upload-file/choose-upload-type.flow.md).

**No baseline is needed first** (BMD-1056, frontend PR#377, 2026-10-13). The selection page
used to reject post-intervention for a project with no baseline ("Upload a baseline file before
uploading a post intervention file"). That check is gone: the post-intervention file carries
the baseline, and the backend derives it on import. See
[A post-intervention upload derives and replaces the baseline](#a-post-intervention-upload-derives-and-replaces-the-baseline--bmd-1056bmd-1066-implemented)
below.

## Steps

### Step 1 — View file upload form `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/upload-post-intervention-file?returnUrl={returnUrl}` (`returnUrl` optional)
- **Template:** `src/server/habitat-upload-file/habitat-upload-file.njk` (shared; controller is `createUploadFileController(HABITAT_UPLOAD_TYPES.postIntervention)`)
- **Auth required:** Yes (session + approved BNG Completer role — Defra ID enrolment status 3, scoped to `currentRelationshipId` when present)
- **Backend endpoints:**
  - `GET /projects/{id}` — fetches project name for the caption
  - `POST /upload/initiate` — creates a CDP upload session; returns `uploadId` and `uploadUrl`
- **Description:** Renders the shared GOV.UK file-upload form whose `action` points directly to the CDP Uploader URL (not the app). The handler reads and immediately clears any `postInterventionUploadError` flash from the session and stores the new `uploadId` as `postInterventionPendingUploadId`. The response sets `Cache-Control: no-store`. Page title is "Upload Post-intervention File"; the instruction text references post-intervention habitat parcels. Upload metadata sent to the CDP Uploader includes `uploadType: 'postIntervention'`. Backend calls forward the user's Defra ID bearer via `backendRequest`. **Back link and Cancel link both navigate to the file-type selection page** — `uploadFileHref(projectId, safeUploadReturnUrl(request.query.returnUrl, projectId))`, i.e. `/projects/{projectId}/upload-file?returnUrl=<safe>` (BMD-850, frontend PR#207). They pointed at `/add-project-details/{projectId}` before that change; that path is now only what the sanitised `returnUrl` **defaults** to when none is supplied.
- **Validation:** Server-side, none (display-only). If `uploadUrl` is absent the template renders a fallback message ("Unable to start file upload") instead of the form.
- **Client-side validation (progressive enhancement):** `src/client/javascripts/file-upload-validation.js` wires the pure rules in `file-validation-rules.js` into the form. It fires on **form submit — i.e. when Continue is pressed — not when the file is selected** (**changed by BMD-958**, frontend PR#290; it previously validated on the input's `change` event and cleared the selection). Choosing a file now only _clears_ any existing errors. The rules check extension (`.gpkg`), size (100 MB) and filename (≤ 255 chars, `SAFE_FILENAME_RE`), and on failure the handler calls `preventDefault()` and renders a GOV.UK error summary whose entries are links naming each message — which is why the journey tests match the error by link role. Degrades gracefully: with JS off, the server and the filename rule in Step 3 still apply.
- **Route parameters:** `{id}` is **not** validated (no Joi `params` schema on this route, unlike `/projects/{id}/upload-file`, which requires a uuidv4). A non-UUID id does not 400 — `GET /projects/{id}` fails, the caption falls back to "Project", and the form still renders. The same applies to `post-intervention-upload-received`.
- **Query parameters:** `returnUrl` is read from `request.query` but is **not** Joi-validated; it is sanitised by `safeUploadReturnUrl` (must start with a single `/`, no `\`), falling back to `/projects/{projectId}/project-summary` (BMD-1043; it was the removed task list).
- **On success:** Renders the file-upload form
- **On error:** Renders the form with the session flash error message in a GOV.UK error summary (then cleared)

---

### Step 2 — Submit file to CDP Uploader `[IMPLEMENTED]`

- **Route:** `POST <uploadUrl>` (external — CDP Uploader service, not this app)
- **Template:** N/A
- **Auth required:** N/A (handled by the CDP Uploader)
- **Backend endpoint:** N/A
- **Description:** The browser submits the multipart form directly to the CDP Uploader. The uploader processes the file and redirects the browser to the `redirect` URL registered at session initiation: `GET /projects/{id}/post-intervention-upload-received`.
- **Validation:** CDP Uploader rejects files that fail MIME-type or size checks; the outcome is reflected as `rejected` status on the status endpoint (resolved in Step 3).
- **On success:** Browser is redirected to `GET /projects/{id}/post-intervention-upload-received`
- **On error:** Upload status becomes `rejected`; handled in Step 3

---

### Step 3 — Poll upload and validation status `[IMPLEMENTED]`

- **Route:** `GET /projects/{id}/post-intervention-upload-received`
- **Template:** `src/server/upload-received/upload-received.njk` (shared)
- **Auth required:** Yes (session + approved BNG Completer role — Defra ID enrolment status 3, scoped to `currentRelationshipId` when present)
- **Backend endpoints:**
  - `GET /upload/{uploadId}/status` — polls upload status (treats `numberOfRejectedFiles > 0` as `rejected`)
  - `POST /post-intervention/validate/{uploadId}` (body: `{ projectId }`) — triggered once status is `ready`; validates and persists the post-intervention data; forwards the user's Defra ID bearer via `backendRequest`
- **Backend content validation (post-intervention specifics):** the validate route runs the same pipeline as baseline but with `projectDocumentKey: 'postIntervention'`, which changes:
  - **Filename rule (BMD-958, frontend PR#236 / backend PR#280, 2026-08-24)** — checked before any content validation, and identical for both upload types. Filename must be **≤ 255 characters** and match `/^[a-z0-9][a-z0-9 ._()-]*\.gpkg$/i` — starting alphanumeric, ending `.gpkg`, otherwise letters, digits, spaces, dots, underscores, hyphens and **brackets**. BMD-958 **added `(` and `)`**, so `site survey (final).gpkg` is now accepted where it previously rejected. Failure yields the new `INVALID_FILENAME` code rather than `INVALID_FILE_METADATA`, split out by `makeMetadataError` so the one problem the user can actually fix — rename the file — gets its own copy.
  - **Distinctiveness scope** — `checkHabitatDistinctiveness` reads the **Proposed\*** columns (not Baseline\*); High / V.High area habitats, hedgerows or watercourses reject with `HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE`. The BMD-1058 habitat reference rules apply unchanged: `HABITAT_REF_MISSING` and `HABITAT_REF_INVALID_CHARACTERS` reject, while refs are trimmed and may be shared. A ref over 99 characters is refused with `TEXT_TOO_LONG` (BMD-1175), and the BMD-1175 text-value check runs first on this file too (see _Step 3_ in `test/flows/upload-baseline/upload-baseline-file.flow.md`). `DUPLICATE_HABITAT_REF` no longer exists (backend PR#475). See _Habitat reference rules — BMD-1058_ in `test/flows/upload-baseline/upload-baseline-file.flow.md`. A post-intervention feature links to its baseline on the cleaned ref.
  - **Advance and delay timing (BMD-1060, backend PR #498)** — `ADVANCE_AND_DELAY_BOTH_SET` no longer exists, so a file is no longer rejected for its timing. On import, a Created or Enhanced feature with **both** advance and delay above 0 has both saved as null (BMD-1060 AC3), and one with both null keeps them null (AC4). Timing on Retained and Lost features is redundant and is cleared (AC5). An explicit 0/0 is valid and still priced. A Created/Enhanced feature left without timing cannot be priced, so it is saved with `units: null` and status `Incomplete` (BMD-1070). Its grid Units cell shows `0.00` on a Created area, hedgerow or watercourse (BMD-1048 PO ruling, frontend PRs #465 and #502) on an Enhanced area or hedgerow (BMD-1046, frontend PR #532) and on an Enhanced watercourse (BMD-1047, frontend PR #541), display only with the stored units null.
  - **Retention Category (BMD-534)** — values are normalised (a leading "N. " list prefix is stripped). Area habitats with `Lost` are mapped to `Created`; hedgerows, watercourses and trees with `Lost` are **excluded** from the saved document and from sizing. Any other value derives to `null`, which fails `postInterventionDataSchema` (`retentionCategory` required, one of Retained / Created / Enhanced) → `INVALID_FILE_METADATA` with `valid: false` → structured-error branch → `/error-file`, where it hits the catch-all "layer names and column names" copy.
  - **Unenhanceable baseline (BMD-1182, backend PR #544, frontend PR #420)** — on import, any Enhanced feature whose baseline (its linked parent, or its own Baseline columns) is a Medium habitat in Good condition (area, hedgerow, watercourse; individual trees have their own code, below), a Very Low hedgerow, or a Low hedgerow in Good condition with no Medium target rejects the **whole file** with `BASELINE_NOT_ENHANCEABLE` → `/error-file`. The error's `details.sample` carries every offender (capped at 50, with the total in `details.count`), including its proposed side (backend PR #572). The single-error page does not display them (frontend PR #447). It runs before the per-feature nulling of invalid enhancements, which still applies to enhancements that are merely not valid for their baseline. All rules except Very Low hedgerow are `mvsOnly` (they go once the service takes High / Very High habitats). An individual tree in Good condition is refused with its own code, `TREE_NOT_ENHANCEABLE` (BMD-1172, backend PR #651, frontend PR #520): a Good tree has no better condition and no higher-distinctiveness type, so the page lists each tree and says to record it as Retained, or lost and Created in a lower condition. A file with both gets both errors (backend `refuse-unenhanceable-baselines.test.js` › _refuses a file with both with an error for each_). Two errors leave the single-error "Service eligibility" page, so the page is the problems list, **"We couldn't accept your post-intervention file"**, with a block for each: `BASELINE_NOT_ENHANCEABLE`'s heading with each habitat by its baseline type and condition, and the tree heading with each tree (frontend `error-file/controller.test.js` › _errorBlocks_ tests for each code). No journey fixture breaks both rules, so the journey tests cover each code alone.
  - **Incomplete baseline (BMD-1195, backend PR #624, frontend PR #487)** — once the baseline is derived from the file and enriched, any area habitat, hedgerow or watercourse in it with status `Incomplete` rejects the **whole file** with `BASELINE_HABITATS_INCOMPLETE` → `/error-file`, and nothing is saved. Incomplete means a value its units need is missing, or one the import nulls as invalid for its type: a Culvert accepts only Poor condition, so a Culvert in Good condition is refused. Created rows have no baseline and are not checked. A baseline-only upload still saves incomplete habitats as `Incomplete` (BMD-482). Since #624 the shared-pair PI fixtures carry Culverts in Poor condition (`recut_culvert_baseline_conditions()` in `fixture-mutations.py`); their Baseline files keep their original condition.
  - **Enrichment against the stored baseline** — post-intervention units are enriched using the project's stored `baseline` (watercourse/hedgerow lengths by ref, and baseline unit totals for net change). Uploading post-intervention **before** a baseline is not blocked; features that cannot be calculated are marked `Incomplete`.
- **Backend failure statuses:** 4xx from the backend (404 unknown project, 409 concurrent persist for the same project, 413 file > 100 MB, 422 upload rejected) are surfaced as structured errors — the backend's `errors` array when present, otherwise a single `VALIDATION_FAILED` carrying the backend message — and land on `/error-file`. 5xx / 504 / network errors instead throw `Boom.badGateway`, so the user gets the shared 502 error page ("Something went wrong"), **not** a redirect. File metadata that fails `habitatDataSchema` (over-long filename or size) returns `INVALID_FILE_METADATA` the same way as a content failure.
- **Description:** Rendered by the shared `createUploadReceivedController(HABITAT_UPLOAD_TYPES.postIntervention, validatePostIntervention)` factory. The template renders a "Checking your file" message with a `<meta http-equiv="refresh" content="5">` tag so the browser re-hits the handler every 5 seconds. On each request the handler checks `postInterventionPendingUploadId` from the session, polls upload status, and tracks elapsed time in `postInterventionUploadStartedAt`. Once status is `ready` it calls post-intervention validation and clears both session keys. Possible outcomes are listed below.
- **Validation / branching:**
  - `postInterventionPendingUploadId` missing → redirect to `GET /projects/{id}/upload-post-intervention-file`
  - Status `rejected` → clear session keys, set empty `postInterventionValidationErrors`, `postInterventionValidationErrorsProjectId`, and `validationUploadType = 'postIntervention'` in session, redirect to `GET /error-file`
  - Status `ready` + validation invalid + error code is `GPKG_INVALID_FILE` or `GPKG_NOT_A_GEOPACKAGE` → set `postInterventionUploadError` flash "The selected file must be a GeoPackage (.gpkg)" → redirect to upload form
  - Status `ready` + validation invalid + other error codes → store structured `postInterventionValidationErrors`, `postInterventionValidationErrorsProjectId`, and `validationUploadType = 'postIntervention'` in session → redirect to `GET /error-file`
  - Status `ready` + validation passes → redirect to `GET /projects/{id}/project-summary` (**changed by BMD-1043** — it was `/projects/{id}/post-intervention-habitat-list`)
  - Elapsed > 120 seconds → clear session keys, set `postInterventionUploadError` flash "The file check timed out. Please try again." → redirect to upload form
  - Any other status (e.g. `pending`, `unknown`, `error`) → re-render the polling page
- **Page furniture:** the "Checking your file" page renders a Back link to `GET /projects/{id}/upload-post-intervention-file`.
- **On success:** Redirects to `GET /projects/{id}/project-summary`
- **On error:** Redirects to `GET /error-file` (structured errors) or `GET /projects/{id}/upload-post-intervention-file` (format / timeout flash errors)

---

### Step 4 — View validation error dropout page `[IMPLEMENTED]`

- **Route:** `GET /error-file`
- **Template:** `src/server/error-file/index.njk` (shared with the baseline flow)
- **Auth required:** Yes (session required)
- **Backend endpoint:** None
- **Description:** The shared dropout page reads `validationUploadType` from the session; when it is `postIntervention` it reads `postInterventionValidationErrors` (structured array) and `postInterventionValidationErrorsProjectId`, sets `fileLabel = 'post-intervention'`, and builds the "Upload a different file" link to `/projects/{projectId}/upload-post-intervention-file`. It clears all upload-type session keys immediately so a refresh does not re-display stale data. Errors are grouped into blocks by error code, with a "… and N more" tail when the backend truncated the sample. Suppression rule: when `AREA_PARCELS_OUTSIDE_REDLINE` is present, `SLIVERS_OUTSIDE_REDLINE` errors are hidden. Distinctiveness rejections (`HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE`) additionally render an "Allowed distinctiveness: …" note with backend band identifiers mapped to user-facing labels (e.g. `V.High` → "Very high"), appended to both the error block and the error-summary entry. When exactly one validation error remains after suppression (`visibleErrors.length === 1`), the page renders **BMD-405 personalised copy** instead of the generic error-summary/blocks layout — see the table below. When the errors array is empty (e.g. rejected upload) a generic "We couldn't accept your file" message is shown. Offers "Upload a different file" and "Back to project" links when `projectId` is known, or "Back to start" otherwise — **except on the single-error layout**, where the button/link are not shown at all (frontend PR#175), unless the single error uses the `text` variant, which keeps them (frontend PR #452, `{% if not singleError or singleError.variant == 'text' %}` around the button group). This logic is shared and not scoped by upload type — it applies identically to the post-intervention flow.

#### Single-error copy (BMD-405, `error-file/single-error-copy.js`)

Resolved by the backend's error code. Four variants:

| Variant       | Rendered as                                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `standard`    | H1 + one sentence, with an inline "upload a new file" link to the post-intervention upload route                                               |
| `metric-tool` | H1 + help text with an external metric-tool link (new tab, except `BASELINE_NOT_ENHANCEABLE`, which opens in the same tab), and no upload link |
| `placeholder` | H1 "PLACEHOLDER (AWAITING UCD)" + "PLACEHOLDER - <backend message>", pending finalised copy (BMD-592)                                          |
| `text`        | H1 + H2 + one sentence, no inline link; keeps the "Upload a different file" button and "Back to project" link (frontend PR #452)               |

**`standard` does not imply a fixed H1.** Most standard entries use the shared `GEOPACKAGE_ERROR_H1` ("Your Geopackage (.gpkg) file contains an error"), but the variant only fixes the _shape_ — H1 plus one sentence plus the inline link. `GPKG_TOO_MANY_FEATURES` is a standard-variant entry with its own H1, and the ref-titled entries substitute a parcel reference. Assert the H1 per code from the table below, not from the variant.

| Error code(s)                                                                                                              | H1                                                                                                 | Message                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NO_REDLINE`, `GPKG_RLB_NO_POLYGON`                                                                                        | "Your Geopackage (.gpkg) file contains an error"                                                   | redline boundary is missing                                                                                                                                                                                                                                                                                                                           |
| `GPKG_RLB_TOO_MANY_POLYGONS`                                                                                               | as above                                                                                           | multiple red line boundaries                                                                                                                                                                                                                                                                                                                          |
| `NO_HABITAT_AREAS`                                                                                                         | as above                                                                                           | file doesn't contain any parcels                                                                                                                                                                                                                                                                                                                      |
| `REDLINE_INVALID_GEOMETRY`                                                                                                 | as above                                                                                           | redline boundary is overlapping itself                                                                                                                                                                                                                                                                                                                |
| `AREA_PARCELS_INVALID_GEOMETRY`                                                                                            | "This parcel {ref} contains an error" (ref-titled)                                                 | parcel is overlapping itself                                                                                                                                                                                                                                                                                                                          |
| `PARCEL_OVERLAPS`                                                                                                          | "These parcels {refA}, {refB} contain an error" when both refs are present                         | these parcels are overlapping (falls back to a non-ref-titled sentence otherwise)                                                                                                                                                                                                                                                                     |
| **`AREA_PARCELS_TOO_SMALL`**                                                                                               | "This parcel {ref} contains an error"                                                              | **"This parcel is smaller than 1 square metre."** — area only; shape is not measured                                                                                                                                                                                                                                                                  |
| **`SLIVERS_OUTSIDE_REDLINE`**                                                                                              | "Your Geopackage (.gpkg) file contains an error" (no ref)                                          | **"This parcel is a sliver (a thin strip of land)."**                                                                                                                                                                                                                                                                                                 |
| `AREA_PARCELS_OUTSIDE_REDLINE`                                                                                             | "This parcel {ref} contains an error"                                                              | parcel is outside the red line boundary                                                                                                                                                                                                                                                                                                               |
| `HEDGEROWS_OUTSIDE_REDLINE`                                                                                                | "This hedgerow {ref} contains an error"                                                            | hedgerow is outside the red line boundary                                                                                                                                                                                                                                                                                                             |
| `WATERCOURSES_OUTSIDE_REDLINE`                                                                                             | "This watercourse {ref} contains an error"                                                         | watercourse is outside the red line boundary                                                                                                                                                                                                                                                                                                          |
| **`HABITAT_REF_MISSING`** (BMD-1058, `text` variant)                                                                       | "There is a problem with your project" (H2 "Habitat parcels")                                      | **"Your file contains a habitat with no habitat reference."** One collated error for every habitat without a ref (NULL, empty or spaces)                                                                                                                                                                                                              |
| **`HABITAT_REF_INVALID_CHARACTERS`** (BMD-1058, `text` variant)                                                            | "There is a problem with your project" (H2 "Habitat parcels")                                      | **"This habitat reference contains characters that are not allowed."** One collated error                                                                                                                                                                                                                                                             |
| **`INVALID_FILENAME`** (BMD-958)                                                                                           | "Your Geopackage (.gpkg) file contains an error"                                                   | **"The file name contains characters we cannot accept."** — closes with **"upload the renamed file"**, the only entry overriding the shared link text                                                                                                                                                                                                 |
| **`GPKG_TOO_MANY_FEATURES`** (BMD-869)                                                                                     | **"Your Geopackage (.gpkg) file contains too many features"** — its own H1                         | **"This file contains {n} features. This service can check up to {max}."** (en-GB thousands separators) — degrades to "This file contains more features than this service can check." when the counts are absent from `error.details`                                                                                                                 |
| **`BASELINE_TYPE_MISSING`** (BMD-1066, backend PR#478)                                                                     | "Your Geopackage (.gpkg) file contains an error"                                                   | **"Some retained or enhanced habitats have no baseline habitat type. Add a baseline habitat type for each of them and"** + the inline link. A Retained or Enhanced row with a blank or placeholder Baseline type                                                                                                                                      |
| **`NO_DERIVED_BASELINE_HABITATS`** (BMD-1066, backend PR#478)                                                              | "Your Geopackage (.gpkg) file contains an error"                                                   | **"This file has no baseline area habitats. Add baseline habitats and"** + the inline link. The baseline derived from the file has no area habitats                                                                                                                                                                                                   |
| `HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE`                                                                                     | "Very high and high distinctiveness habitats are not yet included in this service" (`metric-tool`) | links to the statutory metric spreadsheet                                                                                                                                                                                                                                                                                                             |
| `REDLINE_OUTSIDE_ENGLAND`, `REDLINE_AREA_TOO_LARGE`, `IGGIS_OUTSIDE_REDLINE`, `TREES_OUTSIDE_REDLINE`, `AREA_SUM_MISMATCH` | placeholder variant                                                                                | pending BMD-592                                                                                                                                                                                                                                                                                                                                       |
| **`BASELINE_NOT_ENHANCEABLE`** (BMD-1182, frontend PR#433, PR#437)                                                         | **"There is a problem with your project"** (`metric-tool`), subheading "Service eligibility"       | **"Your project contains habitats that have been enhanced to a level which is not yet included in this service."** + the metric-tool link, which opens in the same tab and does not mention a new tab (frontend PR#447). The page lists no habitats.                                                                                                  |
| **`TREE_NOT_ENHANCEABLE`** (BMD-1172, frontend PR#520)                                                                     | Problems list: **"We couldn't accept your post-intervention file"**                                | Heading **"One or more trees are enhanced, but their baseline tree is in Good condition, and a tree in Good condition cannot be enhanced. Record each as Retained or, if its condition will get worse, as lost and Created in a lower condition 30+ years in advance"**, one bullet per tree: `Habitat Ref {ref} — {habitat type}` (interim wording). |
| **`BASELINE_HABITATS_INCOMPLETE`** (BMD-1195, frontend PR#487, interim wording)                                            | **"There is a problem with your file"**, subheading the layer when the habitats share one          | One habitat: **"Baseline habitat {ref} cannot be processed by the service due to a missing or incompatible value."** Several: "Some baseline habitats cannot be processed by the service due to a missing or incompatible value."                                                                                                                     |
| **`COMMENT_INVALID_CHARACTERS`** (BMD-1100, frontend PR#476)                                                               | "Your Geopackage (.gpkg) file contains an error"                                                   | **"The file contains a comment that uses non-UTF8 characters. Remove those characters and"** + the inline link. Among other errors: "One or more comments contain characters that are not valid UTF-8"                                                                                                                                                |
| any other / unrecognised code (e.g. GeoPackage schema errors)                                                              | "Your Geopackage (.gpkg) file contains an error"                                                   | catch-all: "The layer names and column names do not match what is required by Natural England…"                                                                                                                                                                                                                                                       |

Two behaviours worth testing explicitly:

- **`AREA_PARCELS_TOO_SMALL` and `SLIVERS_OUTSIDE_REDLINE` are now separate problems with
  separate wording** (backend BMD-882, PR#185). The backend's old derived "slivers inside
  the redline" check was replaced by a per-parcel `AREA_PARCELS_TOO_SMALL` area test
  (< 1 m², reported with the parcel ref and its area); `SLIVERS_OUTSIDE_REDLINE` survives
  and still reports the leftover geometry where parcels overhang the boundary, which is why
  it has no ref to title with.
- When `uploadHref` is null (no `projectId` in session), a `standard` variant trims its
  trailing `" and "` into a full stop and drops the inline link entirely.

- **Validation:**
  - Session error array absent or empty → generic fallback message
  - Exactly one visible error → renders the BMD-405 personalised `singleError` copy instead of the multi-error summary/blocks; no "Upload a different file"/"Back to project" action shown on this layout, except the `text` variant
  - `HABITAT_REF_MISSING` among several errors → the multi-error list heads its block "Your file contains a habitat with no habitat reference" and lists no habitats under it (`listsHabitats: false` in `error-text.yaml`, BMD-1086 AC7) `[COVERED]`
  - A comment that is not valid UTF-8 (BMD-1100) → the `COMMENT_INVALID_CHARACTERS` single-error page above, and nothing from the file is saved `[COVERED]`
  - A comment longer than 999 characters once trimmed (BMD-1100) → the BMD-1175 `TEXT_TOO_LONG` check refuses the file. It has no single-error wording, so even alone it shows the multi-error list (H1 "We couldn't accept your post-intervention file"), with the block heading "One or more values are longer than their column allows. Shorten them and upload the file again" and one item per value, such as "Habitats, H2-1: Comment has 1,152 characters. The maximum is 999" (en-GB thousands separator) `[COVERED]`
  - `projectId` absent → project-specific action links replaced with a "Back to start" root link, and any inline single-error upload link is dropped
- **On success:** Renders the error dropout page
- **On error:** N/A

---

### Re-uploading replaces the stored post-intervention data — BMD-850 AC6 `[IMPLEMENTED]`

A second post-intervention upload into the same project **replaces** the stored document
rather than merging into it: `setProjectPostIntervention` writes the new `postIntervention`
key wholesale and the upload transaction clears the previous `post_intervention_*` geometry
rows, so features present in the old file and absent from the new one disappear entirely —
along with their units, net-change figures and any trading-rule warnings derived from them.
Since BMD-1056/BMD-1066 the stored `baseline` is replaced too, derived from the new file (see
the next section).

Visible effects: the unit-type post-intervention pages list only the new file's features, so a
feature type the new file omits has nothing left to list. Because both uploads land on the same
page, a replacement test needs **two files that differ in a visible way** —
re-uploading the same fixture cannot distinguish a replace from a no-op.

Backend counterpart: `../bng-metric-backend/integration-tests/post-intervention-persistence.test.js`
("AC6 replaces an existing baseline with the one derived from the PI file", renamed by backend
PR#478) pins the document and row-count side at the service level; it never renders, so the
tab-level consequence needs a journey witness. The journey test
(`upload-post-intervention.spec.js` › _replacing an existing upload_) checks HR3 leaves both the
post-intervention document and the derived baseline when the second file has no hedgerows.

---

### A post-intervention upload derives and replaces the baseline — BMD-1056/BMD-1066 `[IMPLEMENTED]`

Backend PR#478 (2026-10-13) made a post-intervention GeoPackage a **combined** file. Each row
describes one post-intervention feature and carries its pre-development habitat in the
`Baseline*` columns. On import (`save-upload-for-project.js`, `baseline-rows.js`):

- **Every row except Created becomes a baseline feature**, with its own geometry and ref:
  Retained, Enhanced, and Lost rows whose Baseline type is real. A Lost row whose Baseline type
  is blank or a placeholder (`null`, `n/a`, `(no selection)`, `to be created`) is dropped.
- A Retained or Enhanced row with no Baseline type rejects the upload with
  `BASELINE_TYPE_MISSING`. A derived baseline with no area habitats rejects it with
  `NO_DERIVED_BASELINE_HABITATS`. See the single-error table in Step 4. Since BMD-1175
  (backend PR#615) a placeholder that its column's list does not offer (`N/A` in Baseline
  Habitat Type, `(no selection)` in Baseline Hedge Type) is refused earlier with
  `VALUE_NOT_ALLOWED`, so only a blank (`NULL`, `''`, `Null`) reaches `BASELINE_TYPE_MISSING`.
  The AC10 fixture, `blank and placeholder baseline types on every layer`, now carries blanks
  only (`recut_placeholder_baseline_types()` in `fixture-mutations.py`).
- The derived baseline and the post-intervention document, plus their geometry rows, are
  written together in one transaction (`setProjectBaselineAndPostIntervention`). **Any baseline
  uploaded earlier is replaced**, along with any edits made to its features.

Consequences for tests:

- A project's baseline is whatever the **post-intervention file's** Baseline columns say. A
  baseline fixture uploaded first no longer survives a post-intervention upload.
- A unit type is **post-intervention-only** only when every feature of that type in the file is
  Created. A Retained or Enhanced feature puts the unit type in the baseline too.
- A unit type the post-intervention file does not carry is absent from the derived baseline,
  even if the baseline file had it.

Journey coverage (`upload-post-intervention.spec.js`, BMD-1056 automated validation, 2026-10-16):

- **Derived baseline replaces an uploaded baseline** (BMD-1056 AC6) `[COVERED]`. In the
  _happy path_ test, the baseline file's hedgerows HR1/HR2 are gone after the PI upload,
  because `Post-intervention - complete.gpkg` has no Hedgerows layer.
- **Derived baseline replaces the previous PI upload's** (AC5/AC7) `[COVERED]`. See
  _replacing an existing upload_.
- **`BASELINE_TYPE_MISSING` leaves an existing project untouched** (AC10) `[COVERED]`. See
  _failed replacement_. This is the sole witness that a **post-intervention** upload rejected at
  this step writes neither document; _unenhanceable baseline_ covers the same outcome for a refusal
  later in the import. The baseline equivalent lives in `upload-baseline.spec.js`.
- **`NO_DERIVED_BASELINE_HABITATS`** `[NOT COVERED]`. There is no fixture, and the ticket's
  ACs are happy-path only.

Journey coverage of `BASELINE_HABITATS_INCOMPLETE` (BMD-1195):

- **One incomplete habitat: refusal, drop-out page and untouched project** (AC1) `[COVERED]`.
  See _incomplete baseline_. `Post-intervention - incomplete baseline area habitat.gpkg` is the
  all-met trading PI file with H002's Baseline Condition blank, uploaded onto
  `Baseline - complete with area refs.gpkg` (5.67 area units). The page reads "There is a
  problem with your file", then "Habitat parcels", then "Baseline habitat H002 cannot be
  processed…". The test then checks that the baseline tile is unchanged and that no
  post-intervention document was saved.
- **Several habitats on different layers** (AC1–AC3 "one or more") `[COVERED]`.
  `Baseline - incomplete habitat on every layer.gpkg` (H002, HG001 and R001 incomplete) uploaded
  as a post-intervention file shows "Some baseline habitats cannot be processed…" with no layer
  subheading.
- **Hedgerow and watercourse refusals** (AC2, AC3) `[NOT COVERED]` here on purpose. They use the
  same check, page and outcome as the area test, and only the subheading changes. Backend
  `import-upload-file.test.js` refuses each layer from a real file, and frontend
  `error-file/controller.test.js` words each layer's subheading. The single-defect fixtures
  `Post-intervention - incomplete baseline hedgerow.gpkg` and `… watercourse.gpkg` are kept for
  manual evidence.
- **`BASELINE_HABITATS_INCOMPLETE` beside another error (the list layout)** `[NOT COVERED]`.
  There is no fixture, and the wording is interim.
- **Created rows are not checked** (AC5) `[COVERED]` indirectly. Every shared project built from
  `created area habitat` or `created linear features` uploads successfully.
- **A baseline-only upload with incomplete habitats is accepted** (AC6) `[COVERED]` indirectly.
  The all-unit-types shared project's baseline file keeps R001/R008 Culverts in Good condition,
  so both are Incomplete (see the note on `ALL_UNIT_TYPES_FILE` in `summary-projects.js`). The
  Status column that would show them is parked under BMD-1101.

The four BMD-1195 fixtures are built by `build_bmd1195_incomplete_baseline_fixtures()` in
`fixture-mutations.py`. No harness file has a single incomplete baseline area habitat.

Journey coverage of `BASELINE_NOT_ENHANCEABLE` (`upload-post-intervention.spec.js` › _unenhanceable
baseline_, BMD-1182 automated validation, 2026-11-02). The check sits apart from `BASELINE_TYPE_MISSING`,
later in the import, so _failed replacement_ does not cover it:

- **Area, tree, watercourse and Very Low hedgerow refusals** `[COVERED]`. One real file per
  extraction path, each proving that file type is refused but not which habitat caused it, as the
  page names none (frontend PR #447). These are the only tests that run a real GeoPackage through
  this check; no backend integration test mentions the code.
- **A refused file leaves an existing project untouched** `[COVERED]`. The area test uploads onto
  a different baseline (5.67 area units, against 641.73 for the refused file's matching baseline
  file), so replacing it should change the tile.
- **Medium + Good and Low + Good hedgerows (AC2, AC5)** `[NOT COVERED]` here on purpose. They share
  the hedgerow path and page with the Very Low test, and the backend's
  `refuse-unenhanceable-baselines` tests run their rules with real `bng-library` data.
- **Lost hedgerows, watercourses and trees stay in the derived baseline; Created ones never
  enter it** (BMD-1066 AC1–AC3) `[COVERED]`. See _Lost/Created split_. The project uploads
  `Baseline - created linear features.gpkg` first, which carries the Created refs too, so
  their absence proves the baseline was replaced. The Lost refs that remain can only have come
  from the derivation. The test also checks one Lost row per type against the file's
  Baseline columns.
- **Retained, Enhanced and Created linear features reach the post-intervention grids, and
  Lost ones do not** (BMD-1066 AC4–AC6) `[COVERED]`. Hedgerows:
  `hedgerows-post-intervention.spec.js`. Watercourses: `watercourses-post-intervention.spec.js`.
  Retained/Enhanced trees: `area-post-intervention.spec.js`. The **Created** tree (T005) is
  checked in _Lost/Created split_, the only journey test that does so.

---

### A later baseline upload destroys this data — BMD-850 `[IMPLEMENTED]`

Backend BMD-850 (PR#219) made `setProjectBaseline` delete the `postIntervention` key in the
same JSONB update that writes the new baseline (`${withBaseline} - 'postIntervention'`), with
matching geometry cleanup in the upload transaction. The previous behaviour — re-enriching
the stored post-intervention document against the new baseline
(`re-enrich-stored-post-intervention.js`) — has been removed.

So **re-uploading a baseline wipes a completed post-intervention upload**: the project summary
offers the "Upload on-site post intervention file" link again, the post-intervention pages have
nothing to list, and the user must come back through this flow. Any test that uploads a baseline after a post-intervention
upload — in the same project — must expect the post-intervention side to be gone. See
[`upload-baseline-file.flow.md`](../upload-baseline/upload-baseline-file.flow.md).

---

### The BNG Service template run — BMD-1088 `[IMPLEMENTED]`

With `SERVICE_TEMPLATE_ENABLED=true` the service takes only BNG Service template files, which hold both stages, and the post-intervention upload is a **baseline + post-intervention** upload: it writes both documents from the one file, with or without a baseline already stored. The run uploads the copies in `test/example-files/service-template/` (named in `@utils/service-template-files.js`).

- **Same in both runs, with the run's files:** the happy path (the small site's baseline-stage file, then `small-site.gpkg` over it; H002 listed), replacing an upload (`default-site.gpkg`, then `small-site.gpkg`: HG010 gone from both documents), cross-user access, no pending upload, the format error and CDP Uploader rejection. The upload timeout is a skipped placeholder in both runs.
- **Legacy only (`@legacy-only`):** the Lost/Created split, the failed replacement, the content validation errors, conflicting timing, distinctiveness, unenhanceable and incomplete baselines. Each uploads a legacy file to show a legacy rule or check; the BNG Service template's checks are held by the harness corpus.
- **BNG Service template only (`@service-template-only`, "BNG Service template file checks"):**
  - a baseline-stage file (`small-site-baseline.gpkg`) → `/error-file`, `POST_INTERVENTION_TABLES_EMPTY`: "The Post-Intervention tables in this file are all empty…";
  - a changed parent shape (`lineage-parent-geom-mismatch.gpkg`), over a stored small site → `/error-file`, `STAGED_BASELINE_DRIFTED`, listing "Area Habitats Baseline H001 — Other lowland acid grassland, copied to H001"; the stored project keeps HG005a;
  - a hedgerow that gets worse with no years in advance (`degrade-hedgerow-advance-missing.gpkg`) → `/error-file`, `STAGED_HABITAT_DEGRADE_NOT_VALID`, listing HG017;
  - a watercourse whose encroachment alone gets worse, 10 years in advance (`watercourse-degraded.gpkg`) → accepted, R003 listed.

Each code has no single-problem page, so each is the list layout: "We couldn't accept your post-intervention file", the code's text as a heading, and one item per habitat it names.

The service does not accept irreplaceable habitats (BMD-1099, `IRREPLACEABLE_HABITAT`), at either stage: `irreplaceable-area-habitat-post-intervention-only.gpkg`, the woodland H002 marked Yes in its post-intervention row only (its baseline row No), is refused at this upload on the service eligibility page ("There is a problem with your file", H2 "Service eligibility", "Irreplaceable habitats are not yet included in this service. Use the metric tool (spreadsheet) to calculate biodiversity value."), with no way back to uploading; the "BNG Service template refusals" describe holds it. The baseline upload's checks of the same code are in [the baseline flow](../upload-baseline/upload-baseline-file.flow.md).

### Landing — project summary (separate flow)

On a successful upload the user lands on `GET /projects/{id}/project-summary` (BMD-1043; it was `GET /projects/{id}/post-intervention-habitat-list`, now removed). That page, the unit-type post-intervention pages that list the features, and the post-intervention habitat-detail journey are documented separately and are **out of scope** for this flow:

- [`test/flows/project-management/project-summary.flow.md`](../project-management/project-summary.flow.md) — the landing page
- [`area-post-intervention.flow.md`](../project-management/area-post-intervention.flow.md), [`hedgerows-post-intervention.flow.md`](../project-management/hedgerows-post-intervention.flow.md), [`watercourses-post-intervention.flow.md`](../project-management/watercourses-post-intervention.flow.md) — the post-intervention grids. They redirect a project with **no baseline** to the summary, so a post-intervention-only upload has no page listing its features (open question raised with the team, 2026-10-07)
- [`test/flows/habitat-details/post-intervention-habitat-details.flow.md`](../habitat-details/post-intervention-habitat-details.flow.md) — the read-only per-feature details pages reached from the grids (`GET /post-intervention-habitat-details?featureId=…&projectId=…`; the `POST` returns 501)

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
