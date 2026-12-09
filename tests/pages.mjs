// Single source of truth for the dev-server port, the pages under test, the
// Playwright projects (viewports) and the visual matrix. Imported by
// playwright.config.mjs, scripts/dev-server.mjs, scripts/check-visual.mjs and
// every spec so the matrix is declared exactly once.

export const PORT = 4173;

// Every public HTML page, used by the smoke spec. `/confirm-aktionariat/` and
// `/account-merge/` load with no query params, so they render the "invalid link"
// state without making a network request. Bare `/invite` and `/promo` (no code)
// are the same: invalid, no API call.
export const PAGES = [
  '/',
  '/confirm-aktionariat/',
  '/account-merge/',
  '/404.html',
  '/invite/AB12CD?mock=1',
  '/invite/AB12CD?mock=spent',
  '/promo/EVT1?mock=1',
  '/promo/EVT1?mock=spent',
  '/invite',
  '/promo',
  '/privacy/',
  '/privacy/en/',
  '/pay/',
  '/pay/en/',
];

// Viewports the visual suite renders: desktop, a real tablet width, and a phone.
export const PROJECTS = ['desktop-chromium', 'tablet-chromium', 'mobile-safari'];

// The visual matrix. Each VIEW is one screenshot scenario:
//   slug     — baseline filename (without extension), unique across the matrix
//   path     — URL to load (query string carries ?mock=/?lang= where needed)
//   platform — optional forced platform ('ios' | 'android'); applied via a UA
//              override before the page scripts run, so platform.js sets
//              html[data-platform] deterministically regardless of the device
//   waitFor  — optional state to wait for before the shot. Confirm uses
//              'ready' | 'confirmed' | 'invalid' | 'no-registration' |
//              'unavailable'; merge
//              uses 'preview' | 'confirmed' | 'already-completed' |
//              'rejected' | 'used' | 'expired' | 'changed' | 'invalid' |
//              'unavailable'. Pay locations use 'places' | 'empty' | 'error'.
//              The ?mock hook renders it before the shot.
//   noJs     — optional; render this view with scripting disabled. The landings
//              resolve their code in JS, so without it they would sit in the
//              loading state for ever; the <noscript> panel is what the visitor
//              actually sees, and it is a real page state like any other
//   projects — the viewports this view applies to
//
// Coverage: the landing page in both its equal-badge (desktop/tablet) and
// platform-matched (iOS/Android phone) layouts, every confirm-page end state in
// both languages and both the desktop and phone confirmed variants, every
// account-merge end state (same pattern), and the 404 page — each on the
// viewports where it differs.
export const VIEWS = [
  // Landing — equal-badge layout (desktop/tablet get no data-platform).
  { slug: 'home', path: '/', projects: ['desktop-chromium', 'tablet-chromium'] },
  // Landing — platform-matched layout, the matching store badge enlarged.
  { slug: 'home-ios', path: '/', platform: 'ios', projects: ['mobile-safari'] },
  { slug: 'home-android', path: '/', platform: 'android', projects: ['mobile-safari'] },

  // Confirm-page language is pinned explicitly per view: the page's default
  // follows navigator.language (Playwright's default locale is en-US), so the DE
  // and EN views set ?lang= to snapshot each language deterministically.
  // Confirm — a valid link before the click: what it confirms and the button.
  // No ?mock: the page sends nothing until the button is clicked.
  {
    slug: 'confirm-ready',
    path: '/confirm-aktionariat/?email=anna.muster%40example.com&code=C&user=U&lang=de',
    waitFor: 'ready',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'confirm-ready-en',
    path: '/confirm-aktionariat/?email=anna.muster%40example.com&code=C&user=U&lang=en',
    waitFor: 'ready',
    projects: ['desktop-chromium'],
  },
  // Confirm — confirmed state, German, desktop copy ("return on your phone").
  {
    slug: 'confirm-confirmed',
    path: '/confirm-aktionariat/?mock=confirmed&lang=de',
    waitFor: 'confirmed',
    projects: ['desktop-chromium', 'tablet-chromium'],
  },
  // Confirm — confirmed state on a phone: the "back to the app" button appears.
  {
    slug: 'confirm-confirmed-mobile',
    path: '/confirm-aktionariat/?mock=confirmed&lang=de',
    platform: 'ios',
    waitFor: 'confirmed',
    projects: ['mobile-safari'],
  },
  // Confirm — confirmed state, English copy.
  {
    slug: 'confirm-confirmed-en',
    path: '/confirm-aktionariat/?mock=confirmed&lang=en',
    waitFor: 'confirmed',
    projects: ['desktop-chromium'],
  },
  // Confirm — invalid state (bad/expired link).
  {
    slug: 'confirm-invalid',
    path: '/confirm-aktionariat/?mock=invalid&lang=de',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'confirm-invalid-en',
    path: '/confirm-aktionariat/?mock=invalid&lang=en',
    waitFor: 'invalid',
    projects: ['desktop-chromium'],
  },
  // Confirm — no-registration state (email confirmed, no wallet registration
  // matched it — a permanent outcome, no retry CTA).
  {
    slug: 'confirm-no-registration',
    path: '/confirm-aktionariat/?mock=no-registration&lang=de',
    waitFor: 'no-registration',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'confirm-no-registration-en',
    path: '/confirm-aktionariat/?mock=no-registration&lang=en',
    waitFor: 'no-registration',
    projects: ['desktop-chromium'],
  },
  // Confirm — service unavailable (the retry button is shown).
  {
    slug: 'confirm-unavailable',
    path: '/confirm-aktionariat/?mock=unavailable&lang=de',
    waitFor: 'unavailable',
    projects: ['desktop-chromium', 'mobile-safari'],
  },
  {
    slug: 'confirm-unavailable-en',
    path: '/confirm-aktionariat/?mock=unavailable&lang=en',
    waitFor: 'unavailable',
    projects: ['desktop-chromium'],
  },

  // Account-merge — the open request with its two buttons (the ?mock hook fills
  // it with a masked sample address and mail).
  {
    slug: 'merge-preview',
    path: '/account-merge/?mock=preview&lang=de',
    waitFor: 'preview',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'merge-preview-en',
    path: '/account-merge/?mock=preview&lang=en',
    waitFor: 'preview',
    projects: ['desktop-chromium'],
  },
  // Account-merge — request rejected, nothing merged.
  {
    slug: 'merge-rejected',
    path: '/account-merge/?mock=rejected&lang=de',
    waitFor: 'rejected',
    projects: ['desktop-chromium', 'mobile-safari'],
  },
  {
    slug: 'merge-rejected-en',
    path: '/account-merge/?mock=rejected&lang=en',
    waitFor: 'rejected',
    projects: ['desktop-chromium'],
  },
  // Account-merge — a click found the request already handled (HTTP 409).
  {
    slug: 'merge-used',
    path: '/account-merge/?mock=used&lang=de',
    waitFor: 'used',
    projects: ['desktop-chromium'],
  },
  {
    slug: 'merge-used-en',
    path: '/account-merge/?mock=used&lang=en',
    waitFor: 'used',
    projects: ['desktop-chromium'],
  },
  // Account-merge — expired link.
  {
    slug: 'merge-expired',
    path: '/account-merge/?mock=expired&lang=de',
    waitFor: 'expired',
    projects: ['desktop-chromium', 'mobile-safari'],
  },
  {
    slug: 'merge-expired-en',
    path: '/account-merge/?mock=expired&lang=en',
    waitFor: 'expired',
    projects: ['desktop-chromium'],
  },
  // Account-merge — the accounts changed since the request.
  {
    slug: 'merge-changed',
    path: '/account-merge/?mock=changed&lang=de',
    waitFor: 'changed',
    projects: ['desktop-chromium'],
  },
  {
    slug: 'merge-changed-en',
    path: '/account-merge/?mock=changed&lang=en',
    waitFor: 'changed',
    projects: ['desktop-chromium'],
  },
  // Account-merge — confirmed state, German, desktop copy ("return on your phone").
  {
    slug: 'merge-confirmed',
    path: '/account-merge/?mock=confirmed&lang=de',
    waitFor: 'confirmed',
    projects: ['desktop-chromium', 'tablet-chromium'],
  },
  // Account-merge — confirmed state on a phone: the "back to the app" button appears.
  {
    slug: 'merge-confirmed-mobile',
    path: '/account-merge/?mock=confirmed&lang=de',
    platform: 'ios',
    waitFor: 'confirmed',
    projects: ['mobile-safari'],
  },
  // Account-merge — confirmed state, English copy.
  {
    slug: 'merge-confirmed-en',
    path: '/account-merge/?mock=confirmed&lang=en',
    waitFor: 'confirmed',
    projects: ['desktop-chromium'],
  },
  // Account-merge — already-completed state (the request was already merged).
  {
    slug: 'merge-already-completed',
    path: '/account-merge/?mock=already-completed&lang=de',
    waitFor: 'already-completed',
    projects: ['desktop-chromium', 'mobile-safari'],
  },
  {
    slug: 'merge-already-completed-en',
    path: '/account-merge/?mock=already-completed&lang=en',
    waitFor: 'already-completed',
    projects: ['desktop-chromium'],
  },
  // Account-merge — invalid state (no code or an unknown code).
  {
    slug: 'merge-invalid',
    path: '/account-merge/?mock=invalid&lang=de',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'merge-invalid-en',
    path: '/account-merge/?mock=invalid&lang=en',
    waitFor: 'invalid',
    projects: ['desktop-chromium'],
  },
  // Account-merge — service unavailable (the retry button is shown).
  {
    slug: 'merge-unavailable',
    path: '/account-merge/?mock=unavailable&lang=de',
    waitFor: 'unavailable',
    projects: ['desktop-chromium', 'mobile-safari'],
  },
  {
    slug: 'merge-unavailable-en',
    path: '/account-merge/?mock=unavailable&lang=en',
    waitFor: 'unavailable',
    projects: ['desktop-chromium'],
  },

  // Custom 404 page.
  {
    slug: 'notfound',
    path: '/404.html',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },

  // Invite landing — personal greeting, stores, copy (no live API).
  {
    slug: 'invite-ok',
    path: '/invite/AB12CD?mock=1&lang=de',
    waitFor: 'ok',
    projects: ['desktop-chromium', 'tablet-chromium'],
  },
  {
    slug: 'invite-loading',
    path: '/invite/AB12CD?mock=loading&lang=de',
    waitFor: 'loading',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-loading-en',
    path: '/invite/AB12CD?mock=loading&lang=en',
    waitFor: 'loading',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-loading-android',
    path: '/invite/AB12CD?mock=loading&lang=de',
    platform: 'android',
    waitFor: 'loading',
    projects: ['mobile-safari'],
  },
  {
    slug: 'invite-loading-en-android',
    path: '/invite/AB12CD?mock=loading&lang=en',
    platform: 'android',
    waitFor: 'loading',
    projects: ['mobile-safari'],
  },
  {
    slug: 'invite-ok-ios',
    path: '/invite/AB12CD?mock=1&lang=de',
    platform: 'ios',
    waitFor: 'ok',
    projects: ['mobile-safari'],
  },
  {
    slug: 'invite-ok-android',
    path: '/invite/AB12CD?mock=1&lang=de',
    platform: 'android',
    waitFor: 'ok',
    projects: ['mobile-safari'],
  },
  {
    slug: 'invite-ok-en',
    path: '/invite/AB12CD?mock=1&lang=en',
    waitFor: 'ok',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-ok-fallback',
    path: '/invite/AB12CD?mock=fallback&lang=de',
    waitFor: 'ok',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-ok-fallback-en',
    path: '/invite/AB12CD?mock=fallback&lang=en',
    waitFor: 'ok',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-ok-fallback-android',
    path: '/invite/AB12CD?mock=fallback&lang=de',
    platform: 'android',
    waitFor: 'ok',
    projects: ['mobile-safari'],
  },
  {
    slug: 'invite-invalid',
    path: '/invite/AB12CD?mock=invalid&lang=de',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-missing-code',
    path: '/invite',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-missing-code-en',
    path: '/invite?lang=en',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-missing-code-android',
    path: '/invite',
    platform: 'android',
    waitFor: 'invalid',
    projects: ['mobile-safari'],
  },
  {
    slug: 'invite-invalid-en',
    path: '/invite/AB12CD?mock=invalid&lang=en',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-invalid-android',
    path: '/invite/AB12CD?mock=invalid&lang=de',
    platform: 'android',
    waitFor: 'invalid',
    projects: ['mobile-safari'],
  },
  {
    slug: 'invite-invalid-en-android',
    path: '/invite/AB12CD?mock=invalid&lang=en',
    platform: 'android',
    waitFor: 'invalid',
    projects: ['mobile-safari'],
  },
  {
    slug: 'invite-unavailable',
    path: '/invite/AB12CD?mock=unavailable&lang=de',
    waitFor: 'unavailable',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-unavailable-en',
    path: '/invite/AB12CD?mock=unavailable&lang=en',
    waitFor: 'unavailable',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-unavailable-android',
    path: '/invite/AB12CD?mock=unavailable&lang=de',
    platform: 'android',
    waitFor: 'unavailable',
    projects: ['mobile-safari'],
  },
  {
    slug: 'invite-unavailable-en-android',
    path: '/invite/AB12CD?mock=unavailable&lang=en',
    platform: 'android',
    waitFor: 'unavailable',
    projects: ['mobile-safari'],
  },
  {
    slug: 'invite-spent',
    path: '/invite/AB12CD?mock=spent&lang=de',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-spent-en',
    path: '/invite/AB12CD?mock=spent&lang=en',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'invite-spent-android',
    path: '/invite/AB12CD?mock=spent&lang=de',
    platform: 'android',
    waitFor: 'invalid',
    projects: ['mobile-safari'],
  },
  {
    slug: 'promo-ok',
    path: '/promo/EVT1?mock=1&lang=de',
    waitFor: 'ok',
    projects: ['desktop-chromium', 'tablet-chromium'],
  },
  {
    slug: 'promo-loading',
    path: '/promo/EVT1?mock=loading&lang=de',
    waitFor: 'loading',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-loading-en',
    path: '/promo/EVT1?mock=loading&lang=en',
    waitFor: 'loading',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-loading-android',
    path: '/promo/EVT1?mock=loading&lang=de',
    platform: 'android',
    waitFor: 'loading',
    projects: ['mobile-safari'],
  },
  {
    slug: 'promo-loading-en-android',
    path: '/promo/EVT1?mock=loading&lang=en',
    platform: 'android',
    waitFor: 'loading',
    projects: ['mobile-safari'],
  },
  {
    slug: 'promo-ok-ios',
    path: '/promo/EVT1?mock=1&lang=de',
    platform: 'ios',
    waitFor: 'ok',
    projects: ['mobile-safari'],
  },
  {
    slug: 'promo-ok-android',
    path: '/promo/EVT1?mock=1&lang=de',
    platform: 'android',
    waitFor: 'ok',
    projects: ['mobile-safari'],
  },
  {
    slug: 'promo-ok-en',
    path: '/promo/EVT1?mock=1&lang=en',
    waitFor: 'ok',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-ok-fallback',
    path: '/promo/EVT1?mock=fallback&lang=de',
    waitFor: 'ok',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-ok-fallback-en',
    path: '/promo/EVT1?mock=fallback&lang=en',
    waitFor: 'ok',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-ok-fallback-android',
    path: '/promo/EVT1?mock=fallback&lang=de',
    platform: 'android',
    waitFor: 'ok',
    projects: ['mobile-safari'],
  },
  {
    slug: 'promo-invalid',
    path: '/promo/EVT1?mock=invalid&lang=de',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-missing-code',
    path: '/promo',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-missing-code-en',
    path: '/promo?lang=en',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-missing-code-android',
    path: '/promo',
    platform: 'android',
    waitFor: 'invalid',
    projects: ['mobile-safari'],
  },
  {
    slug: 'promo-invalid-en',
    path: '/promo/EVT1?mock=invalid&lang=en',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-invalid-android',
    path: '/promo/EVT1?mock=invalid&lang=de',
    platform: 'android',
    waitFor: 'invalid',
    projects: ['mobile-safari'],
  },
  {
    slug: 'promo-invalid-en-android',
    path: '/promo/EVT1?mock=invalid&lang=en',
    platform: 'android',
    waitFor: 'invalid',
    projects: ['mobile-safari'],
  },
  {
    slug: 'promo-unavailable',
    path: '/promo/EVT1?mock=unavailable&lang=de',
    waitFor: 'unavailable',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-unavailable-en',
    path: '/promo/EVT1?mock=unavailable&lang=en',
    waitFor: 'unavailable',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-unavailable-android',
    path: '/promo/EVT1?mock=unavailable&lang=de',
    platform: 'android',
    waitFor: 'unavailable',
    projects: ['mobile-safari'],
  },
  {
    slug: 'promo-unavailable-en-android',
    path: '/promo/EVT1?mock=unavailable&lang=en',
    platform: 'android',
    waitFor: 'unavailable',
    projects: ['mobile-safari'],
  },
  {
    slug: 'promo-spent',
    path: '/promo/EVT1?mock=spent&lang=de',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-spent-en',
    path: '/promo/EVT1?mock=spent&lang=en',
    waitFor: 'invalid',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-spent-android',
    path: '/promo/EVT1?mock=spent&lang=de',
    platform: 'android',
    waitFor: 'invalid',
    projects: ['mobile-safari'],
  },
  // The JS-less landings. Nothing resolves the code without scripting, so the
  // <noscript> panel replaces the loading state; it carries user-facing copy in
  // both languages and is covered here on every viewport it can reach.
  {
    slug: 'invite-noscript',
    path: '/invite/AB12CD',
    noJs: true,
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'promo-noscript',
    path: '/promo/EVT1',
    noJs: true,
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },

  // Pay locations. The populated map is the committed published shop list,
  // the same snapshot the app baselines use. Empty and error stay local mocks.
  {
    slug: 'pay-places',
    path: '/pay/',
    waitFor: 'places',
    placesFixture: 'tests/fixtures/published-places.json',
    projects: ['desktop-chromium', 'tablet-chromium', 'mobile-safari'],
  },
  {
    slug: 'pay-empty',
    path: '/pay/?mock=empty',
    waitFor: 'empty',
    projects: ['desktop-chromium', 'mobile-safari'],
  },
  {
    slug: 'pay-error',
    path: '/pay/?mock=error',
    waitFor: 'error',
    projects: ['desktop-chromium'],
  },
  {
    slug: 'pay-place',
    path: '/pay/',
    waitFor: 'places',
    placesFixture: 'tests/fixtures/published-places.json',
    openFirstPin: true,
    projects: ['desktop-chromium'],
  },
  {
    slug: 'pay-places-en',
    path: '/pay/en/',
    waitFor: 'places',
    placesFixture: 'tests/fixtures/published-places.json',
    projects: ['desktop-chromium'],
  },
];

// Projects a given view applies to.
export function projectsForView(view) {
  return view.projects;
}

// Every (view, project) pair that should produce a baseline.
export function visualMatrix() {
  const pairs = [];
  for (const view of VIEWS) {
    for (const project of projectsForView(view)) {
      pairs.push({ view, project });
    }
  }
  return pairs;
}
