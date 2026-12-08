/**
 * Pure, side-effect-free helpers + copy shared by
 * confirm-aktionariat/confirm.js.
 *
 * Loaded as a classic script *before* confirm.js so window.RealUnitConfirm exists
 * when confirm.js runs. Kept free of DOM/network access so it can be unit-tested
 * in isolation with 100% coverage (see test/confirm-core.test.mjs); the DOM and
 * fetch glue stays in confirm.js and is covered by the Playwright functional
 * suite.
 */
(function (global) {
  'use strict';

  var SUPPORTED_LANGS = ['de', 'en'];

  // The host names realunit.app is served under. On these the local-preview mock
  // hook is refused and the API base is fixed, so a shared production link can
  // neither render a spoofed confirmation nor be pointed at an arbitrary API.
  var REALUNIT_HOSTS = ['realunit.app', 'www.realunit.app', 'dev.realunit.app'];

  // Copy for every state, German (authored) + English. Both languages carry the
  // exact same keys — test/confirm-core.test.mjs enforces parity and that every
  // data-i18n key used in the page is present here.
  var I18N = {
    de: {
      'doc.title': 'RealUnit — Adressbestätigung',
      'doc.desc': 'Bestätigung Ihrer RealUnit-Wallet-Adresse.',
      'ready.title': 'Wallet-Adresse bestätigen',
      'ready.body':
        'Mit einem Klick bestätigen Sie Ihre RealUnit-Wallet-Adresse für diese E-Mail-Adresse.',
      'ready.email': 'E-Mail-Adresse',
      'ready.cta': 'Jetzt bestätigen',
      'loading.title': 'Bestätigung läuft…',
      'loading.body': 'Einen Moment, wir bestätigen Ihre Wallet-Adresse.',
      'confirmed.title': 'Adresse bestätigt',
      'confirmed.desktop':
        'Ihre RealUnit-Wallet-Adresse ist bestätigt. Kehren Sie auf Ihrem Smartphone zur RealUnit-App zurück.',
      'confirmed.mobile': 'Ihre RealUnit-Wallet-Adresse ist bestätigt.',
      'confirmed.cta': 'Zurück zur App',
      'invalid.title': 'Link ungültig oder abgelaufen',
      'invalid.body':
        'Dieser Bestätigungslink ist ungültig oder bereits abgelaufen. Bitte fordern Sie in der App einen neuen an.',
      'unavailable.title': 'Dienst vorübergehend nicht erreichbar',
      'unavailable.body':
        'Wir konnten die Bestätigung gerade nicht abschliessen. Bitte versuchen Sie es in ein paar Minuten erneut.',
      'unavailable.cta': 'Erneut versuchen',
      'no-registration.title': 'Link passt zu keiner Registrierung',
      'no-registration.body':
        'Ihre E-Mail-Adresse wurde zwar bestätigt, aber wir haben dazu keine Wallet-Registrierung gefunden. Bitte prüfen Sie, ob Sie in der RealUnit-App eine andere E-Mail-Adresse verwendet haben, oder kontaktieren Sie unseren Support.',
    },
    en: {
      'doc.title': 'RealUnit — Address confirmation',
      'doc.desc': 'Confirm your RealUnit wallet address.',
      'ready.title': 'Confirm your wallet address',
      'ready.body':
        'With one click you confirm your RealUnit wallet address for this email address.',
      'ready.email': 'Email address',
      'ready.cta': 'Confirm now',
      'loading.title': 'Confirming…',
      'loading.body': 'One moment — we’re confirming your wallet address.',
      'confirmed.title': 'Address confirmed',
      'confirmed.desktop':
        'Your RealUnit wallet address is confirmed. Return to the RealUnit app on your phone.',
      'confirmed.mobile': 'Your RealUnit wallet address is confirmed.',
      'confirmed.cta': 'Back to the app',
      'invalid.title': 'Link invalid or expired',
      'invalid.body':
        'This confirmation link is invalid or has already expired. Please request a new one in the app.',
      'unavailable.title': 'Service temporarily unavailable',
      'unavailable.body':
        'We couldn’t complete the confirmation right now. Please try again in a few minutes.',
      'unavailable.cta': 'Try again',
      'no-registration.title': 'Link doesn’t match a registration',
      'no-registration.body':
        'Your email address was confirmed, but we couldn’t find a wallet registration for it. Please check whether you used a different email address in the RealUnit app, or contact our support.',
    },
  };

  // Two-letter, lower-cased language tag; '' for a missing/non-string value.
  function normalizeLang(value) {
    if (typeof value !== 'string') {
      return '';
    }
    return value.slice(0, 2).toLowerCase();
  }

  // Resolve the active language. A present ?lang= is authoritative: it is
  // validated and, if unsupported, falls back to the default WITHOUT consulting
  // the browser language — the browser is only a fallback when no ?lang= is given.
  // This mirrors the original short-circuit `(urlLang || navigatorLang ||
  // default)` + supported check. Both urlLang and navigatorLang may be
  // null/undefined (no param / no navigator.language) — treated as absent, and an
  // empty ?lang= (`?lang=`) falls through to the browser just like the original.
  function resolveLang(options) {
    var supported = options.supported;
    var fromUrl = normalizeLang(options.urlLang);
    if (fromUrl) {
      return supported.indexOf(fromUrl) !== -1 ? fromUrl : options.defaultLang;
    }
    var fromNavigator = normalizeLang(options.navigatorLang);
    if (supported.indexOf(fromNavigator) !== -1) {
      return fromNavigator;
    }
    return options.defaultLang;
  }

  // The hosts the local dev server and the Playwright suites run on. Only here
  // are the preview switches (?mock=, ?api=) honoured; every other host — a
  // production name, a Pages alias, a preview deploy — ignores them.
  var LOCAL_PREVIEW_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

  // A fully qualified name may end in a dot: realunit.app. is realunit.app.
  function foldHost(host) {
    return String(host || '')
      .toLowerCase()
      .replace(/\.$/, '');
  }

  function isRealUnitHost(host) {
    return REALUNIT_HOSTS.indexOf(foldHost(host)) !== -1;
  }

  function isLocalPreviewHost(host) {
    return LOCAL_PREVIEW_HOSTS.indexOf(foldHost(host)) !== -1;
  }

  // Resolve the DFX API base for a host. Production hosts are fixed; a local
  // preview host may name another base with ?api=; every other host gets DEV.
  // There is no silent production default — an unknown host is pointed at DEV.
  function apiBase(options) {
    var host = foldHost(options.host);
    if (host === 'realunit.app' || host === 'www.realunit.app') {
      return 'https://api.dfx.swiss';
    }
    if (host === 'dev.realunit.app') {
      return 'https://dev.api.dfx.swiss';
    }
    if (options.paramApi && isLocalPreviewHost(host)) {
      return options.paramApi;
    }
    return 'https://dev.api.dfx.swiss';
  }

  // True only when all three link params are present and non-empty.
  function hasRequiredParams(params) {
    return Boolean(params.email && params.code && params.user);
  }

  // Web-only control params that configure the confirm PAGE itself (the local-
  // preview API override and the mock hook). They are not part of the Aktionariat
  // mail-link data, so they are never forwarded to the API.
  var WEB_ONLY_PARAMS = ['api', 'mock'];

  // Build the confirmation endpoint URL from the COMPLETE incoming query. The email
  // is lower-cased before encoding: confirmation links can arrive with a mixed-case
  // address (mail clients, manual copy) and the address is matched case-
  // insensitively, so normalizing here avoids a spurious 400 that would surface to
  // the user as a misleading "temporarily unavailable" loop. code and user are
  // opaque, case-sensitive tokens and are left untouched. Every OTHER param the
  // link carries (e.g. a wallet address / connection id) is forwarded verbatim so
  // the API can audit the full incoming request; only the web's own control params
  // (api/mock) are stripped.
  function buildConfirmUrl(base, params) {
    var query =
      'email=' +
      encodeURIComponent(String(params.email).toLowerCase()) +
      '&code=' +
      encodeURIComponent(params.code) +
      '&user=' +
      encodeURIComponent(params.user);

    Object.keys(params).forEach(function (key) {
      if (key === 'email' || key === 'code' || key === 'user') return;
      if (WEB_ONLY_PARAMS.indexOf(key) !== -1) return;
      query += '&' + encodeURIComponent(key) + '=' + encodeURIComponent(params[key]);
    });

    return base + '/v1/realunit/confirm-aktionariat?' + query;
  }

  // Map an API response to a UI state. Any non-2xx (validation 400, rate-limit
  // 429, 5xx) is a transient/unknown state → 'unavailable' (retryable), never a
  // hard rejection. On 2xx the body's own status decides: 'confirmed_no_registration'
  // (the email was confirmed but no wallet registration matched it — a permanent
  // outcome, not a transient failure) maps to the dedicated 'no-registration' state,
  // the other recognized statuses pass through unchanged, and an unrecognized
  // status is treated as unavailable rather than trusted.
  function mapResult(response) {
    if (!response.ok) {
      return 'unavailable';
    }
    var status = response.body && response.body.status;
    if (status === 'confirmed_no_registration') {
      return 'no-registration';
    }
    if (status === 'confirmed' || status === 'invalid' || status === 'unavailable') {
      return status;
    }
    return 'unavailable';
  }

  global.RealUnitConfirm = {
    SUPPORTED_LANGS: SUPPORTED_LANGS,
    I18N: I18N,
    resolveLang: resolveLang,
    isRealUnitHost: isRealUnitHost,
    isLocalPreviewHost: isLocalPreviewHost,
    apiBase: apiBase,
    hasRequiredParams: hasRequiredParams,
    buildConfirmUrl: buildConfirmUrl,
    mapResult: mapResult,
  };
})(window);
