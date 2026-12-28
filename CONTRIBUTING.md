# Contributing

This repo is the **realunit.app** website — public, static. See the
[README](README.md) for the architecture and the list of files under `public/`.

## Ground rules

- **No build toolchain for the site.** Plain HTML/CSS/JS only. Everything in
  `public/` ships verbatim to Cloudflare Pages — what you commit is what gets
  served. The one exception is the invite/promo HTML: `functions/_middleware.js`
  rewrites those bytes on the way out so crawlers see the code in
  `apple-itunes-app`, `og:*` and the App Links before any script runs. The landing for a code-bearing path is served by that Function too, not by `_redirects`: `_routes.json` hands `/invite`, `/invite/*`, `/promo` and `/promo/*` to it first, so the 200-rewrites never run and the asset lookup behind `context.next()` answers the path as asked — `404`, with the site's own 404 page. The platform is therefore asked first and only its `404` is replaced: the shell is read from the asset binding by name (`env.ASSETS.fetch`), checked against the two landing marks `id="state-loading"` and `aria-busy="true"`, injected, and answered `200`, for `HEAD` as well as `GET`. Every other answer stands — `/invite/` and `/promo/` are real files served `200`, rewritten in place for a `GET`, and `/invite` and `/invite/index.html` keep the `308` that canonicalises them. A `HEAD` carries no body to recognise the shell in, so it reads the shell from the binding like the `404` case does and answers as the `GET` would, without a body. Without the binding, or when the file under that name is not the shell, the platform's answer stands rather than an invented one. Nothing
  else is transformed, and there is no server-side rendering. The dev dependencies exist **only** for the quality gates below
  (formatting, HTML validation, unit tests, screenshots); nothing compiles or
  bundles the site.
- **Invite/promo HTML rewrite is banner, canonical, and store handoff.** Safari,
  Play, and share crawlers snapshot `apple-itunes-app`, `og:url`,
  `rel=canonical`, `twitter:url`, `og:title`, `twitter:title`,
  `og:description`, `twitter:description`, `og:image:alt`, `twitter:image:alt`,
  `og:locale`, `og:site_name`, html `lang`, the Play
  referrer, android-app / ios-app alternate links, Facebook App Links
  (`al:ios:url` / `al:android:url` are `realunit-wallet://…`; `al:android:class`
  is `swiss.realunit.app.MainActivity`; `al:web:url`
  is the HTTPS landing), and Twitter App Card `twitter:app:url:iphone` /
  `twitter:app:url:ipad` / `twitter:app:url:googleplay` (same custom scheme)
  from the HTML bytes before
  `/js/invite-banner.js` / `invite.js` run, so `functions/_middleware.js`
  (repo-root `functions/`, picked up by `wrangler pages deploy public`) and
  `scripts/dev-server.mjs` inject those from the request URL (www folded onto
  the apex). The code comes from the request path and query, read with the
  shared referral link rule ([docs/referral-link-rule.md](docs/referral-link-rule.md)),
  which `public/js/lib/referral-link.js` implements once for the page and the
  Function alike; a link without a code or a rejected one gets the generic
  tags. Change the rule only together with its text, the shared vectors and the
  app. The campaign code is in `og:title` / `twitter:title` /
  `og:description` / `og:image:alt` / `twitter:image:alt`; `?lang=en` sets English title/description/alt and `og:locale`;
  invitee names wait for lookup JS. The committed
  `public/invite` and `public/promo` HTML stay generic (`app-id` only, og:url /
  twitter:url `/invite/` or `/promo/`, `og:site_name` RealUnit, generic titles and descriptions, Play
  href without referrer, no `al:*`, no `twitter:app:*`, `format-detection`
  `telephone=no, date=no` so iOS does not turn the code or Aktionstext date
  into a link, `x-apple-data-detectors="false"` on `#ok-code` / `#ok-body`
  because Safari re-scans JS-inserted text, no inline
  `<script>`). Do not add other Pages Functions or server-side rendering.
- **Keep the page self-contained.** `public/_headers` sets a strict CSP:
  - No inline `<script>` and no third-party resources (scripts, styles, images,
    fonts). Load JS from **same-origin** files instead. `connect-src` names
    `api.dfx.swiss` and `dev.api.dfx.swiss` for the DFX API, and
    `api.opencryptopay.io` for the pay-locations page, which reads the published
    OpenCryptoPay place list and nothing else on that host. That page also loads
    the OpenFreeMap Liberty style, tiles, sprites, and glyphs from
    `https://tiles.openfreemap.org` (`connect-src` and `img-src`). The MapLibre
    script is vendored at `public/js/vendor/maplibre-gl.js` (5.6.1, BSD-3-Clause);
    it starts its worker from a blob URL, so `worker-src` allows `'self' blob:`.
    The zoom and compass icons are inline SVG `data:` URLs in the vendored
    stylesheet, so `img-src` allows `data:`. Adding any other host to that
    allowlist needs a reason in the PR.
  - Inline `style="…"` attributes and `<style>` blocks are fine (`style-src`
    allows `'unsafe-inline'`).
