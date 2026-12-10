# AGENTS.md — BNG Metric Journey Tests

Read this file at the start of every session. It is the single source of truth for how to work in this repo.

---

## Project Overview

End-to-end regression suite for the **Biodiversity Net Gain Metric Tool** — a GOV.UK service that lets land developers calculate ecological impact and required habitat enhancements for planning applications.

The suite runs on DEFRA's CDP Portal. Tests are packaged in a Docker image and run against deployed service environments on the platform.

**Sibling repos (must be cloned as siblings of this directory):**

- `../bng-metric-frontend` — Hapi.js frontend on port 3000, GOV.UK Frontend + Nunjucks
- `../bng-metric-backend` — Hapi.js API on port 3001, PostgreSQL + Drizzle ORM; integration tests live in `integration-tests/`
- `../bng-metric-harness` — test fixtures; `example-files/` contains 26 GeoPackage (`.gpkg`) files for file upload journeys (valid baseline, valid post-intervention, validation-error variants, and an invalid-format file). Before writing a test that requires a file upload, source the fixture in this order: (1) `test/example-files/` in this repo, (2) the harness `example-files/` (copy the file into `test/example-files/` so it is available for repeated local and CI runs), (3) only if neither has a usable file, generate one by mutating the nearest existing fixture and save it into `test/example-files/`. Ask the user which file to use if the scenario is ambiguous. That order is for the legacy template. **A BNG Service template fixture is never cut or mutated here:** it is a copy of a file in the harness's `example-files/service-template/` corpus, listed in `test/example-files/service-template/manifest.json`. If the corpus has no file for the scenario, add a recipe for it to the harness corpus first (or use one of `npm run generate:gpkg`'s options there), then add its entry (`file`, `source`, `for`) to `manifest.json` and copy it in with `npm run check:fixtures -- --sync`, which copies only the files the manifest lists. See `test/example-files/service-template/README.md`.

---

## Session-Start Routine

1. Read `test/flows/README.md` and the relevant journey flow file(s).
2. Cross-reference against `../bng-metric-frontend/src` routes and templates to check for drift.
3. Check `feature-input.md` — if a feature is described there, run `/validate-ac-automated` to evaluate AC coverage, or `/discover-journey-tests <flow>` to analyse the full flow coverage before writing any test code.
4. Flag any route that is `[PLANNED]` or `[BLOCKED]` in a flow file but now appears implemented in source.

---

## Slash Commands

| Command                                    | What it does                                                                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/analyse-user-flow <flow-name>`           | Reads frontend and backend source for the named flow; creates or updates `test/flows/<flow-name>.flow.md`                           |
| `/discover-journey-tests <flow-name>`      | Analyses journey test coverage for the named flow; checks the sibling suites first, then recommends new tests or enhancements       |
| `/validate-ac-automated`                   | Checks whether ACs in `feature-input.md` are covered here or in a sibling suite; recommends gaps to close                           |
| `/validate-ac-manual`                      | Runs ACs from `feature-input.md` in a headless browser; captures screenshot and demo-video evidence and produces a pass/fail report |
| `/verify-integration-coverage <flow-name>` | **DORMANT — do not recommend or route work to it.** Retained for possible reactivation; runs only if invoked explicitly by name     |
| `/triage-failure <failure-log>`            | Investigates a failing journey test — checks the related flow doc for drift before diagnosing and proposing a fix                   |

**Ownership boundaries:**

- `/analyse-user-flow` writes to `test/flows/` only — the flow doc and its row in `test/flows/discovery-rotation.md`; no test code.
- `/discover-journey-tests`, `/validate-ac-automated` write to `test/` only, after approval. They **read** the sibling repos to check existing coverage, and never write to them. One exception: `/discover-journey-tests` sets the flow's **Last discovered** date in `test/flows/discovery-rotation.md` as soon as it presents the gap table, without waiting for approval.
- `/validate-ac-manual` writes to `test/evidence/` only (temp spec + screenshots + demo videos).
- `/verify-integration-coverage` is dormant. While dormant, **nothing writes to the sibling repos** — backend coverage gaps are recorded as proposals in the analysis output and as comments on the journey tests that stand in for them.

**Before recommending any new journey test**, read [`.ai/instructions/coverage-boundaries.md`](.ai/instructions/coverage-boundaries.md). It is the rule for deciding whether a test belongs in this suite: what the backend integration and frontend unit suites can and cannot see, when "covered elsewhere" does and does not justify skipping, and the coverage floor that stops the last real-data witness for a behaviour being removed.

---

## Test Architecture

```
test/
  specs/      ← test orchestration and assertions only
  pages/      ← Page Objects (UI interaction, no business logic)
  flows/      ← multi-step user journeys spanning multiple pages
  fixtures/   ← test.extend() DI — always import test/expect from here
  utils/      ← pure helpers (env vars, data builders)
  evidence/   ← AC manual validation evidence (screenshots + demo videos + tmp spec); not committed
