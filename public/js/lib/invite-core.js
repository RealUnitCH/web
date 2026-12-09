/**
 * Pure helpers for /invite/:code and /promo/:code landing pages.
 * No DOM or network. 100% unit-tested. Reads links only through
 * js/lib/referral-link.js, which the page loads before this file.
 */
(function (global) {
  'use strict';

  var SUPPORTED_LANGS = ['de', 'en'];
  var REALUNIT_HOSTS = ['realunit.app', 'www.realunit.app', 'dev.realunit.app'];
  var APP_STORE_ID = '6759720010';
  var APP_STORE_URL = 'https://apps.apple.com/ch/app/realunit/id' + APP_STORE_ID;
  var PLAY_STORE_BASE = 'https://play.google.com/store/apps/details?id=swiss.realunit.app';

  var I18N = {
    de: {
      'doc.title.invite': 'RealUnit — Einladung',
      'doc.title.promo': 'RealUnit — Promo-Code',
      'doc.desc': 'Öffne die RealUnit-App mit diesem Code.',
      'loading.title': 'Einladung wird geladen…',
      'loading.body': 'Einen Moment bitte.',
      'loading.title.promo': 'Promo-Code wird geladen…',
      'invite.title': 'Hey {invitee}',
      'invite.title.fallback': 'Du bist eingeladen',
      'invite.body': '{inviter} lädt dich ein zu RealUnit.',
      'invite.body.fallback': 'Du bist zu RealUnit eingeladen.',
      'invite.pitch': 'Werde Aktionärin der RealUnit Schweiz AG, direkt in deinem eigenen Wallet.',
      'promo.title': 'Promo-Code',
      'promo.body.fallback': 'Öffne die App, um den Promo-Code zu übernehmen.',
      retap:
        'App schon installiert? Dann öffnet dieser Link sie direkt. Nach einer Neu-Installation: Link nochmals antippen oder den Code unten kopieren und bei der Registrierung einfügen.',
      'code.label': 'Dein Code',
      'code.checking': 'Code wird geprüft…',
      'code.hint': 'Falls die App den Code nicht übernimmt, gib ihn bei der Registrierung ein.',
      'code.copy': 'Code kopieren',
      'code.copied': 'Kopiert',
      'link.copy': 'Link kopieren',
      cta: 'In der App öffnen',
      'cta.desktop': 'Öffne diesen Link auf deinem Smartphone, um die App zu starten.',
      'stores.nav': 'App herunterladen',
      'stores.apple.aria': 'RealUnit im App Store laden',
      'stores.apple.alt': 'Laden im App Store',
      'stores.play.aria': 'RealUnit jetzt bei Google Play',
      'stores.play.alt': 'Jetzt bei Google Play',
      'invalid.title': 'Link ungültig oder abgelaufen',
      'invalid.body': 'Dieser Einladungs- oder Promo-Link ist ungültig oder bereits abgelaufen.',
      'invalid.home': 'Zur Startseite',
      'spent.title': 'Code bereits eingelöst',
      'spent.body': 'Dieser Einladungs- oder Promo-Code wurde bereits verwendet.',
      'unavailable.title': 'Dienst vorübergehend nicht erreichbar',
      'unavailable.body':
        'Wir konnten den Code gerade nicht prüfen. Bitte versuche es später erneut.',
      'unavailable.cta': 'Erneut versuchen',
      'unavailable.home': 'Zur Startseite',
      'legal.note':
        'Dieser Inhalt ist Werbung. Die genehmigten Prospekte zur RealUnit Schweiz AG sind abrufbar unter: https://realunit.ch/ueber-uns/downloads/ (Schweiz) | https://realunit.de/ueber-uns/downloads/ (Deutschland/EU). Ihre Genehmigung ist keine Befürwortung der Wertpapiere. Anlegern wird empfohlen, vor einer Anlageentscheidung den Prospekt zu lesen, um Risiken und Chancen zu verstehen. Frühere Wertentwicklung ist kein zuverlässiger Indikator für die künftige Wertentwicklung.',
    },
    en: {
      'doc.title.invite': 'RealUnit — Invitation',
      'doc.title.promo': 'RealUnit — Promo code',
      'doc.desc': 'Open the RealUnit app with this code.',
      'loading.title': 'Loading invitation…',
      'loading.body': 'One moment.',
      'loading.title.promo': 'Loading promo code…',
      'invite.title': 'Hey {invitee}',
      'invite.title.fallback': 'You are invited',
      'invite.body': '{inviter} is inviting you to RealUnit.',
      'invite.body.fallback': 'You are invited to RealUnit.',
      'invite.pitch': 'Become a shareholder of RealUnit Schweiz AG, in your own wallet.',
      'promo.title': 'Promo code',
      'promo.body.fallback': 'Open the app to apply this promo code.',
      retap:
        'App already installed? This link opens it directly. After a fresh install, tap the link again or copy the code below and enter it during registration.',
      'code.label': 'Your code',
      'code.checking': 'Checking code…',
      'code.hint': 'If the app does not take over the code, enter it during registration.',
      'code.copy': 'Copy code',
      'code.copied': 'Copied',
      'link.copy': 'Copy link',
      cta: 'Open in the app',
      'cta.desktop': 'Open this link on your phone to launch the app.',
      'stores.nav': 'Download the app',
      'stores.apple.aria': 'Get RealUnit on the App Store',
      'stores.apple.alt': 'Download on the App Store',
      'stores.play.aria': 'Get RealUnit on Google Play',
      'stores.play.alt': 'Get it on Google Play',
      'invalid.title': 'Link invalid or expired',
      'invalid.body': 'This invitation or promo link is invalid or has expired.',
      'invalid.home': 'Back to homepage',
      'spent.title': 'Code already used',
      'spent.body': 'This invite or promo code has already been used.',
      'unavailable.title': 'Service temporarily unavailable',
      'unavailable.body': 'We could not look up this code right now. Please try again later.',
      'unavailable.cta': 'Try again',
      'unavailable.home': 'Back to homepage',
      'legal.note':
        'This is an advertisement. The approved prospectuses of RealUnit Schweiz AG are available at: https://realunit.ch/downloads/ (Switzerland) | https://realunit.de/downloads/ (Germany/EU). Their approval is not an endorsement of the securities. Investors are recommended to read the prospectus before making an investment decision in order to understand the risks and rewards. Past performance is not a reliable indicator of future performance.',
    },
  };

  // The promo landing (realunit.app/promo) is the page behind a campaign QR
  // code or flyer. RealUnit asked (30.09.2026) for a three-step layout in the
  // formal «Sie» form; these keys override the shared copy on that page only.
  var PROMO_I18N = {
    de: {
      'doc.desc': 'Öffnen Sie die RealUnit-App mit diesem Code.',
      'code.label': 'Ihr Code',
      'code.hint': '',
      'cta.desktop':
        'Öffnen Sie diesen Link auf Ihrem Smartphone; die App startet und übernimmt den Code.',
      'promo.body.fallback': 'Öffnen Sie die App, um den Promo-Code zu übernehmen.',
      'unavailable.body':
        'Wir konnten den Code gerade nicht prüfen. Bitte versuchen Sie es später erneut.',
      'promo.logo.alt': 'RealUnit Schweiz AG',
      'promo.hero.title': 'Schweizer Vermögensschutz',
      'promo.hero.tagline': 'Einfach. Sicher. Bankenunabhängig.',
      'promo.step1': 'Schritt 1: App herunterladen',
      'promo.step2':
        'Schritt 2: App öffnen, neues Wallet erstellen und bei der Registrierung den Code eingeben',
      'promo.step3': 'Schritt 3: Mindestens {min} RealUnit-Aktientoken kaufen',
      'promo.step3.fallback': 'Schritt 3: RealUnit-Aktientoken kaufen',
    },
    en: {
      'doc.desc': 'Open the RealUnit app with this code.',
      'code.label': 'Your code',
      'code.hint': '',
      'cta.desktop': 'Open this link on your smartphone; the app starts and applies the code.',
      'promo.body.fallback': 'Open the app to apply this promo code.',
      'unavailable.body': 'We could not look up this code right now. Please try again later.',
      'promo.logo.alt': 'RealUnit Schweiz AG',
      'promo.hero.title': 'Swiss wealth protection',
      'promo.hero.tagline': 'Simple. Secure. Independent of banks.',
      'promo.step1': 'Step 1: Download the app',
      'promo.step2':
        'Step 2: Open the app, create a new wallet and enter the code when you register',
      'promo.step3': 'Step 3: Buy at least {min} RealUnit share tokens',
      'promo.step3.fallback': 'Step 3: Buy RealUnit share tokens',
    },
  };

  // Copy for one landing shell: the shared strings, with the promo overrides
  // on /promo. `shell` is the page the visitor opened, not the kind the API
  // later confirms, because the layout is fixed by the HTML file.
  function landingCopy(lang, shell) {
    var base = I18N[lang] || I18N.de;
    var copy = {};
    var key;
    for (key in base) copy[key] = base[key];
    if (shell !== 'promo') return copy;
    var promo = PROMO_I18N[lang] || PROMO_I18N.de;
    for (key in promo) copy[key] = promo[key];
    return copy;
  }

  // Step 3 of the promo landing names the code's own minimum purchase from the
  // lookup payload; without a usable positive whole number it omits the number.
  function promoStep3(payload, copy) {
    var min = payload ? Number(payload.minBuyRealu) : NaN;
    if (isFinite(min) && min > 0 && Math.floor(min) === min) {
      return interpolate(copy['promo.step3'], { min: String(min) });
    }
    return copy['promo.step3.fallback'];
  }

  function normalizeLang(value) {
    if (typeof value !== 'string') return '';
    return value.slice(0, 2).toLowerCase();
  }

  function resolveLang(options) {
    var supported = options.supported;
    var fromUrl = normalizeLang(options.urlLang);
    if (fromUrl) {
      return supported.indexOf(fromUrl) !== -1 ? fromUrl : options.defaultLang;
    }
    var fromNavigator = normalizeLang(options.navigatorLang);
    if (supported.indexOf(fromNavigator) !== -1) return fromNavigator;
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

  // Share / og:url / copy-link host. www is folded onto the apex so a copied
  // desktop link matches the Universal Link host in AASA.
  function canonicalOrigin(host) {
    if (foldHost(host) === 'dev.realunit.app') return 'https://dev.realunit.app';
    if (isRealUnitHost(host)) return 'https://realunit.app';
    return null;
  }

  // Invalid/unavailable «Zur Startseite». www is folded onto the apex;
  // local preview keeps a same-origin `/`.
  function homeUrl(host) {
    var origin = canonicalOrigin(host);
    return origin ? origin + '/' : '/';
  }

  // Production hosts are fixed; a local preview host may name another base with
  // ?api=; every other host gets DEV.
  function apiBase(options) {
    var host = foldHost(options.host);
    if (host === 'realunit.app' || host === 'www.realunit.app') return 'https://api.dfx.swiss';
    if (host === 'dev.realunit.app') return 'https://dev.api.dfx.swiss';
    if (options.paramApi && isLocalPreviewHost(host)) return options.paramApi;
    return 'https://dev.api.dfx.swiss';
  }

  // The landing's own address read with the shared referral link rule
  // (docs/referral-link-rule.md, public/js/lib/referral-link.js, loaded first):
  // { kind, status: 'code' | 'none' | 'rejected', code }. Path and query only;
  // the fragment is never read, because the edge never sees it. A path the
  // website serves no landing for (an escaped kind such as /%69nvite/…) shows
  // no code, even if a server hands the shell out for it.
  function parseCodeFromLocation(pathname, search) {
    var link = global.RealUnitReferralLink;
    if (!link.servedLandingKind(pathname)) return { kind: null, status: 'none', code: null };
    return link.parseLanding(pathname, search);
  }

  var LOOKUP_TIMEOUT_MS = 15000;
  var COPY_TIMEOUT_MS = 2000;

  function lookupFetchInit(signal) {
    var init = {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'omit',
    };
    if (signal) init.signal = signal;
    return init;
  }

  // Drop a payload that arrived after the 15s budget, including a slow
  // res.json() that outlived the fetch abort.
  function finalizeLookup(timedOut, status, body, fallbackKind) {
    if (timedOut) return { state: 'unavailable' };
    return mapResult(status, body, fallbackKind);
  }

  // Copy, CTA, code, store badges, Retry, and Zur Startseite keep focus when
  // the landing re-shows a state (lookup finishing, invalid/unavailable).
  function keepLandingFocus(active) {
    if (!active) return false;
    var id = active.id;
    if (
      id === 'ok-copy' ||
      id === 'ok-copy-link' ||
      id === 'ok-cta' ||
      id === 'ok-code' ||
      id === 'invalid-home' ||
      id === 'unavailable-cta' ||
      id === 'unavailable-home'
    ) {
      return true;
    }
    return !!(active.closest && active.closest('.stores'));
  }

  function buildLookupUrl(base, code) {
    return (
      String(base).replace(/\/$/, '') + '/v1/realunit/referral/code/' + encodeURIComponent(code)
    );
  }

  function appLink(kind, code) {
    return 'realunit-wallet://' + kind + '/' + encodeURIComponent(code);
  }

  function appStoreUrl() {
    return APP_STORE_URL;
  }

  // iOS Smart App Banner. app-argument carries the custom-scheme invite/promo
  // link so a banner install can still take over the code (Play referrer
  // covers Android).
  function itunesBanner(kind, code) {
    var banner = 'app-id=' + APP_STORE_ID;
    if (kind && code) banner += ', app-argument=' + appLink(kind, code);
    return banner;
  }

  // Safari snapshots apple-itunes-app from the HTML bytes. Cloudflare
  // Pages `functions/_middleware.js` and the local dev-server rewrite
  // that meta from the request URL. This DOM helper is the CSP-safe JS
  // fallback (/js/invite-banner.js in <head>; invite.js is at </body>).
  function applyItunesBannerFromLocation(doc, loc) {
    if (!doc || typeof doc.querySelector !== 'function') return false;
    var el = doc.querySelector('meta[name="apple-itunes-app"]');
    if (!el || typeof el.setAttribute !== 'function') return false;
    var parsed = loc && parseCodeFromLocation(loc.pathname, loc.search);
    el.setAttribute('content', itunesBanner(parsed && parsed.kind, parsed && parsed.code));
    return true;
  }

  // Same rewrite as functions/lib/itunes-banner.js, for the committed
  // public/ HTML (generic app-id / generic og:url, no code) plus path.
  function injectItunesBannerHtml(html, pathname, search) {
    if (typeof html !== 'string' || html.indexOf('apple-itunes-app') === -1) {
      return html;
    }
    var parsed = parseCodeFromLocation(pathname, search);
    var content = itunesBanner(parsed && parsed.kind, parsed && parsed.code);
    var named = html.replace(
      /(<meta\b[^>]*\bname=["']apple-itunes-app["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      '$1' + content + '$3',
    );
    if (named !== html) return named;
    return html.replace(
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']apple-itunes-app["'][^>]*>)/i,
      '$1' + content + '$3',
    );
  }

  function landingCanonicalHref(host, kind, code) {
    var origin = canonicalOrigin(host) || 'https://realunit.app';
    var path = '/' + (kind || 'invite');
    if (code) path += '/' + encodeURIComponent(code);
    return origin + path;
  }

  function htmlAttrEscape(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Splices `value` into a tagged attribute AND escapes it here
  // (htmlAttrEscape): text sinks are made safe, and URL sinks are
  // HTML-attribute-encoded (a store URL's `&referrer=` becomes
  // `&amp;referrer=`, which the browser decodes back). The server mirror in
  // functions/lib/itunes-banner.js escapes at the call site and keeps URLs
  // raw instead; both are valid — keep the divergence deliberate.
  function replaceTaggedAttr(html, namedRe, flippedRe, value) {
    var safe = htmlAttrEscape(value);
    var rep = function (m, p1, p2, p3) {
      return p1 + safe + p3;
    };
    var named = html.replace(namedRe, rep);
    if (named !== html) return named;
    return html.replace(flippedRe, rep);
  }

  // Crawlers snapshot og:url / canonical from the HTML bytes. Same
  // path as functions/lib/itunes-banner.js (www folded onto the apex).
  function injectLandingCanonicalHtml(html, pathname, search, host) {
    if (typeof html !== 'string') return html;
    var parsed = parseCodeFromLocation(pathname, search);
    if (!parsed.code) return html;
    var href = landingCanonicalHref(host, parsed.kind, parsed.code);
    var withOg = replaceTaggedAttr(
      html,
      /(<meta\b[^>]*\bproperty=["']og:url["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bproperty=["']og:url["'][^>]*>)/i,
      href,
    );
    var withCanon = replaceTaggedAttr(
      withOg,
      /(<link\b[^>]*\brel=["']canonical["'][^>]*\bhref=["'])([^"']*)(["'][^>]*>)/i,
      /(<link\b[^>]*\bhref=["'])([^"']*)(["'][^>]*\brel=["']canonical["'][^>]*>)/i,
      href,
    );
    return replaceTaggedAttr(
      withCanon,
      /(<meta\b[^>]*\bname=["']twitter:url["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']twitter:url["'][^>]*>)/i,
      href,
    );
  }

  function langFromSearch(search) {
    var match = String(search || '').match(/(?:^|[?&])lang=([^&]*)/i);
    if (!match) return null;
    var encoded = String(match[1]);
    var raw = encoded;
    try {
      raw = decodeURIComponent(encoded);
    } catch (err) {
      raw = encoded;
    }
    raw = raw.slice(0, 2).toLowerCase();
    if (raw === 'en' || raw === 'de') return raw;
    return null;
  }

  // Crawlers snapshot og:title / twitter:title from the HTML bytes.
  // Names wait for lookup JS; the request URL can already name the code.
  function shareTitle(kind, code, lang) {
    // Kept byte-identical to shareTitle in functions/lib/itunes-banner.js;
    // test/itunes-banner-function.test.mjs pins the two against each other.
    // The codeless branch is unreachable through this file's own injectors —
    // they stop when the link carries no code — but the function is exported,
    // so it must not answer differently from the server module.
    if (!kind) return null;
    if (!code) {
      if (lang !== 'en') return null;
      return kind === 'promo' ? 'RealUnit — Promo code' : 'RealUnit — Invitation';
    }
    if (lang === 'en') {
      return kind === 'promo' ? 'RealUnit — Promo code ' + code : 'RealUnit — Invitation ' + code;
    }
    return kind === 'promo' ? 'RealUnit — Promo-Code ' + code : 'RealUnit — Einladung ' + code;
  }

  function injectShareTitleHtml(html, pathname, search) {
    if (typeof html !== 'string') return html;
    var parsed = parseCodeFromLocation(pathname, search);
    if (!parsed.code) return html;
    var title = shareTitle(parsed.kind, parsed.code, langFromSearch(search));
    var withOg = replaceTaggedAttr(
      html,
      /(<meta\b[^>]*\bproperty=["']og:title["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bproperty=["']og:title["'][^>]*>)/i,
      title,
    );
    var withTw = replaceTaggedAttr(
      withOg,
      /(<meta\b[^>]*\bname=["']twitter:title["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']twitter:title["'][^>]*>)/i,
      title,
    );
    return withTw.replace(/<title>[^<]*<\/title>/i, function () {
      return '<title>' + htmlAttrEscape(title) + '</title>';
    });
  }

  function injectShareImageAltHtml(html, pathname, search) {
    if (typeof html !== 'string') return html;
    var parsed = parseCodeFromLocation(pathname, search);
    if (!parsed.code) return html;
    var alt = shareTitle(parsed.kind, parsed.code, langFromSearch(search));
    var withOg = replaceTaggedAttr(
      html,
      /(<meta\b[^>]*\bproperty=["']og:image:alt["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bproperty=["']og:image:alt["'][^>]*>)/i,
      alt,
    );
    return replaceTaggedAttr(
      withOg,
      /(<meta\b[^>]*\bname=["']twitter:image:alt["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']twitter:image:alt["'][^>]*>)/i,
      alt,
    );
  }

  function shareDescription(code, lang, kind) {
    // Kept byte-identical to shareDescription in functions/lib/itunes-banner.js.
    if (!code) return lang === 'en' ? 'Open the RealUnit app with this code.' : null;
    if (lang === 'en') return 'Open the RealUnit app with code ' + code + '.';
    if (kind === 'promo') return 'Öffnen Sie die RealUnit-App mit dem Code ' + code + '.';
    return 'Öffne die RealUnit-App mit dem Code ' + code + '.';
  }

  function injectShareDescriptionHtml(html, pathname, search) {
    if (typeof html !== 'string') return html;
    var parsed = parseCodeFromLocation(pathname, search);
    if (!parsed.code) return html;
    var description = shareDescription(parsed.code, langFromSearch(search), parsed.kind);
    var withOg = replaceTaggedAttr(
      html,
      /(<meta\b[^>]*\bproperty=["']og:description["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bproperty=["']og:description["'][^>]*>)/i,
      description,
    );
    var withTw = replaceTaggedAttr(
      withOg,
      /(<meta\b[^>]*\bname=["']twitter:description["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']twitter:description["'][^>]*>)/i,
      description,
    );
    return replaceTaggedAttr(
      withTw,
      /(<meta\b[^>]*\bname=["']description["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']description["'][^>]*>)/i,
      description,
    );
  }

  // Crawlers snapshot html lang / og:locale from the HTML bytes.
  function injectShareLocaleHtml(html, pathname, search) {
    if (typeof html !== 'string' || langFromSearch(search) !== 'en') return html;
    var out = html.replace(/<html\b([^>]*)\blang=["'][^"']*["']/i, '<html$1lang="en"');
    out = replaceTaggedAttr(
      out,
      /(<meta\b[^>]*\bproperty=["']og:locale["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bproperty=["']og:locale["'][^>]*>)/i,
      'en_GB',
    );
    return replaceTaggedAttr(
      out,
      /(<meta\b[^>]*\bproperty=["']og:locale:alternate["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
      /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bproperty=["']og:locale:alternate["'][^>]*>)/i,
      'de_CH',
    );
  }

  function upsertAlternate(html, dataAttr, href) {
    var named = new RegExp(
      '(<link\\b[^>]*\\b' + dataAttr + '\\b[^>]*\\bhref=["\'])([^"\']*)(["\'][^>]*>)',
      'i',
    );
    if (named.test(html)) return html.replace(named, '$1' + href + '$3');
    var flipped = new RegExp(
      '(<link\\b[^>]*\\bhref=["\'])([^"\']*)(["\'][^>]*\\b' + dataAttr + '\\b[^>]*>)',
      'i',
    );
    if (flipped.test(html)) return html.replace(flipped, '$1' + href + '$3');
    var tag = '<link rel="alternate" ' + dataAttr + ' href="' + href + '" />';
    if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, tag + '\n</head>');
    return html + tag;
  }

  function upsertMeta(html, keyAttr, key, content) {
    var named = new RegExp(
      '(<meta\\b[^>]*\\b' +
        keyAttr +
        '=["\']' +
        key +
        '["\'][^>]*\\bcontent=["\'])([^"\']*)(["\'][^>]*>)',
      'i',
    );
    if (named.test(html)) return html.replace(named, '$1' + content + '$3');
    var flipped = new RegExp(
      '(<meta\\b[^>]*\\bcontent=["\'])([^"\']*)(["\'][^>]*\\b' +
        keyAttr +
        '=["\']' +
        key +
        '["\'][^>]*>)',
      'i',
    );
    if (flipped.test(html)) return html.replace(flipped, '$1' + content + '$3');
    var tag = '<meta ' + keyAttr + '="' + key + '" content="' + content + '" />';
    if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, tag + '\n</head>');
    return html + tag;
  }

  // Crawlers snapshot og:site_name from the HTML bytes. Brand stays RealUnit.
  function injectSiteNameHtml(html) {
    if (typeof html !== 'string') return html;
    return upsertMeta(html, 'property', 'og:site_name', 'RealUnit');
  }

  // X / Twitter snapshots twitter:app:* from the HTML bytes.
  // twitter:app:url:* is the custom scheme so a tweet opens the app.
  function injectTwitterAppHtml(html, kind, code) {
    if (typeof html !== 'string' || !kind || !code) return html;
    var scheme = appLink(kind, code);
    var out = upsertMeta(html, 'name', 'twitter:app:name:iphone', 'RealUnit');
    out = upsertMeta(out, 'name', 'twitter:app:id:iphone', APP_STORE_ID);
    out = upsertMeta(out, 'name', 'twitter:app:url:iphone', scheme);
    out = upsertMeta(out, 'name', 'twitter:app:name:ipad', 'RealUnit');
    out = upsertMeta(out, 'name', 'twitter:app:id:ipad', APP_STORE_ID);
    out = upsertMeta(out, 'name', 'twitter:app:url:ipad', scheme);
    out = upsertMeta(out, 'name', 'twitter:app:name:googleplay', 'RealUnit');
    out = upsertMeta(out, 'name', 'twitter:app:id:googleplay', 'swiss.realunit.app');
    out = upsertMeta(out, 'name', 'twitter:app:url:googleplay', scheme);
    return upsertMeta(out, 'name', 'twitter:app:country', 'CH');
  }

  // WhatsApp / Facebook snapshot al:* App Links from the HTML bytes.
  // al:ios:url and al:android:url are the custom scheme; al:web:url is HTTPS.
  function injectShareAppLinksHtml(html, pathname, search, host) {
    if (typeof html !== 'string') return html;
    var parsed = parseCodeFromLocation(pathname, search);
    if (!parsed.code) return html;
    var href = landingCanonicalHref(host, parsed.kind, parsed.code);
    var scheme = appLink(parsed.kind, parsed.code);
    var out = upsertMeta(html, 'property', 'al:ios:url', scheme);
    out = upsertMeta(out, 'property', 'al:ios:app_store_id', APP_STORE_ID);
    out = upsertMeta(out, 'property', 'al:ios:app_name', 'RealUnit');
    out = upsertMeta(out, 'property', 'al:android:url', scheme);
    out = upsertMeta(out, 'property', 'al:android:package', 'swiss.realunit.app');
    out = upsertMeta(out, 'property', 'al:android:class', 'swiss.realunit.app.MainActivity');
    out = upsertMeta(out, 'property', 'al:android:app_name', 'RealUnit');
    out = upsertMeta(out, 'property', 'al:web:url', href);
    return injectTwitterAppHtml(out, parsed.kind, parsed.code);
  }

  // Play referrer + android-app / ios-app alternate links in the HTML
  // bytes so a badge tap or crawler does not wait for invite.js.
  function injectInstallHandoffHtml(html, pathname, search) {
    if (typeof html !== 'string') return html;
    var parsed = parseCodeFromLocation(pathname, search);
    if (!parsed.code) return html;
    var out = replaceTaggedAttr(
      html,
      /(<a\b[^>]*\bdata-store=["']play["'][^>]*\bhref=["'])([^"']*)(["'][^>]*>)/i,
      /(<a\b[^>]*\bhref=["'])([^"']*)(["'][^>]*\bdata-store=["']play["'][^>]*>)/i,
      playStoreUrl(parsed.code, parsed.kind),
    );
    out = upsertAlternate(out, 'data-android-app', androidAppUrl(parsed.kind, parsed.code));
    return upsertAlternate(out, 'data-ios-app', iosAppUrl(parsed.kind, parsed.code));
  }

  // Play Store URL. A code is attached as install referrer so Android can
  // keep it across a fresh install (`invite=<code>` or `promo=<code>`).
  function playStoreUrl(code, kind) {
    if (code) {
      var key = kind === 'promo' ? 'promo' : 'invite';
      return PLAY_STORE_BASE + '&referrer=' + encodeURIComponent(key + '=' + code);
    }
    return PLAY_STORE_BASE;
  }

  // Chrome intent: open the https App Link if the app is installed, otherwise
  // the Play Store URL with the install referrer.
  function androidIntentUrl(kind, code) {
    var path = String(kind) + '/' + encodeURIComponent(code);
    return (
      'intent://realunit.app/' +
      path +
      '#Intent;scheme=https;package=swiss.realunit.app;S.browser_fallback_url=' +
      encodeURIComponent(playStoreUrl(code, kind)) +
      ';end'
    );
  }

  function openInAppUrl(kind, code, platform) {
    if (platform === 'android') return androidIntentUrl(kind, code);
    return appLink(kind, code);
  }

  // Indexed / share-sheet App Link. The app parses this as
  // android-app://swiss.realunit.app/https/realunit.app/invite|promo/{code}.
  function androidAppUrl(kind, code) {
    return (
      'android-app://swiss.realunit.app/https/realunit.app/' + kind + '/' + encodeURIComponent(code)
    );
  }

  function iosAppUrl(kind, code) {
    return (
      'ios-app://' + APP_STORE_ID + '/realunit-wallet/' + kind + '/' + encodeURIComponent(code)
    );
  }

  function interpolate(template, values) {
    return String(template).replace(/\{(\w+)\}/g, function (_, key) {
      return values[key] == null ? '' : String(values[key]);
    });
  }

  function routeMissingMessage(body) {
    if (!body || typeof body !== 'object') return '';
    var msg = body.message;
    if (Array.isArray(msg)) msg = msg.join(' ');
    if (typeof msg !== 'string') return '';
    return msg.trim();
  }

  // NestJS 404 `Cannot GET /v1/realunit/referral/code/…` (Express) or
  // `Route GET:/v1/realunit/referral/code/… not found` (Fastify) means the
  // route is not mounted yet — not that this invite/promo code is spent.
  function isUnrouted(body) {
    var msg = routeMissingMessage(body);
    return (
      /^Cannot (GET|HEAD|POST|PUT|PATCH|DELETE) /i.test(msg) ||
      /^Route (GET|HEAD|POST|PUT|PATCH|DELETE):/i.test(msg)
    );
  }

  function hasLookupMarker(body) {
    var markers = [
      'kind',
      'inviterName',
      'inviteeName',
      'campaignText',
      'actionText',
      'actionTextEn',
      'campaignTextEn',
    ];
    for (var i = 0; i < markers.length; i++) {
      var value = body[markers[i]];
      if (typeof value === 'string' && value.trim()) return true;
    }
    return false;
  }

  function unwrapLookup(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
    if (hasLookupMarker(body)) return body;
    var keys = ['data', 'item', 'result', 'payload'];
    for (var i = 0; i < keys.length; i++) {
      var inner = body[keys[i]];
      if (inner && typeof inner === 'object' && !Array.isArray(inner)) return inner;
    }
    return body;
  }

  function mapResult(status, body, fallbackKind) {
    // Keep in sync with isReferralLookupInvalid in the RealUnit app.
    if (isUnrouted(body)) return { state: 'unavailable' };
    if (status === 404 || status === 400 || status === 409 || status === 422) {
      return { state: 'invalid' };
    }
    if (status === 410) {
      var code =
        body && typeof body === 'object' && !Array.isArray(body)
          ? String(body.code || '').toUpperCase()
          : '';
      if (code === 'SPENT' || code === 'EXPIRED') {
        return { state: 'invalid', code: code };
      }
      return { state: 'invalid' };
    }
    if (status < 200 || status >= 300) return { state: 'unavailable' };
    body = unwrapLookup(body);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { state: 'unavailable' };
    var fromBody = typeof body.kind === 'string' ? body.kind.trim() : '';
    var raw = fromBody.toLowerCase();
    if (!raw) {
      var inviter = typeof body.inviterName === 'string' ? body.inviterName.trim() : '';
      var hasCampaign = !!firstNonEmpty([
        body.campaignText,
        body.campaignTextEn,
        body.actionText,
        body.actionTextEn,
      ]);
      if (!inviter && hasCampaign) raw = 'promo';
      else raw = (fallbackKind || 'invite').toLowerCase();
    }
    var kind = raw === 'promo' ? 'promo' : 'invite';
    return { state: kind, payload: body };
  }

  function personDisplayName(name) {
    var inviter = typeof name === 'string' ? name.trim() : '';
    if (!inviter) return '';
    if (/^0x[0-9a-fA-F]{40}$/.test(inviter)) return '';
    if (/^\d+$/.test(inviter)) return '';
    return inviter;
  }

  function firstNonEmpty(values) {
    for (var i = 0; i < values.length; i++) {
      var value = values[i];
      if (typeof value === 'string' && value.trim()) return value;
    }
    return '';
  }

  // Locale-aware campaign wording. EN falls back to DE; DE falls back to EN.
  // Empty / whitespace-only API fields must not block the fallback chain.
  function promoBody(payload, lang) {
    if (!payload || typeof payload !== 'object') return '';
    if (lang === 'en') {
      return firstNonEmpty([
        payload.campaignTextEn,
        payload.actionTextEn,
        payload.actionText,
        payload.campaignText,
      ]);
    }
    return firstNonEmpty([
      payload.actionText,
      payload.campaignText,
      payload.campaignTextEn,
      payload.actionTextEn,
    ]);
  }

  // BCP 47 tag of the campaign string [promoBody] actually returned, so the
  // landing can set lang=de on an English page when only German copy exists.
  function promoBodyLang(payload, lang) {
    if (!payload || typeof payload !== 'object' || !promoBody(payload, lang)) {
      return lang === 'en' ? 'en' : 'de';
    }
    if (lang === 'en') {
      return firstNonEmpty([payload.campaignTextEn, payload.actionTextEn]) ? 'en' : 'de';
    }
    return firstNonEmpty([payload.actionText, payload.campaignText]) ? 'de' : 'en';
  }

  // Locale-aware invite greeting body. API actionText is usually DE;
  // actionTextEn is preferred on English landings.
  function inviteBody(payload, lang) {
    if (!payload || typeof payload !== 'object') return '';
    if (lang === 'en') {
      return firstNonEmpty([payload.actionTextEn, payload.actionText]);
    }
    return firstNonEmpty([payload.actionText, payload.actionTextEn]);
  }

  // Entwurf 3: landing body is the inviter greeting, not the SMS share
  // text (which includes https://realunit.app/invite/…).
  function invalidLandingCopy(result, copy) {
    if (result && result.code === 'SPENT') {
      return {
        title: copy['spent.title'] || copy['invalid.title'],
        body: copy['spent.body'] || copy['invalid.body'],
      };
    }
    return { title: copy['invalid.title'], body: copy['invalid.body'] };
  }

  function inviteLandingBody(payload, copy) {
    var inviter = personDisplayName(payload && payload.inviterName);
    if (inviter) return interpolate(copy['invite.body'], { inviter: inviter });
    return copy['invite.body.fallback'] || '';
  }

  function inviteBodyLang(payload, lang) {
    if (!payload || typeof payload !== 'object' || !inviteBody(payload, lang)) {
      return lang === 'en' ? 'en' : 'de';
    }
    if (lang === 'en') {
      return firstNonEmpty([payload.actionTextEn]) ? 'en' : 'de';
    }
    return firstNonEmpty([payload.actionText]) ? 'de' : 'en';
  }

  global.RealUnitInvite = {
    SUPPORTED_LANGS: SUPPORTED_LANGS,
    I18N: I18N,
    PROMO_I18N: PROMO_I18N,
    landingCopy: landingCopy,
    promoStep3: promoStep3,
    LOOKUP_TIMEOUT_MS: LOOKUP_TIMEOUT_MS,
    COPY_TIMEOUT_MS: COPY_TIMEOUT_MS,
    resolveLang: resolveLang,
    isRealUnitHost: isRealUnitHost,
    isLocalPreviewHost: isLocalPreviewHost,
    canonicalOrigin: canonicalOrigin,
    homeUrl: homeUrl,
    apiBase: apiBase,
    parseCodeFromLocation: parseCodeFromLocation,
    buildLookupUrl: buildLookupUrl,
    appLink: appLink,
    appStoreUrl: appStoreUrl,
    itunesBanner: itunesBanner,
    applyItunesBannerFromLocation: applyItunesBannerFromLocation,
    injectItunesBannerHtml: injectItunesBannerHtml,
    injectLandingCanonicalHtml: injectLandingCanonicalHtml,
    injectShareTitleHtml: injectShareTitleHtml,
    injectShareImageAltHtml: injectShareImageAltHtml,
    shareTitle: shareTitle,
    injectShareDescriptionHtml: injectShareDescriptionHtml,
    shareDescription: shareDescription,
    langFromSearch: langFromSearch,
    injectShareLocaleHtml: injectShareLocaleHtml,
    injectSiteNameHtml: injectSiteNameHtml,
    injectTwitterAppHtml: injectTwitterAppHtml,
    injectInstallHandoffHtml: injectInstallHandoffHtml,
    injectShareAppLinksHtml: injectShareAppLinksHtml,
    landingCanonicalHref: landingCanonicalHref,
    playStoreUrl: playStoreUrl,
    androidIntentUrl: androidIntentUrl,
    openInAppUrl: openInAppUrl,
    androidAppUrl: androidAppUrl,
    iosAppUrl: iosAppUrl,
    interpolate: interpolate,
    personDisplayName: personDisplayName,
    invalidLandingCopy: invalidLandingCopy,
    mapResult: mapResult,
    promoBody: promoBody,
    promoBodyLang: promoBodyLang,
    inviteBody: inviteBody,
    inviteLandingBody: inviteLandingBody,
    inviteBodyLang: inviteBodyLang,
    lookupFetchInit: lookupFetchInit,
    finalizeLookup: finalizeLookup,
    keepLandingFocus: keepLandingFocus,
  };
})(window);
