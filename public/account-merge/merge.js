/* DOM + network glue for the account-merge confirmation page. The pure,
   testable logic (language resolution, host/API-base derivation, response → state
   mapping, the preview text and the i18n copy) lives in js/lib/merge-core.js,
   loaded before this file; everything here touches the DOM/network and is
   covered by the Playwright functional suite.

   On load the page only reads the merge request (read-only preview). The
   request is confirmed only on the "add" click and rejected only on the
   "reject" click; each click sends exactly one call. */
(function () {
  'use strict';

  var core = window.RealUnitMerge;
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
  // merge email always reaches this web page; the app registers the scheme
  // to re-open itself after confirmation. This page never redirects.

  var STATES = [
    'loading',
    'preview',
    'confirmed',
    'already-completed',
    'rejected',
    'used',
    'expired',
    'changed',
    'invalid',
    'unavailable',
  ];
  function show(state) {
    var target = STATES.indexOf(state) !== -1 ? state : 'unavailable';
    STATES.forEach(function (s) {
      document.getElementById('state-' + s).hidden = s !== target;
    });
  }

  var addBtn = document.getElementById('add');
  var rejectBtn = document.getElementById('reject');
  var errorEl = document.getElementById('preview-error');
  var busy = false;
  // Number of addresses in the shown preview; picks singular or plural copy
  // for the title, the add failure and the confirmed state.
  var addressCount = 0;

  function setBusy(value) {
    busy = value;
    addBtn.disabled = value;
    rejectBtn.disabled = value;
  }

  // Fill the preview from an open request. Every value goes in as text, never
  // as markup.
  function renderPreview(body) {
    var copy = core.previewCopy(t, body);
    addressCount = copy.addresses.length;
    document
      .querySelectorAll('#state-preview [data-i18n], #state-confirmed [data-i18n]')
      .forEach(function (el) {
        el.textContent = t[core.countKey(t, el.getAttribute('data-i18n'), addressCount)];
      });
    document.getElementById('preview-intro').textContent = copy.intro;
    var list = document.getElementById('preview-addresses');
    list.textContent = '';
    copy.addresses.forEach(function (address) {
      var item = document.createElement('li');
      item.textContent = address;
      list.appendChild(item);
    });
    document.getElementById('preview-outro').textContent = copy.outro;
    var reasonEl = document.getElementById('preview-reason');
    reasonEl.textContent = copy.reason;
    reasonEl.hidden = !copy.reason;
    errorEl.hidden = true;
    errorEl.textContent = '';
    setBusy(false);
    show('preview');
  }

  // An action error that leaves the request usable keeps the preview and its
  // buttons and says what went wrong; every other answer replaces the page.
  // `action` ('add' | 'reject') picks the failure sentence for the clicked button.
  function renderActionResult(state, action) {
    if (state === 'failed' || state === 'retry') {
      errorEl.textContent =
        t[
          state === 'failed'
            ? core.countKey(t, 'action.failed.' + action, addressCount)
            : 'action.unavailable'
        ];
      errorEl.hidden = false;
      setBusy(false);
      return;
    }
    show(state);
  }

  // Parse JSON; on failure (an empty 201 of reject, a proxy page) still return
  // the HTTP status with an empty body so the mapping can decide from it.
  function parseJsonBody(res) {
    return res
      .json()
      .then(function (body) {
        return { status: res.status, body: body };
      })
      .catch(function () {
        return { status: res.status, body: {} };
      });
  }

  // fetch with a 15 s abort so the page can never hang on a stalled request.
  function request(url, init) {
    var controller = new AbortController();
    var timeoutId = setTimeout(function () {
      controller.abort();
    }, 15000);
    init.signal = controller.signal;
    init.credentials = 'omit';
    return fetch(url, init)
      .then(parseJsonBody)
      .then(
        function (r) {
          clearTimeout(timeoutId);
          return r;
        },
        function (err) {
          clearTimeout(timeoutId);
          throw err;
        },
      );
  }

  var otp = params.get('otp');
  var base = core.apiBase({ host: host, paramApi: params.get('api') });

  function loadPreview() {
    show('loading');
    request(core.buildPreviewUrl(base, otp), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
      .then(function (r) {
        var state = core.mapPreviewToState(r.status, r.body);
        if (state === 'preview') {
          renderPreview(r.body);
        } else {
          show(state);
        }
      })
      .catch(function () {
        // Network error / timeout → retryable.
        show('unavailable');
      });
  }

  // One POST per click; both buttons stay disabled until the answer is in.
  // realunit.app has no sign-in of its own, so the call carries no bearer
  // token and the page keeps nothing from the answer.
  function act(url, mapToState, action) {
    if (busy) return;
    setBusy(true);
    errorEl.hidden = true;
    request(url, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: otp }),
    })
      .then(function (r) {
        renderActionResult(mapToState(r.status, r.body), action);
      })
      .catch(function () {
        renderActionResult('retry', action);
      });
  }

  addBtn.addEventListener('click', function () {
    act(core.buildConfirmUrl(base), core.mapConfirmToState, 'add');
  });
  rejectBtn.addEventListener('click', function () {
    act(core.buildRejectUrl(base), core.mapRejectToState, 'reject');
  });

  // Sample open request for the local ?mock=preview view.
  var MOCK_PREVIEW = {
    status: 'Open',
    reason: 'Mail',
    addresses: ['0x12***1234'],
    accountMail: 'mast***@example.com',
  };

  function start() {
    // Mock hook for LOCAL preview only (?mock=<state>, e.g. preview|confirmed|
    // rejected|expired|invalid|unavailable|loading). Honoured on the local dev
    // hosts alone, never on a production name, a Pages alias or a preview
    // deploy, so a shared link cannot render a spoofed screen. The mock makes
    // no network call.
    var mock = params.get('mock');
    if (mock && core.isLocalPreviewHost(host)) {
      show('loading');
      setTimeout(function () {
        if (mock === 'loading') return;
        if (mock === 'preview') {
          renderPreview(MOCK_PREVIEW);
          return;
        }
        show(mock);
      }, 400);
      return;
    }

    if (!core.hasOtp(otp)) {
      show('invalid');
      return;
    }
    loadPreview();
  }

  document.getElementById('retry').addEventListener('click', start);
  start();
})();