- **Put the reusable, side-effect-free JS in `public/js/lib/`.** That is the only
  browser code with a unit-coverage gate (see below); `functions/_middleware.js`
  and `functions/lib/**` have their own. DOM/network glue stays in the
  page-level scripts and is covered by the Playwright suite.
- **Don't put mutable files under `public/assets/`.** That path has an immutable,
  one-year cache header — only content-hashed or otherwise stable-named assets
  belong there. If a file's bytes may change under the same name, keep it out.
- **Public repo — never commit secrets or personal data.**

## Setup

- **Node 22** (`engines.node >= 22`)
- **Docker** — only for the visual regression gate

```bash
npm install
npm run serve   # preview at http://127.0.0.1:4173 (Cloudflare-Pages-like routing)
```

`npm run serve` mirrors the Cloudflare Pages routing (serves `public/` at the
root, custom 404). Note that `_headers` — CSP, cache-control — is applied by
**Cloudflare Pages only**, so CSP violations do **not** show up locally;
sanity-check anything touching scripts/images in the dev deployment.

## Quality gates

Every pull request must pass the gates below. CI runs Quality and Screenshots
on every pull request, including drafts. The guard waits for both before it
marks a pull request ready. Branch rulesets are unchanged.

| Gate              | Command                 | What it enforces                                                                                                                                                                                  |
| ----------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formatting        | `npm run format:check`  | Prettier formatting of the maintained code (the hand-written HTML pages are validated, not reformatted)                                                                                           |
| HTML validity     | `npm run validate:html` | Valid markup on every page under `public/`                                                                                                                                                        |
| Site completeness | `npm run check:site`    | Every `<html lang>`, every internal link/asset resolves, and each glue script loads its `js/lib` core first                                                                                       |
| Unit coverage     | `npm run test:coverage` | 100% line/branch/function/statement coverage of the extracted browser logic (`public/js/lib/**`) and of `functions/_middleware.js`; `functions/lib/**` is ratcheted at the level it reaches today |
| Functional        | `npm run test:e2e`      | Playwright smoke + behavior suite (every page loads, platform detection, the full confirm flow)                                                                                                   |
| Visual regression | `npm run e2e:docker`    | Every view in the visual matrix (page × viewport × language × state) matches its committed baseline, then `check:visual`                                                                          |

`npm run check` runs the first four locally in one go. The Playwright suites run
against a local dev server (`test:e2e`); the visual gate runs in a pinned
container (see below).

### CI

- **Quality** (`.github/workflows/quality.yml`) — the first four gates.
- **Screenshots** (`.github/workflows/visual.yml`) — the visual gate, in the
  pinned Playwright container.

Both run on every pull request and on pushes to `develop`/`main`. Leaving
draft does not start them again. They run on GitHub-hosted runners only, with
a read-only token and no secrets (also for pull requests from forks). Each run,
waiting and the guard run it starts included, stays under ten minutes, and a
new commit of a pull request cancels its older run. The completion of Quality
and of Screenshots starts `dfx pr guard` (`workflow_run`), so each counts
together with that guard run: Quality (limit 3 minutes) and its guard (2) end
by minute 5; Screenshots (7) and its guard (2, which waits at most for the
guard of Quality of the same event, branch and head; push and pull request
runs of one commit have separate guard groups) end by minute 9. Inside the Screenshots limit, the Playwright
step has a limit of 5 minutes and the report upload, which runs only after a
failed step, one of 1 minute. Make a slow job faster instead of raising a
limit. The deploys (5 minutes), the release pull request (4 minutes, it may
wait behind its own previous run) and the guard for a comment (2 minutes, it
may wait behind one guard run for a comment on the same pull request) stay
under ten minutes as well; only the scheduled guard sweep of all open pull
requests may take up to 45 minutes.

`dfx pr guard` is the one deliberate exception to "no write token in runs a
pull request starts": it has the write scopes its guide requires, but those
runs use the workflow of the default branch, only run the trusted guard action
pinned to a reviewed commit of `DFXswiss/agent`, and never check out or run
pull request code. It runs after Quality and Screenshots, on comments, on
schedule and by hand. It does not use `pull_request_target`, which GitHub
blocks by default in public repositories: after an edit of a pull request, or
when a person marks it Ready, the guard acts at its next run.

## A38