```

**Strict layering:**

- Specs import from `@fixtures`, `@flows/*`, and `@pages/*` only.
- Page Objects receive a `page` object in the constructor; they hold locators and single-page interactions.
- Flows encapsulate cross-page user journeys and may use multiple page objects.
- Fixtures (`test/fixtures/index.js`) wire up DI with `test.extend()`.

Always import `test` and `expect` from `@fixtures`, never directly from `@playwright/test`.

---

## Spec File Organisation

Each domain in `test/specs/<domain>/` follows a **one file per page/route** pattern, plus one thin flow file for the end-to-end happy path.

### File naming

| File                   | Covers                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `<route-name>.spec.js` | All tests for a single page/route (e.g. `project-dashboard.spec.js` for `/project-dashboard`) |
| `<flow-name>.spec.js`  | The end-to-end happy path that spans multiple pages (e.g. `create-project.spec.js`)           |
| `header.spec.js`       | Shared header/navigation — one file per domain, tested once                                   |
| `footer.spec.js`       | Shared footer — one file per domain, tested once                                              |

### What each page spec covers

A page spec should contain a describe block for each of these concerns that applies to the route. Not every block is needed for every route — include only what is relevant.

| Describe block                 | What to assert                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------- |
| `— form display`               | Page title, input fields, hint text, back link, submit button                   |
| `— validation`                 | One test per validation rule; `@smoke` on the empty/required case only          |
| `— happy path`                 | Successful submission outcome (redirect, updated data)                          |
| `— back link`                  | Back link target URL                                                            |
| `— role enforcement`           | Authenticated user without required role is redirected to `/auth/forbidden`     |
| `— unauthenticated access`     | Unauthenticated `GET` redirects to sign-in; `@smoke` on the most critical route |
| `— route parameter validation` | Non-UUID path param returns 400                                                 |
| `— error state`                | Edge cases such as unknown UUID hiding page content                             |

### Flow spec

The flow spec (e.g. `create-project.spec.js`) covers only the **end-to-end happy path** — the minimal sequence of steps that spans multiple pages and confirms the full journey produces the right outcome. It does not repeat page-level assertions that belong in the individual page specs.

### Example structure for a new flow

```
test/specs/my-domain/
  my-flow.spec.js              ← E2E happy path only
  first-page.spec.js           ← all tests for /first-page
  second-page.spec.js          ← all tests for /second-page/{id}
  header.spec.js               ← shared header (if not already covered)
  footer.spec.js               ← shared footer (if not already covered)
```

### Sharing uploads in read-only specs

Uploads are the slowest, flakiest step — each polls the CDP Uploader for up to ~120s. In an upload-heavy spec where several describes only **read** the resulting page, upload the fixture **once** and share it: memoise one project per distinct fixture in a `beforeAll` (see `getSharedProject` in `test/specs/habitat-details/post-intervention-habitat-details.spec.js`) and re-point each read-only describe at it. Two rules:

- Keep the sharing **worker-scoped and serial** (`test.describe.configure({ mode: 'serial' })` / single worker). Concurrent uploads of the same type clobber the single `pendingUploadId` yar session key and import the wrong file into the project.
- Any **mutating** test (e.g. a save that writes to the shared project) must run **last** in the serial block.

Tests that need an isolated mutable project (edit/save persistence) keep their own upload.

---

## Selectors — Priority Order

1. `page.getByRole(...)` — ARIA role + accessible name
2. `page.getByLabel(...)` — form field label text
3. `page.getByTestId(...)` — `data-testid` attribute (GOV.UK components use these)
4. `page.getByText(...)` — visible text, last resort for non-interactive elements

**Never** use CSS selectors or XPath.

---

## Assertions

- Always use Playwright web-first assertions: `await expect(locator).toBeVisible()`, `await expect(page).toHaveTitle(...)`, etc.
- No `waitForTimeout`. Rely on auto-waiting.
- Reusable assertions belong in Page Objects or Flows (e.g. `await homePage.assertSignInVisible()`).
- Spec-level assertions are fine for test-specific checks.

---

## Adding a New Test — Checklist

Before writing any test code:

1. Check `feature-input.md` describes the feature with ACs.
2. Run `/discover-journey-tests <flow>` or `/validate-ac-automated` to produce a coverage-gap analysis. Read `test/specs/` for existing journey test coverage. Recommend Write E2E / Enhance per AC.
3. Wait for gap analysis approval.
4. Update the relevant flow file (`test/flows/<journey>.flow.md`) with status markers before touching test code.

Then:

1. Add or update the Page Object in `test/pages/` for any new UI interactions.
2. Add or update the Flow in `test/flows/<domain>/` if the test spans multiple pages.
3. Add the fixture to `test/fixtures/index.js` if a new page object needs DI.
4. Write the spec in `test/specs/<domain>/`.
5. Run `npm run test:local` to confirm the test passes locally.
6. Run `npm run lint` and `npm run format:check`.

---

## Run Modes and e2e Skip Pattern

Tests run in three modes controlled by `RUN_MODE` (exported from `test/utils/env.js`):

- `local` — against a locally running frontend on `localhost:3000` (stub auth)
- `github` — against the Docker Compose stack, CI (stub auth)
- `e2e` — against a deployed CDP environment (real Defra ID auth)

**Authentication by mode.** In `local`/`github` the `cdp-defra-id-stub` mints all three user profiles. In `e2e` the suite signs in through the **real Defra ID / GOV.UK One Login** flow (`test/setup/auth.setup.js` → `DefraIdLoginFlow`) and saves the session for the **completer** profile only. That single account cannot reproduce the `no-role` or `no-projects` profiles, so describes using those two still skip in e2e; describes using the main completer `STORAGE_STATE` now **run** in e2e.

**e2e always runs on one worker** (`playwright.config.js`). Every worker shares that one Defra ID session, so parallel uploads would clobber its single pending-upload key and import the wrong file. Running serially also lets the shared-project cache dedupe builds across spec files.

`e2e` mode requires `DEFRA_ID_USERNAME` (the One Login email) and `DEFRA_ID_PASSWORD`, plus `DEFRA_ID_TOTP_SECRET` if One Login asks for a security code (gitignored `.env` locally, CDP Portal secret store in CI) — see `.env.example`.

Pattern for every `describe` block that uses `storageState` — pass the profile it uses to `skipInE2e`:

```js
import { STORAGE_STATE, NO_ROLE_STORAGE_STATE, skipInE2e } from '@utils/env.js'

const E2E_SKIP_REASON = 'Requires stub auth — not available in e2e mode'

// completer profile → runs in e2e (skipInE2e returns false)
test.describe('Feature — some describe', () => {
  test.use({ storageState: STORAGE_STATE })
  test.skip(skipInE2e(STORAGE_STATE), E2E_SKIP_REASON)
  // ...
})

// no-role / no-projects profile → still skips in e2e (stub only)
test.describe('Feature — role enforcement', () => {
  test.use({ storageState: NO_ROLE_STORAGE_STATE })
  test.skip(skipInE2e(NO_ROLE_STORAGE_STATE), E2E_SKIP_REASON)
})
```

`skipInE2e(profile)` returns `true` only in e2e mode for a non-completer profile. Unauthenticated describes (no `storageState`) must **not** receive `test.skip`.

**Expected skipped counts differ by mode — this is by design.** A clean run skips far more tests on CDP (e2e) than locally. Snapshot at 2026-11-06 (418 tests collected), re-derived with the commands below:

- **local / github (stub): 11 skipped** — every one is an unconditional placeholder for a scenario that is not yet built or not reachable from a browser (`test.skip('…', …)` / `test.skip(true, …)` / `test.fixme`), each carrying its unblock steps in a comment. Currently: 3 authentication placeholders (failed login initiation, approved role in another relationship, interactive sign-out), the backend failure on the `upload-file` selection page, the watercourses trading summary's "not calculated" inset, 4 post-intervention habitat-details tests (2 parked under `FIXME(BMD-1043)`, 2 under `FIXME(BMD-1180)`), and 2 upload placeholders (the post-intervention 120s timeout, irreplaceable habitat). Placeholders covered by the resilience suite were removed and point to it.
- **e2e (CDP): 63 skipped** — those same 11 placeholders **plus 52 tests that cannot run against the real service**:
  - **22** — habitat-detail tests whose real CDP upload exceeds the frontend's 120s budget under e2e load; covered in github against the stub uploader.
  - **21** — `no-role` / `no-projects` profile tests (role enforcement → `/auth/forbidden`, empty state) that only the stub can mint.
  - **3** — cross-user (IDOR) tests needing a _second_ stub profile.
  - **3** — OIDC callback-failure tests that would record a `LoginFailed` CloudWatch metric against the real login dashboards.
  - **2** — CDP Uploader rejection, which relies on the mock uploader rejecting a filename; CDP runs the real scanner.
  - **1** — org-reselection, which depends on stub-controlled token claims.

So the extra CDP skips are the stub-only profiles **plus** the upload-heavy detail specs — not just role enforcement and empty state.

The e2e figures come from the skip **reason** strings, not from counting files by hand: each
of the six groups above is one distinct `test.skip(…)` message, so grouping the annotation
descriptions reproduces the split exactly.

Counts shift as placeholders are implemented or tests are added. To re-derive them rather than guess, list the collected tests and count the `skip` annotations per mode:

```sh
RUN_MODE=github npx playwright test --list --reporter=json   # then count annotations[].type === 'skip'
RUN_MODE=e2e    npx playwright test --list  --reporter=json
```

`--list` never launches a browser or connects to CDP, so both are safe to run locally. `test/utils/check-happy-path-tags.js` reads the same JSON and is the working example of parsing it.

---

## Template Runs

The service takes one upload template at a time: the legacy template with `SERVICE_TEMPLATE_ENABLED` off, the BNG Service template with it on. The suite has a run for each, as a Playwright project, and reads the same variable to choose it (`test/utils/template-run.js`). Only the project that matches is defined, so a plain `playwright test` runs one or the other, never both.

| Run                  | Flag                                       | Project            | Leaves out                            |
| -------------------- | ------------------------------------------ | ------------------ | ------------------------------------- |
| Legacy               | `SERVICE_TEMPLATE_ENABLED=false` (default) | `legacy`           | tests tagged `@service-template-only` |
| BNG Service template | `SERVICE_TEMPLATE_ENABLED=true`            | `service-template` | tests tagged `@legacy-only`           |

Set the flag once, for the stack and the suite. `compose.yml` passes it to both apps, and under Tilt the apps and the journey-tests resource inherit it:

```sh
SERVICE_TEMPLATE_ENABLED=true docker compose up --wait -d && SERVICE_TEMPLATE_ENABLED=true npm run test:github
SERVICE_TEMPLATE_ENABLED=true tilt up   # from the harness
```

The run must match the stack: against a stack in the other state, every upload is refused and the run fails. On CDP, set the flag on the Portal run to the environment's own setting.

**Writing a test for one template or both:**

- A test that does not depend on the template (sign-in, the header and footer, creating a project) runs in both, unchanged.
- A test of behaviour only one template has carries `{ tag: '@legacy-only' }` or `{ tag: '@service-template-only' }`, on the test or its describe. Import the tags as `LEGACY_ONLY` and `SERVICE_TEMPLATE_ONLY` from `@utils/template-run.js`.
- A test of the same behaviour that asserts different values, or uploads a different file, runs in both and chooses them with `isServiceTemplateRun()` from `@utils/template-run.js`. Keep the legacy and new-template values next to each other.

**BNG Service template fixtures** live in `test/example-files/service-template/`, each a copy of a harness corpus file named in its `manifest.json` with its SHA-256 and the harness commit it was copied from. `npm run check:fixtures` (run by CI's lint job) fails if a file there is unlisted, missing or changed since it was copied; with the harness checked out beside this repo, it also says which have changed in the corpus since. `npm run check:fixtures -- --sync` copies them all again. Never edit or cut one by hand.

Every spec file runs in both template runs. A test that is legitimately legacy-only carries `@legacy-only`, and goes when the legacy template does.

The template runs belong to the main suite (`playwright.config.js`) only. The resilience and happy-path screenshot suites upload legacy files, so their configs call `assertLegacyTemplateRun()` and stop on a stack with the flag on. The evidence config does not read the flag; an evidence spec uploads the template its AC needs, against a stack started to match.

---

## Test Tagging

Use Playwright's `{ tag }` annotation to attach tags to individual tests or entire describe blocks. Tags are separate from the test title — names stay descriptive, tags are metadata.

```js
// Single test
test('form renders pre-populated with existing project name', { tag: '@smoke' }, async () => {})

// Entire describe (all tests inside inherit the tag)
test.describe('Create project — happy path', { tag: '@smoke' }, () => { ... })

// Multiple tags on one test
test('uploads a metric file', { tag: ['@smoke', '@upload-file'] }, async () => {})
```

Run by tag against any stack:

```sh
PROFILE=@smoke npm run test:local     # local services
PROFILE=@smoke npm run test:github    # Docker Compose stack
PROFILE=@smoke npm run test:e2e       # CDP portal
PROFILE=@upload-file npm run test:github
```

`PROFILE` is applied as `grep: new RegExp(PROFILE)` in `playwright.config.js`. Playwright includes tag annotations in the full title when matching grep, so `{ tag: '@smoke' }` is matched by `PROFILE=@smoke` exactly as a title-embedded `@smoke` would be.

### @smoke — what to tag

Tag `@smoke` when a test is:

- The **happy path** for a feature (core user journey, end-to-end)
- The **key unauthenticated redirect** for a protected route (verifies auth is wired up in deployed env)
- The **key role-enforcement redirect** for an access-controlled route (verifies RBAC boundary)
- **One representative validation error** per form (e.g. empty input) — not every variant

Do **not** tag `@smoke`:

- Exhaustive validation variants (whitespace, max length, control characters)
- Sort order / ordering tests
- Error states and edge cases
- Route parameter validation (400 on non-UUID)

### @regression — what to tag

Tag `@regression` on any test that is **not** tagged `@smoke`. Every test must carry exactly one of `@smoke` or `@regression` — never neither.

The `@regression` set is the mirror of `@smoke`: it covers everything excluded from smoke:

- Exhaustive validation variants (whitespace, max length, control characters)
- Sort order / ordering tests
- Error states and edge cases (error pages, 404/400 responses)
- Route parameter validation (400 on non-UUID)
- Back-link navigation tests
- Page content tests beyond the minimal happy-path assertion

Apply the tag at the **describe block level** when all tests inside are non-smoke. Apply it at the **individual test level** when a describe block contains a mix of `@smoke` and `@regression` tests.

```sh
PROFILE=@regression npm run test:github   # Run all non-smoke tests
```

### @happy-path — what to tag

`@happy-path` selects the **concise CDP functional-journey suite** — the real user
journeys run against the **live CDP environment** without the error and
unhappy-path scenarios tripping its monitoring alerts:

```sh
PROFILE=@happy-path npm run test:e2e   # CDP portal — functional journeys only, no alerts
```

Running the error and unhappy-path scenarios on CDP fires the environment's
monitoring alerts (upload rejections, `4xx` responses, error pages). `@happy-path`
is the allow-list that keeps those off CDP while still exercising the real user
journeys against the deployed service.

**`@happy-path` is its own dimension — _not_ a subset of `@smoke`.** A functional
journey tagged `@regression` (a sort, a tab switch, a back-link, a dashboard
navigation) qualifies just as much as a `@smoke` one. Add `@happy-path` to a test
when **all four** hold:

1. **It runs on CDP** — it is _not_ skipped in e2e (no `test.skip(runMode === 'e2e', …)`
   and not a stub-only `no-role`/`no-projects` profile). The tag's whole purpose is
   to select the CDP run, so a test that always skips there must not carry it.
2. **It is a functional journey** — the user _does_ something (signs in, submits a
   form, uploads a file, navigates, switches a tab, sorts a table, clicks through)
   and the test asserts the resulting navigation / state / outcome — **or it is the
   entry-form display that opens such a journey**.
3. **It is not an unhappy scenario** — nothing under validation, role enforcement,
   unauthenticated, error/single-error page, forbidden, session-expired, or
   empty-state (those are what trip the CDP alerts).
4. **It adds coverage** — for repetitive interaction variants (e.g. sort
   _ascending_ / _descending_ / _toggle_ on the same table, or the same back/cancel
   link across sibling pages) tag **one representative**, not every permutation.
5. **It is independently runnable** — `PROFILE=@happy-path` grep-selects a _subset_
   of the suite, so a test in a `mode: 'serial'` describe must **self-contain its
   setup** (open the page, harvest its own ids). If it relies on an earlier,
   _untagged_ sibling test having run first, it will fail when selected alone — tag
   the whole describe or leave it out. This is the one rule the static guard cannot
   check; the `PROFILE=@happy-path` run is what catches it (see below).

Do **not** tag `@happy-path`:

| test is…                                                                                  | `@happy-path`? |
| ----------------------------------------------------------------------------------------- | -------------- |
| a functional journey (action → outcome), `@smoke` **or** `@regression`                    | **yes**        |
| the entry-form display that opens a journey                                               | **yes**        |
| a read-only content/data display (page-content, list/units/status, view-only detail page) | no             |
| page furniture (header, footer)                                                           | no             |
| a redundant variant of a journey already tagged (rule 4)                                  | no             |
| skipped on CDP / an unhappy scenario                                                      | no             |

Apply it at the describe or individual-test level (add it to whatever tag the test
already carries):

```js
// whole describe qualifies
test.describe('Upload baseline — happy path', { tag: ['@smoke', '@happy-path'] }, () => { ... })
// one functional test inside an otherwise-display describe
test('clicking a project name navigates to its task list', { tag: ['@regression', '@happy-path'] }, …)
```

**When adding any test, evaluate it against the five-part rule above** and add
`@happy-path` if it qualifies. Two of the rules are enforced mechanically, in CI
and the pre-commit hook, by `npm run check:happy-path-tags`, which reads
Playwright's own `RUN_MODE=e2e` test list, for both template runs (the legacy and the BNG Service template run each leave out tests the other runs), and fails the build on a violation:

- **Rule 1** (_runs on CDP_) — fails if a `@happy-path` test is skipped in e2e.
- **Rule 3** (_not unhappy_) — fails if a `@happy-path` test sits in an unhappy describe.

The rest are caught differently:

- **Rule 5** (_independently runnable_) cannot be checked statically — it surfaces
  at runtime, so **validate with an actual `PROFILE=@happy-path npm run test:github`
  run** after tagging (a serial-dependent tag fails there, not in the guard).
- **Rules 2 and 4** (is it a functional journey? a redundant variant?) are **your**
  judgement — the guard cannot tell a render from an action.

### @cross-browser — what to tag

`@cross-browser` selects the set the nightly cross-browser workflow runs in Chromium, WebKit and Microsoft Edge (see **Cross-browser regression**). It is an **additional** tag, like `@happy-path`. Keep the set between 20 and 25 tests:

- **One representative journey per essential page or behaviour.** Prefer tests that exercise what differs between browsers: form submits, file inputs and uploads, downloads, client-side JavaScript (sortable grids, tabs, focus), and navigation between pages. Do not tag a passive render that another tagged test already passes through.
- **Independently runnable.** It must pass when selected alone, in any order (`PROFILE=@cross-browser`).
- **Runs in the service-template run**, which the workflow uses. Never tag a `@legacy-only` test, nor one inside a describe tagged `@legacy-only`: it drops out of the run silently. After tagging, check the count with `SERVICE_TEMPLATE_ENABLED=true PROFILE=@cross-browser RUN_MODE=github npx playwright test --list`.
- **Put it on the test**, not on a describe, so adding one never pulls in its siblings.

If a test cannot run in one browser, skip it there with `test.skip(process.env.BROWSER === '…', '<reason>')`, as `define-project-name.spec.js` does for Firefox. Do not remove the tag.

### @\<domain\> — what to tag

Every spec file belongs to exactly one **user-flow domain** (e.g. `project-management`). Tag all tests in the file with the domain name using a named outer `test.describe` with a `tag` option:

```js
// Wraps the entire file — all inner describes and tests inherit the tag
test.describe('project-management', { tag: '@project-management' }, () => {
  test.describe('Project dashboard — page content', () => {
    test('...', async () => { ... })
  })

  test.describe('Project dashboard — unauthenticated access', () => {
    test('...', async () => { ... })
  })
})
```

The title `'project-management'` appears as a prefix in test names in reports (e.g. `project-management › Project dashboard — page content › ...`), which makes domain context visible without any extra markup.

> **Note:** do not use the anonymous form `test.describe({ tag }, fn)` — Playwright treats the options object as the title (serialising it as `[object Object]`) and the tag is not propagated to child tests for `grep` filtering.

Rules:

- **One domain tag per file.** The outer named describe carries it; do not repeat it on individual tests or inner describes.
- **Module-level helpers** (e.g. `setupProject`) live outside the outer describe at the top of the module — they are not tests.
- **The domain tag matches the spec folder name** under `test/specs/` (e.g. files in `test/specs/project-management/` all use `@project-management`).
- This lets you run all tests for a domain without knowing individual file names:

**Mandatory: every test must carry the domain and the smoke/regression dimensions; `@happy-path` is an additional tag on the qualifying subset:**

| Dimension                 | Rule                                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `@<domain>`               | Inherited from the outer named describe — do not omit the outer wrapper                                                            |
| `@smoke` or `@regression` | Every test carries exactly one — `@smoke` if it meets the smoke criteria, `@regression` otherwise                                  |
| `@happy-path`             | Add **in addition to** the `@smoke`/`@regression` tag when the test is a CDP-runnable functional journey — see "@happy-path" above |

When adding a new spec file or describe block, verify the domain and smoke/regression dimensions are present, and evaluate whether the smoke tests also qualify for `@happy-path`, before committing.

```sh
PROFILE=@project-management npm run test:github
```

---

## Run Commands

| Command                                             | What it does                                                                                                                                 |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:local`                                | Playwright against locally-running frontend (http://localhost:3000)                                                                          |
| `npm run test:github`                               | Playwright against Docker Compose stack (used in CI)                                                                                         |
| `npm run test:e2e`                                  | Playwright against CDP deployed env (real Defra ID) — set `ENVIRONMENT=dev\|test` and `DEFRA_ID_USERNAME`/`DEFRA_ID_PASSWORD`                |
| `SERVICE_TEMPLATE_ENABLED=true npm run test:github` | The BNG Service template run, against a stack started with the same flag — see **Template Runs**                                             |
| `HEADED=true npm run test:local`                    | Headed browser for debugging                                                                                                                 |
| `BROWSER=firefox npm run test:local`                | Override browser: `chromium`, `firefox`, `webkit` or `msedge` (Microsoft Edge)                                                               |
| `PROFILE=@cross-browser npm run test:github`        | The cross-browser set — see **Cross-browser regression**                                                                                     |
| `PROFILE=@smoke npm run test:github`                | Run only `@smoke`-tagged tests against Docker Compose stack                                                                                  |
| `PROFILE=@smoke npm run test:e2e`                   | Run only `@smoke`-tagged tests on the CDP portal                                                                                             |
| `PROFILE=@happy-path npm run test:e2e`              | Run only happy-path journeys on the CDP portal — avoids tripping its monitoring alerts (see **@happy-path**)                                 |
| `PROFILE=@regression npm run test:github`           | Run only `@regression`-tagged (non-smoke) tests                                                                                              |
| `PROFILE=@project-management npm run test:github`   | Run tests for the `project-management` domain                                                                                                |
| `npm run test:evidence`                             | Run the `/validate-ac-manual` evidence spec (screenshots + per-AC demo videos) — never part of the normal suite                              |
| `npm run recalc:workbook -- <file>`                 | Recalculate a metric workbook (`.xlsx`) or a post-intervention GeoPackage with LibreOffice in Docker — see **Metric workbook recalculation** |
| `npm run test:resilience`                           | Downstream-failure tests through Toxiproxy, against the stack with `compose.resilience.yml` applied — see **Resilience tests**               |

### Resilience tests

`test/specs/resilience/` proves the service shows an error page rather than hanging, and recovers, when a dependency fails. Faults are injected by Toxiproxy (the `toxiproxy` fixture), so these tests are excluded from the main suite and never run on CDP: a fault applies to the whole stack and would break any test running alongside it. They run in their own workflow, `.github/workflows/resilience-tests.yml`: nightly against frontend and backend `main`, on manual dispatch, and on PRs that change the suite's own files. It is not a required check. A PR that changes a shared file the suite uses (fixtures, page objects, flows, `auth.setup.js`, `package.json`) does not start it, so a break there shows up in the next nightly run; that delay is accepted to keep the 20-minute suite off most PRs. See [`test/flows/resilience/downstream-failures.flow.md`](test/flows/resilience/downstream-failures.flow.md).

```sh
docker compose -f compose.yml -f compose.resilience.yml up --wait -d
npm run test:resilience
docker compose up --wait -d --remove-orphans   # put the normal stack back
```

The override recreates the backend and the frontend with their Postgres, S3, CDP Uploader, Redis and backend connections going through Toxiproxy. It also adds a backend that is always too busy to check files and an uploader that never finishes scanning, which a test reaches with `toxiproxy.pointAt()`, plus `test-postgres` and `test-redis` proxies that give tests their own way into Postgres and Redis (`test/utils/stack-access.js`). Put the normal stack back before running the main suite.

### Cross-browser regression

`.github/workflows/cross-browser-tests.yml` runs the tests tagged `@cross-browser` (see **@cross-browser — what to tag**) in three browsers: Chromium, WebKit and Microsoft Edge. Firefox is left out of it; `BROWSER=firefox` still works locally and in a dispatched journey-tests run. It runs only nightly against frontend and backend `main`, and on manual dispatch with branch inputs. It never runs on a PR, so it is never a PR check; a change to a tagged test or to `test/utils/browser.js` is caught by the next nightly run, or by dispatching the workflow from the branch. It is independent of `journey-tests.yml`: each browser is its own job that builds its own stack in the service-template run and uploads its own report and logs (`playwright-report-<browser>`), and one browser failing never cancels the others.

`BROWSER` is read in `test/utils/browser.js`, which `playwright.config.js` and `auth.setup.js` both use. `msedge` is Microsoft Edge, run as Chromium on the `msedge` channel. It is the installed browser, not a Playwright build, so install it with `npx playwright install msedge` (add `--force` if Edge is already installed, as it is on GitHub runners). Any other value stops the run.

```sh
for b in chromium webkit msedge; do
  BROWSER=$b SERVICE_TEMPLATE_ENABLED=true PROFILE=@cross-browser npm run test:github
done
```

### Metric workbook recalculation

For ad-hoc validations of tickets that concern metric spreadsheet calculations (and only those — it builds a ~1 GB image, so `/validate-adhoc-implementation` doesn't run it otherwise), `npm run recalc:workbook` recalculates Defra metric workbooks in a container and prints the metric's own answers: headline units, trading-rule verdicts per band, and row/sheet warnings. It also writes the recalculated copies and a `results.json` to `--out` (default `.cache/recalc`; use `docs/<ticket>-evidence` for evidence).

```sh
npm run recalc:workbook -- ../bng-metric-harness/example-files/permutations/trading-rules/trading-all-met.xlsx
npm run recalc:workbook -- --compare --out docs/bmd-1011-evidence <post-intervention>.gpkg   # corrected vs published metric
npm run recalc:workbook -- --help
```

- A `.xlsx` is recalculated as it stands, on a copy named `<name>.recalculated.xlsx`. A `.gpkg` is first written into the published Defra template the way the harness scenario generator writes it, with the metric's known bugs corrected; `--published` keeps Defra's formulas as published and `--compare` shows both.
- It runs the harness's `bng-scenarios` image ([`compose.recalc.yml`](compose.recalc.yml) builds it from `../bng-metric-harness`), so the LibreOffice release, `bng-library` pin and template match the harness's expected results. It needs the harness checked out beside this repo. The first build takes several minutes; later runs take about 20–40 s.
- Don't use the host's LibreOffice: it doesn't recalculate an `.xlsx` on load and returns the saved values, which looks like success (and the snap build can't run headless here anyway).
- Paths are relative to this repo's root; only it and `../bng-metric-harness/example-files` are mounted.
- The image runs as its `node` user (uid 1000), so output files are owned by uid 1000. On a host where your uid differs, `--out` may not be writable; make the folder writable for uid 1000 first.

---

## CI / CDP Platform

- Tests are Dockerised and published to DEFRA Dockerhub on merge to `main`.
- The CDP Portal runs the latest published image. Confirm the build is green in GitHub Actions before triggering a Portal run.
- No proxy configuration needed — Playwright connects directly to the deployed service URL.
- Report: Playwright HTML reporter writes `playwright-report/index.html`. `bin/publish-tests.sh` uploads this to S3. The CDP Portal renders the `index.html` entry point.
- `PROFILE` env var filters tests by tag (e.g. `PROFILE=@smoke`). Uses Playwright `{ tag }` annotations — see **Test Tagging** above.
- **CDP Portal runs should use `PROFILE=@happy-path`.** The error and unhappy-path scenarios trip the environment's monitoring alerts; `@happy-path` restricts the run to successful journeys. See **@happy-path** under Test Tagging.
- The **Run Journey Tests** GitHub workflow accepts an optional `profile` input (`@smoke`, `@project-management`, etc.). Leave it blank to run all tests.
- The workflow runs the suite once per template run it is asked for, as separate jobs: **Run Journey Tests (legacy)** against a stack with `SERVICE_TEMPLATE_ENABLED=false`, and **Run Journey Tests (service-template)** against one with it `true` (see **Template Runs**). **For now every PR and every frontend and backend call gets the service-template run only.** It was set to keep CI short while BMD-1088 built that run, and frontend changes made since then have broken some legacy tests. The legacy run is dispatched on request (`template-run: both` or `legacy`). BMD-1088's last PR fixes those tests and puts the default back to `both`. Until then, run the legacy suite locally (`npm run test:github` against a flag-off stack) before merging a change that could affect it. A third job, **Run Journey Tests**, passes only when every run it was given (and the branch resolution before them) passed, so it is the one check to require: its name is the one the single job had, and it fails rather than skips when a bad `template-run` skips the runs. A dispatched run can pick with the `template-run` input (`service-template`, the default for now, `both` or `legacy`). A run whose `profile` matches no tests fails, in either template run, so a mistyped profile cannot pass.

---

## What NOT to Do

- No `waitForTimeout` or `page.waitForTimeout`.
- No CSS selectors (`$('.foo')`, `locator('.foo')`) or XPath.
- No test logic in Page Objects (assertions belong in the spec or a dedicated `assert*` method).
- No multi-page workflows in Page Objects — that belongs in Flows.
- Do not import from `@playwright/test` directly in specs — always use `@fixtures`.
- Do not write test code before coverage-gap analysis is approved.
- Do not **modify** anything in `../bng-metric-backend/` or `../bng-metric-frontend/`. Reading them is expected — for source drift, and to check whether a proposed test is already covered by a sibling suite (see [`.ai/instructions/coverage-boundaries.md`](.ai/instructions/coverage-boundaries.md)).
- Do not recommend, defer to, or route work into `/verify-integration-coverage` — it is dormant. Record backend gaps as proposals in the analysis output and as comments on the journey tests standing in for them.
- Do not conclude a behaviour is covered elsewhere from a test **name**. Open the test: a unit test handed a fabricated object proves the mapping, not that the code path runs, and a shared module is not shared coverage when it is parameterised per flow.
