/* DOM + network glue for the Aktionariat address-confirmation page. The pure,
   testable logic (language resolution, host/API-base derivation, response → state
   mapping, and the i18n copy) lives in js/lib/confirm-core.js, loaded before this
   file; everything here touches the DOM/network and is covered by the Playwright
   functional suite. */
(function () {
  'use strict';

  var core = window.RealUnitConfirm;
  var params = new URLSearchParams(window.location.search);
  var host = window.location.hostname;

  var lang = core.resolveLang({
    urlLang: params.get('lang'),
    navigatorLang: navigator.language,
    supported: core.SUPPORTED_LANGS,
    defaultLang: 'de',
  });
  document.documentElement.lang = lang;
  var t = core.I18N[lang];

  // Apply translations: text content, alt text, aria-label, and document meta.
  document.querySelectorAll('[data-i18n]').forEach(function (el) {
    var v = t[el.getAttribute('data-i18n')];
    if (v) el.textContent = v;
  });
  document.querySelectorAll('[data-i18n-alt]').forEach(function (el) {
    var v = t[el.getAttribute('data-i18n-alt')];
    if (v) el.setAttribute('alt', v);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
    var v = t[el.getAttribute('data-i18n-aria')];
    if (v) el.setAttribute('aria-label', v);
  });
  if (t['doc.title']) document.title = t['doc.title'];
  var descEl = document.querySelector('meta[name="description"]');
  if (descEl && t['doc.desc']) descEl.setAttribute('content', t['doc.desc']);

  // The return-to-app hand-off uses a fixed custom URL scheme,
  // realunit-wallet://open, hard-coded on the button in the markup — no host
  // derivation needed. realunit.app claims no Universal/App Link, so the
  // confirmation email always reaches this web page; the app registers the scheme
  // to re-open itself after confirmation.

  var STATES = ['ready', 'loading', 'confirmed', 'invalid', 'no-registration', 'unavailable'];
  function show(state) {
    STATES.forEach(function (s) {
      document.getElementById('state-' + s).hidden = s !== state;
    });
  }

  // The confirmed state's copy is chosen purely in CSS from html[data-platform]
  // (set by platform.js before first paint): a phone gets the "back to the app"
  // button (the realunit-wallet:// scheme only resolves on the device), while a
  // desktop — where the scheme opens nothing — is told to return on its phone.
  function render(status) {
    if (status === 'confirmed') {
      show('confirmed');
    } else if (status === 'invalid') {
      show('invalid');
    } else if (status === 'no-registration') {
      show('no-registration');
    } else {
      show('unavailable');
    }
  }

  // One confirmation at a time: a second click (or Retry) while a request is
  // out sends nothing.
  var inFlight = false;

  function confirm() {
    if (inFlight) return;
    show('loading');

    // Mock hook for LOCAL preview only (?mock=confirmed|invalid|no-registration|unavailable).
    // Honoured on the local dev hosts alone, never on a production name, a
    // Pages alias or a preview deploy, so a shared link cannot render a
    // spoofed confirmation screen.
    var mock = params.get('mock');
    if (mock && core.isLocalPreviewHost(host)) {
      setTimeout(function () {
        render(mock);
      }, 400);
      return;
    }

    var email = params.get('email');
    var code = params.get('code');
    var user = params.get('user');
    if (!core.hasRequiredParams({ email: email, code: code, user: user })) {
      show('invalid');
      return;
    }

    // Forward the COMPLETE incoming query to the API confirm call — every param the
    // Aktionariat mail link carries, not just email/code/user — so an extra param
    // (e.g. a wallet address / connection id) reaches the API's audit log instead of
    // being dropped here. buildConfirmUrl lower-cases the email and strips the web's
    // own control params (api/mock).
    var allParams = {};
    params.forEach(function (value, key) {
      allParams[key] = value;
    });
    // hasRequiredParams gated above on the first-occurrence email/code/user
    // (URLSearchParams.get). forEach, by contrast, exposes the LAST value of a
    // duplicated key, so pin the three modelled params back to the validated
    // first-occurrence locals — otherwise a link with a duplicated key (e.g.
    // ?email=a&…&email=b) would validate one address but forward the other. Every
    // other, unmodelled param keeps its forEach value and is still forwarded.
    allParams.email = email;
    allParams.code = code;
    allParams.user = user;

    var url = core.buildConfirmUrl(
      core.apiBase({ host: host, paramApi: params.get('api') }),
      allParams,
    );

    // Abort a stalled request so the spinner can never hang forever.
    var controller = new AbortController();
    var timeoutId = setTimeout(function () {
      controller.abort();
    }, 15000);

    inFlight = true;
    fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(function (res) {
        return res
          .json()
          .then(function (body) {
            return { ok: res.ok, body: body };
          })
          .catch(function () {
            return { ok: res.ok, body: {} };
          });
      })
      .then(function (r) {
        clearTimeout(timeoutId);
        inFlight = false;
        render(core.mapResult(r));
      })
      .catch(function () {
        clearTimeout(timeoutId);
        inFlight = false;
        render('unavailable'); // network error / timeout (abort) → retryable
      });
  }

  // Loading the page confirms nothing. Mail scanners and link previews open the
  // link on their own; only the visitor's click on the button sends the
  // request. The page first shows what the link would confirm.
  function start() {
    if (params.get('mock') && core.isLocalPreviewHost(host)) {
      confirm();
      return;
    }
    var email = params.get('email');
    if (
      !core.hasRequiredParams({ email: email, code: params.get('code'), user: params.get('user') })
    ) {
      show('invalid');
      return;
    }
    document.getElementById('ready-email').textContent = email;
    show('ready');
  }

  document.getElementById('confirm').addEventListener('click', confirm);
  document.getElementById('retry').addEventListener('click', confirm);
  start();
})();
