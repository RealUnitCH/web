/**
 * Pure, side-effect-free helpers + copy shared by
 * account-merge/merge.js.
 *
 * Loaded as a classic script *before* merge.js so window.RealUnitMerge exists
 * when merge.js runs. Kept free of DOM/network access so it can be unit-tested
 * in isolation with 100% coverage (see test/merge-core.test.mjs); the DOM and
 * fetch glue stays in merge.js and is covered by the Playwright functional
 * suite.
 *
 * Flow: on load the page only reads the merge request (GET /v1/auth/merge).
 * Nothing changes until the visitor clicks "add" (POST /v1/auth/merge/confirm)
 * or "reject" (POST /v1/auth/merge/reject).
 */
(function (global) {
  'use strict';

  var SUPPORTED_LANGS = ['de', 'en'];

  // The host names realunit.app is served under. On these the local-preview mock
  // hook is refused and the API base is fixed, so a shared production link can
  // neither render a spoofed confirmation nor be pointed at an arbitrary API.
  var REALUNIT_HOSTS = ['realunit.app', 'www.realunit.app', 'dev.realunit.app'];

  // The reasons the API names for a merge request. Each has a sentence in the
  // copy below ('preview.reason.<Reason>'); an unknown reason shows no sentence.
  var REASONS = ['Mail', 'Iban', 'IdentDocument'];

  // 400 messages of the confirm / reject calls that end the request for good.
  // Any other 400 comes from the merge itself and leaves the link usable.
  var EXPIRED_MESSAGE = 'Merge request is expired';
  var CHANGED_MESSAGE = 'Accounts changed since the merge request, please request the merge again';

  // Copy for every state, German (authored) + English. Both languages carry the
  // exact same keys — test/merge-core.test.mjs enforces parity and that every
  // data-i18n key used in the page is present here. {mail} in a preview line is
  // replaced with the masked account mail.
  var I18N = {
    de: {
      'doc.title': 'RealUnit — Adresse hinzufügen',
      'doc.desc': 'Bestätigung, dass eine Wallet-Adresse Ihrem Konto hinzugefügt wird.',
      'loading.title': 'Anfrage wird geladen…',
      'loading.body': 'Einen Moment, wir laden die Anfrage.',
      'preview.title': 'Adresse hinzufügen?',
      'preview.title.many': 'Adressen hinzufügen?',
      'preview.intro.one.mail': 'Diese Wallet-Adresse wird dem Konto {mail} hinzugefügt:',
      'preview.intro.many.mail': 'Diese Wallet-Adressen werden dem Konto {mail} hinzugefügt:',
      'preview.intro.one': 'Diese Wallet-Adresse wird Ihrem bestehenden Konto hinzugefügt:',
      'preview.intro.many': 'Diese Wallet-Adressen werden Ihrem bestehenden Konto hinzugefügt:',
      'preview.outro.one':
        'Danach gehören die Adresse und das Konto zu einem gemeinsamen Konto. Wenn Sie diese Anfrage nicht kennen, lehnen Sie sie ab.',
      'preview.outro.many':
        'Danach gehören die Adressen und das Konto zu einem gemeinsamen Konto. Wenn Sie diese Anfrage nicht kennen, lehnen Sie sie ab.',
      'preview.reason.Mail': 'Grund: Die angegebene E-Mail-Adresse gehört bereits zu diesem Konto.',
      'preview.reason.Iban': 'Grund: Die angegebene IBAN gehört bereits zu diesem Konto.',
      'preview.reason.IdentDocument':
        'Grund: Das Ausweisdokument ist bereits bei diesem Konto hinterlegt.',
      'preview.add': 'Adresse hinzufügen',
      'preview.reject': 'Adresse ablehnen',
      'action.failed.add':
        'Die Adresse konnte nicht hinzugefügt werden. Bitte versuchen Sie es erneut oder wenden Sie sich an den Support.',
      'action.failed.add.many':
        'Die Adressen konnten nicht hinzugefügt werden. Bitte versuchen Sie es erneut oder wenden Sie sich an den Support.',
      'action.failed.reject':
        'Die Anfrage konnte nicht abgelehnt werden. Bitte versuchen Sie es erneut oder wenden Sie sich an den Support.',
      'action.unavailable':
        'Der Dienst ist gerade nicht erreichbar. Bitte versuchen Sie es in ein paar Minuten erneut.',
      'confirmed.title': 'Adresse hinzugefügt',
      'confirmed.desktop':
        'Die Wallet-Adresse ist Ihrem Konto hinzugefügt. Kehren Sie auf Ihrem Smartphone zur RealUnit-App zurück.',
      'confirmed.mobile': 'Die Wallet-Adresse ist Ihrem Konto hinzugefügt.',
      'confirmed.title.many': 'Adressen hinzugefügt',
      'confirmed.desktop.many':
        'Die Wallet-Adressen sind Ihrem Konto hinzugefügt. Kehren Sie auf Ihrem Smartphone zur RealUnit-App zurück.',
      'confirmed.mobile.many': 'Die Wallet-Adressen sind Ihrem Konto hinzugefügt.',
      'confirmed.cta': 'Zurück zur App',
      'already-completed.title': 'Anfrage bereits bestätigt',
      'already-completed.desktop':
        'Diese Anfrage ist bereits bestätigt, die Konten sind zusammengeführt. Kehren Sie auf Ihrem Smartphone zur RealUnit-App zurück.',
      'already-completed.mobile':
        'Diese Anfrage ist bereits bestätigt, die Konten sind zusammengeführt.',
      'already-completed.cta': 'Zurück zur App',
      'rejected.title': 'Anfrage abgelehnt',
      'rejected.body':
        'Die Anfrage ist abgelehnt. Es wurde nichts zusammengeführt, und Ihr Konto bleibt unverändert.',
      'used.title': 'Anfrage bereits bearbeitet',
      'used.body':
        'Diese Anfrage wurde bereits bestätigt oder abgelehnt. Den aktuellen Stand sehen Sie in der App.',
      'expired.title': 'Link abgelaufen',
      'expired.body':
        'Dieser Link ist abgelaufen. Es wurde nichts zusammengeführt. Bitte fordern Sie in der App eine neue Bestätigung an.',
      'changed.title': 'Anfrage nicht mehr gültig',
      'changed.body':
        'Die Konten haben sich seit der Anfrage geändert. Es wurde nichts zusammengeführt. Bitte fordern Sie in der App eine neue Bestätigung an.',
      'invalid.title': 'Link ungültig',
      'invalid.body':
        'Dieser Link ist ungültig. Bitte fordern Sie in der App eine neue Bestätigung an.',
      'unavailable.title': 'Dienst vorübergehend nicht erreichbar',
      'unavailable.body':
        'Wir konnten die Anfrage gerade nicht laden. Bitte versuchen Sie es in ein paar Minuten erneut.',
      'unavailable.cta': 'Erneut versuchen',
    },
    en: {
      'doc.title': 'RealUnit — Add address',
      'doc.desc': 'Confirm adding a wallet address to your account.',
      'loading.title': 'Loading the request…',
      'loading.body': 'One moment — we’re loading the request.',
      'preview.title': 'Add address?',
      'preview.title.many': 'Add addresses?',
      'preview.intro.one.mail': 'This wallet address will be added to the account {mail}:',
      'preview.intro.many.mail': 'These wallet addresses will be added to the account {mail}:',
      'preview.intro.one': 'This wallet address will be added to your existing account:',
      'preview.intro.many': 'These wallet addresses will be added to your existing account:',
      'preview.outro.one':
        'Afterwards the address and the account belong to one account. If you don’t recognise this request, reject it.',
      'preview.outro.many':
        'Afterwards the addresses and the account belong to one account. If you don’t recognise this request, reject it.',
      'preview.reason.Mail':
        'Reason: the email address you entered already belongs to this account.',
      'preview.reason.Iban': 'Reason: the IBAN you entered already belongs to this account.',
      'preview.reason.IdentDocument':
        'Reason: the identity document is already on file for this account.',
      'preview.add': 'Add address',
      'preview.reject': 'Reject address',
      'action.failed.add': 'The address could not be added. Please try again or contact support.',
      'action.failed.add.many':
        'The addresses could not be added. Please try again or contact support.',
      'action.failed.reject':
        'The request could not be rejected. Please try again or contact support.',
      'action.unavailable':
        'The service is unavailable right now. Please try again in a few minutes.',
      'confirmed.title': 'Address added',
      'confirmed.desktop':
        'The wallet address has been added to your account. Return to the RealUnit app on your phone.',
      'confirmed.mobile': 'The wallet address has been added to your account.',
      'confirmed.title.many': 'Addresses added',
      'confirmed.desktop.many':
        'The wallet addresses have been added to your account. Return to the RealUnit app on your phone.',
      'confirmed.mobile.many': 'The wallet addresses have been added to your account.',
      'confirmed.cta': 'Back to the app',
      'already-completed.title': 'Request already confirmed',
      'already-completed.desktop':
        'This request has already been confirmed and the accounts are merged. Return to the RealUnit app on your phone.',
      'already-completed.mobile':
        'This request has already been confirmed and the accounts are merged.',
      'already-completed.cta': 'Back to the app',
      'rejected.title': 'Request rejected',
      'rejected.body':
        'The request has been rejected. Nothing was merged, and your account is unchanged.',
      'used.title': 'Request already handled',
      'used.body':
        'This request has already been confirmed or rejected. You can see the current status in the app.',
      'expired.title': 'Link expired',
      'expired.body':
        'This link has expired. Nothing was merged. Please request a new confirmation in the app.',
      'changed.title': 'Request no longer valid',
      'changed.body':
        'The accounts have changed since the request. Nothing was merged. Please request a new confirmation in the app.',
      'invalid.title': 'Link invalid',
      'invalid.body': 'This link is invalid. Please request a new confirmation in the app.',
      'unavailable.title': 'Service temporarily unavailable',
      'unavailable.body':
        'We couldn’t load the request right now. Please try again in a few minutes.',
      'unavailable.cta': 'Try again',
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

  // True only when the mail-link OTP is present and non-empty.
  function hasOtp(otp) {
    return typeof otp === 'string' && otp.length > 0;
  }

  // Read-only preview of the merge request. The OTP is an opaque token and is
  // percent-encoded for the query string.
  function buildPreviewUrl(base, otp) {
    return base + '/v1/auth/merge?code=' + encodeURIComponent(otp);
  }

  // The two state-changing calls; the code travels in the JSON body.
  function buildConfirmUrl(base) {
    return base + '/v1/auth/merge/confirm';
  }

  function buildRejectUrl(base) {
    return base + '/v1/auth/merge/reject';
  }

  function isSuccess(statusCode) {
    return statusCode >= 200 && statusCode < 300;
  }

  // An open request is only shown when it names at least one address and every
  // address is a string; anything else is not a preview the page can explain.
  function isOpenPreview(body) {
    if (!body || body.status !== 'Open' || !Array.isArray(body.addresses)) {
      return false;
    }
    if (body.addresses.length === 0) {
      return false;
    }
    for (var i = 0; i < body.addresses.length; i += 1) {
      if (typeof body.addresses[i] !== 'string') {
        return false;
      }
    }
    return body.accountMail === undefined || typeof body.accountMail === 'string';
  }

  // Map the preview answer to a page state. An open request is the preview; a
  // final status ends the page without buttons.
  function mapPreviewToState(statusCode, body) {
    if (statusCode === 404) {
      return 'invalid';
    }
    if (!isSuccess(statusCode) || !body) {
      return 'unavailable';
    }
    if (isOpenPreview(body)) {
      return 'preview';
    }
    if (body.status === 'Completed') {
      return 'already-completed';
    }
    if (body.status === 'Rejected') {
      return 'rejected';
    }
    if (body.status === 'Expired') {
      return 'expired';
    }
    return 'unavailable';
  }

  // The message of an error answer; '' when there is none.
  function errorMessage(body) {
    return body && typeof body.message === 'string' ? body.message : '';
  }

  // Errors both calls share. 404 / 409 / an expired or changed request end the
  // page; any other 400 leaves the request usable ('failed'), and everything
  // else (5xx, 429, …) is a transient 'retry'.
  function mapActionError(statusCode, body) {
    if (statusCode === 404) {
      return 'invalid';
    }
    if (statusCode === 409) {
      return 'used';
    }
    if (statusCode === 400) {
      var message = errorMessage(body);
      if (message === EXPIRED_MESSAGE) {
        return 'expired';
      }
      if (message === CHANGED_MESSAGE) {
        return 'changed';
      }
      return 'failed';
    }
    return 'retry';
  }

  // Map the confirm answer. A 2xx means merged; the page needs neither the
  // kycHash nor an accessToken from it.
  function mapConfirmToState(statusCode, body) {
    if (isSuccess(statusCode)) {
      return 'confirmed';
    }
    return mapActionError(statusCode, body);
  }

  // Map the reject answer. A 2xx carries no body.
  function mapRejectToState(statusCode, body) {
    if (isSuccess(statusCode)) {
      return 'rejected';
    }
    return mapActionError(statusCode, body);
  }

  // The copy key for `count` addresses: the '.many' variant when there are
  // several and one exists, else the key itself. Copy that follows the
  // preview (title, add failure, confirmed state) uses it; a count of 0 or 1
  // (no preview seen, e.g. the local mock) keeps the singular text.
  function countKey(t, key, count) {
    return count > 1 && t[key + '.many'] ? key + '.many' : key;
  }

  // The preview text for an open request, as plain strings for textContent.
  // The mail goes in through a function so `$` sequences in it stay literal.
  function previewCopy(t, body) {
    var count = body.addresses.length === 1 ? 'one' : 'many';
    var hasMail = typeof body.accountMail === 'string' && body.accountMail.length > 0;
    var intro = hasMail
      ? t['preview.intro.' + count + '.mail'].replace('{mail}', function () {
          return body.accountMail;
        })
      : t['preview.intro.' + count];
    var reason = REASONS.indexOf(body.reason) !== -1 ? t['preview.reason.' + body.reason] : '';
    return {
      intro: intro,
      addresses: body.addresses.slice(),
      outro: t['preview.outro.' + count],
      reason: reason,
    };
  }

  global.RealUnitMerge = {
    SUPPORTED_LANGS: SUPPORTED_LANGS,
    REASONS: REASONS,
    I18N: I18N,
    resolveLang: resolveLang,
    isRealUnitHost: isRealUnitHost,
    isLocalPreviewHost: isLocalPreviewHost,
    apiBase: apiBase,
    hasOtp: hasOtp,
    buildPreviewUrl: buildPreviewUrl,
    buildConfirmUrl: buildConfirmUrl,
    buildRejectUrl: buildRejectUrl,
    isOpenPreview: isOpenPreview,
    mapPreviewToState: mapPreviewToState,
    mapConfirmToState: mapConfirmToState,
    mapRejectToState: mapRejectToState,
    previewCopy: previewCopy,
    countKey: countKey,
  };
})(window);
