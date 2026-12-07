# BNG Metric Journey Tests

End-to-end regression suite for the [Biodiversity Net Gain Metric Tool](https://github.com/DEFRA/bng-metric-frontend).

Built with [Playwright Test](https://playwright.dev). Runs on DEFRA's CDP Portal.

---

## Prerequisites

- Node.js >= 24.22.1 (use `nvm use` to switch to the version in `.nvmrc`)
- Docker and Docker Compose (for full-stack local testing and CI mode)
- Sibling repos cloned alongside this one:
  - `../bng-metric-frontend`
  - `../bng-metric-backend` (integration tests live in `integration-tests/` there)
    `

---

## Quick start

```sh
npm install && npm run postinstall
npx playwright install --with-deps chromium   # one-time browser install
```

`.npmrc` sets `ignore-scripts=true`, so npm no longer auto-runs preinstall/install/postinstall/prepare scripts for this package or any dependency — the mechanism behind npm supply-chain worms (e.g. Shai-Hulud) that execute code at install time. `postinstall` (husky + gitleaks setup) has to be run explicitly, as above. If a dependency genuinely needs its own install script, run it for just that package with `npm rebuild <package>`, or override for a single command with `npm install --ignore-scripts=false`.

---

## Running tests

### Local — services already running

Use this when you are actively developing the frontend or backend and want to run tests against your local changes without rebuilding Docker images.

Start infrastructure first (Postgres, Redis, auth stub — not exposed on the host outside of Docker Compose), then the application services:

```sh
# 1. Start infrastructure
docker compose up postgres redis cdp-defra-id-stub db-migrations -d

# 2. Start the application services locally
cd ../bng-metric-backend && npm run dev
cd ../bng-metric-frontend && npm run dev

# 3. Run tests
npm run test:local
```

> **LocalStack:** only needed for journeys that involve file uploads, S3, SQS, or SNS. If your tests require it, add `localstack` to the `docker compose up` command in step 1.

Override options:

```sh
HEADED=true npm run test:local          # headed browser (visible window)
BROWSER=firefox npm run test:local      # use firefox, webkit or msedge (Microsoft Edge)
PROFILE=@smoke npm run test:local              # run only @smoke-tagged tests
PROFILE=@project-management npm run test:local # run all tests for a domain
PROFILE=@upload-file npm run test:local        # any tag works
```

### Local — full stack via Docker Compose

Closest approximation of CI. LocalStack, Redis, MongoDB, frontend and backend all start automatically.

> **Requires `../bng-metric-backend` to be cloned as a sibling directory.** The compose stack runs Liquibase migrations on startup by mounting the backend's `changelog/` directory. If the backend repo is not present, the `db-migrations` service will fail and the backend will not start.

```sh
docker compose pull
docker compose up --wait -d
npm run test:github
```

To pin specific image versions:

```sh
BNG_METRIC_FRONTEND_TAG=abc123 BNG_METRIC_BACKEND_TAG=abc123 docker compose up --wait -d
npm run test:github
```

Playwright report opens at `playwright-report/index.html` after the run.

### CDP Platform (against deployed services)

```sh
ENVIRONMENT=dev npm run test:e2e
ENVIRONMENT=test npm run test:e2e
```

Triggered from the Portal: Log in → Test Suites → select this suite → select environment → set `PROFILE` if needed → choose configuration → Run. Portal returns pass/fail and a report link.

### Legacy and BNG Service template runs

The service takes one upload template at a time, chosen by its `SERVICE_TEMPLATE_ENABLED` flag. The suite has a run for each, and reads the same variable to choose it, so set it once for the stack and the main suite (`playwright.config.js`):

| Run                  | Flag                                       | Playwright project | Uploads                  |
| -------------------- | ------------------------------------------ | ------------------ | ------------------------ |
| Legacy               | `SERVICE_TEMPLATE_ENABLED=false` (default) | `legacy`           | the legacy template      |
| BNG Service template | `SERVICE_TEMPLATE_ENABLED=true`            | `service-template` | the BNG Service template |

The run must match the stack. A run against a stack in the other state fails, because the service refuses every upload in the other template. A value other than `true` or `false` stops the run before it starts.

```sh
# Docker Compose: compose.yml passes the flag to both apps
SERVICE_TEMPLATE_ENABLED=true docker compose up --wait -d
SERVICE_TEMPLATE_ENABLED=true npm run test:github

# Apps run locally: from the harness, npm run dev:service-template (or npm run dev -- --service-template)
SERVICE_TEMPLATE_ENABLED=true npm run test:local

# Tilt (from the harness): the apps and the journey-tests resource all inherit it
SERVICE_TEMPLATE_ENABLED=true tilt up

# CDP: set it on the Portal run to the environment's own setting
SERVICE_TEMPLATE_ENABLED=true ENVIRONMENT=dev npm run test:e2e
```

Moving between states needs the apps restarted with the new value (`docker compose up --wait -d` again recreates both).

The other suites have no BNG Service template run yet. `npm run test:resilience` and `npm run screenshots` upload legacy files, so they need a stack with the flag off, and stop before they start if it is `true`. `npm run test:evidence` does not read the flag: an evidence spec uploads whichever template its AC needs, against a stack started to match.

Every spec file runs in both template runs. A test of behaviour only one template has is tagged `@legacy-only` or `@service-template-only`, and the other run leaves it out. See AGENTS.md, **Template Runs**.

---

## Folder structure

```
test/
  specs/
    <domain>/   — test files grouped by domain (e.g. project-management/)
  pages/        — Page Objects (UI interaction per page)
  flows/
    <domain>/   — flow docs and flow classes grouped by domain (e.g. project-management/)
  fixtures/     — test.extend() DI — always import test/expect from here
  utils/        — pure helpers (env vars, etc.)
```

Always import `test` and `expect` from `@fixtures`, not directly from `@playwright/test`.

See [AGENTS.md](AGENTS.md) and [`.ai/coding-rules.md`](.ai/coding-rules.md) for full conventions.

---

## Slash commands

Each command is independent — use whichever fits your current task.

| Command                               | When to use                                                                                                  | Requires                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `/analyse-user-flow <flow>`           | After pulling latest frontend or backend changes — syncs `test/flows/<flow>.flow.md` with the current source | Nothing pre-filled                                           |
| `/discover-journey-tests <flow>`      | To find gaps in journey test coverage for a flow and discover edge cases                                     | An up-to-date flow doc in `test/flows/`                      |
| `/validate-ac-automated`              | To check whether specific ACs are covered by existing journey tests                                          | `feature-input.md` filled with ACs                           |
| `/validate-ac-manual`                 | To run ACs in a headless browser and capture screenshot and demo-video evidence                              | `feature-input.md` filled with ACs; frontend running locally |
| `/verify-integration-coverage <flow>` | **Dormant — not in use.** Retained for possible reactivation; runs only if invoked explicitly by name        | An up-to-date flow doc in `test/flows/`                      |
| `/triage-failure <failure-log>`       | To investigate a failing journey test — checks flow doc for drift before diagnosing the test                 | A failure log or description of the failing test             |

For step-by-step guidance on writing a page object, flow, or spec once a gap is identified, see [`.ai/skills/ui-test/SKILL.md`](.ai/skills/ui-test/SKILL.md) and the checklist in [AGENTS.md](AGENTS.md#adding-a-new-test--checklist).

---

## GitHub workflow — branch selection

Dispatch the `journey-tests.yml` workflow with branch inputs to test against non-default code:

```
GitHub → Actions → Run Journey Tests on GitHub → Run workflow
  Use workflow from: <select branch of journey-tests to run>
  frontend-branch: main  (or a feature branch)
  backend-branch: main   (or a feature branch)
  browser: chromium  (or firefox, webkit, msedge)
  template-run: service-template  (or both, or legacy)
```

The workflow has a job for each template run it is asked for: **Run Journey Tests (legacy)** with `SERVICE_TEMPLATE_ENABLED=false`, and **Run Journey Tests (service-template)** with it `true`, each against its own stack started in that state. They run side by side, neither cancels the other, and each uploads its own report and logs (`playwright-report-<run>`, `docker-compose-logs-<run>`). **For now the default is the service-template run only**, for PRs here and the frontend's and backend's runs, to keep CI short while the BNG Service template run is built (BMD-1088); dispatch it with `template-run: both` or `legacy` for the legacy run. The default goes back to `both` when that work is done. A third job, **Run Journey Tests**, passes only when every run passed; it keeps the name the single job had, so it is the check to require. A dispatched run can pick one with `template-run`. With a `profile` set, a `service-template` run with no tests that match it passes empty, as the profile's specs may still be left out of that run. A `legacy` run with none still fails, so a mistyped profile cannot pass.

---

## GitHub workflow — cross-browser regression

`cross-browser-tests.yml` (**Run Cross-Browser Regression Tests on GitHub**) runs about ten tests tagged `@cross-browser`, one journey through each essential page, in Chromium, Firefox, WebKit and Microsoft Edge. It runs nightly at 03:00 UTC against frontend and backend `main`, and can be dispatched with branch inputs:

```
GitHub → Actions → Run Cross-Browser Regression Tests on GitHub → Run workflow
  frontend-branch: main
  backend-branch: main
```

It is independent of **Run Journey Tests**: each browser runs as its own job, **Cross-browser (<browser>)**, building its own stack in the service-template run, and uploads its own report and logs (`playwright-report-<browser>`, `docker-compose-logs-<browser>`). It never runs on a PR, so it is never a PR check. To run the set locally: `BROWSER=msedge SERVICE_TEMPLATE_ENABLED=true PROFILE=@cross-browser npm run test:github`.

---

## CDP Portal

1. Confirm the latest build is green in GitHub Actions (Actions → Publish).
2. Log into the CDP Portal → Test Suites → **bng-metric-journey-tests**.
3. Select environment, optionally set `PROFILE` (e.g. `@smoke`), choose configuration, click **Run**.
4. Results and the HTML report are available from the run page.

---

## Environment variables

| Variable                   | Default     | Description                                                                                                                          |
| -------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `RUN_MODE`                 | `local`     | `local` / `github` / `e2e` — selects base URL                                                                                        |
| `ENVIRONMENT`              | `dev`       | CDP environment name (used when `RUN_MODE=e2e`)                                                                                      |
| `BASE_URL`                 | _(derived)_ | Override the target URL directly                                                                                                     |
| `BROWSER`                  | `chromium`  | `chromium` / `firefox` / `webkit` / `msedge` (Microsoft Edge)                                                                        |
| `HEADED`                   | _(unset)_   | Set to `true` for headed browser                                                                                                     |
| `PROFILE`                  | _(unset)_   | Tag filter, e.g. `@smoke`, `@project-management`, or `@upload-file`. Uses Playwright `{ tag }` annotations.                          |
| `SERVICE_TEMPLATE_ENABLED` | `false`     | `true` runs the BNG Service template run, `false` the legacy run. Must match the stack's flag; `compose.yml` passes it to both apps. |

---

## Performance test suite

Performance tests are a separate JMeter suite in [DEFRA/bng-perf-tests](https://github.com/DEFRA/bng-perf-tests). Clone it alongside this repo (`../bng-perf-tests`); its README is the full reference.

### On CDP

1. Merge to `bng-perf-tests` `main` — the Publish workflow builds the image.
2. CDP Portal → Test Suites → **bng-perf-tests** → environment **perf-test** → **Run**. Under **Profile**, leave it blank for the full `standard` suite (~20 min), or enter `short` for the saturation test (~10 min). Names must match exactly.
3. Open the JMeter dashboard from the run page. The end of the task log has a plain-English summary.

### Locally, against the journey-tests stack

With the stack up (`docker compose up --wait -d`), run the perf container on the stack's Docker network:

```sh
cd ../bng-perf-tests
docker build -t bng-perf-tests:local .
docker run --rm --network bng-metric-journey-tests_bng-journey-tests \
  -v "$PWD/reports:/opt/perftest/reports" \
  -e ENVIRONMENT=local -e SERVICE_URL_SCHEME=http \
  -e FRONTEND_DOMAIN=bng-metric-frontend -e FRONTEND_PORT=3000 \
  -e BACKEND_DOMAIN=bng-metric-backend -e BACKEND_PORT=3001 \
  -e STUB_BASE_URL=http://cdp-defra-id-stub:3200/cdp-defra-id-stub \
  -e STUB_ISSUER_HOST=cdp-defra-id-stub:3200 \
  -e CDP_UPLOADER_URL=http://cdp-uploader:7337 \
  -e UPLOAD_S3_BUCKET=baseline-files \
  bng-perf-tests:local
```

- **Results:** `../bng-perf-tests/reports/index.html` (JMeter dashboard). The summary is printed at the end of the container output.
- **Shorter runs:** add `-e PROFILE=short` for the saturation test. For the home-page and project-list groups only (~25 s), add `-e STAGE_UPLOADS=false -e PROBE_THREADS=0 -e SIZE_RAMP_THREADS=0`.
- **Red is not a failed run:** assertion failures don't change the exit code. Only a setup failure exits non-zero, e.g. token, seeding, or no upload staged at all.
- **It writes to the stack's database** under the perf stub user: projects plus append-only audit rows. `docker compose down -v` clears them, along with all the stack's other data.
- **Network name** comes from this repo's folder name. If your clone is named differently, check it with `docker network ls`.
- **Report files are owned by root** because the container runs as root.
- The harness's `npm run perf` does not work against this stack: it expects the backend on host port 3001, which this stack does not publish.

---

## Licence

THIS INFORMATION IS LICENSED UNDER THE CONDITIONS OF THE OPEN GOVERNMENT LICENCE found at:

<http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3>

> Contains public sector information licensed under the Open Government licence v3