This repository requires A38 according to the canonical A38 standard in
[DFXswiss/agent](https://github.com/DFXswiss/agent/blob/3528240c62d72e8f50f8ec5ddda0c4d213f0f04a/docs/a38.md)
at commit `3528240c62d72e8f50f8ec5ddda0c4d213f0f04a`. Repo job selection:
`.github/a38.json`. Target-branch applicability and fork workflow approval:
`.github/pr-guard.json`. `dfx pr guard` is
[wired in](https://github.com/DFXswiss/agent/blob/3528240c62d72e8f50f8ec5ddda0c4d213f0f04a/docs/a38-guard.md#how-fork-github-actions-are-meant-to-work).

This is a **public** repository. GitHub-hosted runners execute Quality and
Screenshots. A38 does not replace those GitHub checks. The author report only
covers the Quality job in `.github/a38.json` (Node 22: `npm ci --no-audit
--no-fund`, `npm run format:check`, `npm run validate:html`, `npm run
check:site`, `npm run test:coverage`). Do not run the Playwright screenshot
suite locally for A38.

Draft pull requests run the GitHub CI jobs. GitHub holds fork runs from
external contributors as `action_required`. Ready does not start CI. After a
fresh A38 enforce pass on the current head, `dfx pr guard` approves those
waiting initial runs, then sets Ready when the review rule below is met,
Quality and Screenshots are green, and the pull request is mergeable.
A draft that a person sets stays draft until a person marks the pull request
Ready or a first-run review comment posted after that draft names the current head.

Two reviews are required before Ready. One review is enough only when the
pull request opener is listed in one_review_authors in the trusted
.github/pr-guard.json on the default branch. A missing file, a missing key,
or an empty list keeps two reviews required. An entry that exists only on
the pull request head does not count.

The newest well-formed second review comment
that covers the current head returns a Ready pull request to draft when its
`blocks_merge` is true and it counts at least one defect; a newer well-formed
second review with `blocks_merge` false clears that. Whether a review stays
valid at a new head is decided only by
[the central rule of DFXswiss/agent](https://github.com/DFXswiss/agent/blob/develop/docs/a38.md#review-records).
The merger does not click Approve and run workflows. Do not ask a maintainer to approve workflow runs.
Post the Quality report on the current head. Every new head needs a new report. Authors with
write access to `RealUnitCH/web` do not need a report.

`develop` is enforced. `main` is excluded, because a release pull request onto
`main` is out of scope. Any other base defaults to enforce.

## Browser JS and unit coverage

The shipped page scripts (`public/platform.js`,
`public/confirm-aktionariat/confirm.js`) are classic, DOM-coupled IIFEs. Rather
than chase 100% coverage through the DOM, the **pure** logic — platform
detection, language resolution, API-base derivation, response→state mapping, and
the i18n copy, and the referral link rule — is extracted into `public/js/lib/`
(side-effect free, exposed on a global) and unit-tested to 100% with Vitest +
jsdom. `referral-link.js` is also imported by `functions/lib/itunes-banner.js`,
so the Pages Function runs the very file the browser loads. Everything else
is covered end-to-end by the Playwright functional suite
(`tests/behavior.spec.mjs`).

If you add a file under `public/js/lib/`, it must reach 100% coverage or the
Quality gate fails (the threshold reports every matched file, tested or not). A
glue script must load its core first — `check:site` enforces the ordering.

## Visual regression & baselines

Screenshots are only reproducible when they render against the exact browsers the
baselines were generated with. Therefore:

- Baselines are generated and compared **inside the pinned container**
  (`mcr.microsoft.com/playwright:v<version>-noble`).
- `@playwright/test` is pinned to an **exact** version equal to that image tag. A
  guard step in `visual.yml` fails the build if the two drift apart.
- **Never** generate baselines on macOS/Windows — they would not match the Linux
  CI render.

```bash
npm run e2e:docker          # run the suite + compare against baselines + check:visual
npm run e2e:docker:update   # regenerate baselines after an intentional UI change
```

The visual matrix lives in `tests/pages.mjs` (`VIEWS`), which is the single
source of truth — do not maintain a second list here. It currently covers seven
families: the invite and promo landings (each in their loading, resolved,
invalid, missing-code, platform-matched and JS-less variants), the confirm-page states,
the account-merge pages, the home landing in its equal-badge and
platform-matched layouts, the pay-locations page (published places, empty,
error, selected place, and English), and the 404 page — across `desktop-chromium`,
`tablet-chromium` and `mobile-safari`. `check:visual` enforces that every view × applicable viewport
has exactly one committed baseline, nothing is orphaned, and the report ran them
all. When you intentionally change a page's look, run `e2e:docker:update` and
commit the updated PNGs under `tests/__screenshots__/`.

Pay-map baselines (`pay-places`, `pay-place`, `pay-places-en`) are committed
screenshots of the whole page, including the live map. Do not mask that map.
The suite compares every other baseline with `maxDiffPixelRatio: 0`. Those
three views allow up to 8000 differing pixels, because the tile raster is not
byte-stable (CI has failed on a 2-pixel difference and on a 573-pixel
difference, both inside the map). The map rectangle is much larger than that
budget, so a restyle of the tiles still fails.

## Branch & PR flow

- Feature branch → PR into **`develop`** (the default branch).
- Merging to `develop` auto-deploys to **dev.realunit.app**.
- The `develop → main` release PR is opened automatically — no need to create it.
- Merging that PR to **`main`** deploys production, **realunit.app**.

## PR expectations

- Small, focused diffs.
- **English** commit messages and code comments; **German** for user-facing page
  text.
- Run **`npm run check`** and the Playwright suites before requesting review.
- Confirm no CSP violations in the dev deployment for anything touching scripts,
  images, or external resources.
