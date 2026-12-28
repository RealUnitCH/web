/**
 * Inject Smart App Banner app-argument into invite/promo HTML bytes.
 * Safari snapshots apple-itunes-app from the first HTML, before
 * /js/invite-banner.js runs (Offerte Punkt 3). The code comes from the
 * request URL, read with the same module the landing page uses
 * (public/js/lib/referral-link.js, the rule in docs/referral-link-rule.md),
 * so the preview and the page always agree. A link without a code, or one the
 * rule rejects, gets the generic tags. og:title / twitter:title,
 * og:description, and og:image:alt / twitter:image:alt take the campaign
 * code from the request URL; names wait for lookup JS. Facebook
 * al:ios:url / al:android:url are the custom scheme; al:web:url is HTTPS.
 * al:android:class is the Flutter activity (swiss.realunit.app.MainActivity).
 * Twitter App Card twitter:app:url:* is the same custom scheme.
 */
// A classic script that sets globalThis.RealUnitReferralLink; imported for
// that side effect so the Function bundle carries the very file the browser
// loads.
import '../../public/js/lib/referral-link.js';

export const APP_STORE_ID = '6759720010';
export const APP_NAME = 'RealUnit';
export const ANDROID_PACKAGE = 'swiss.realunit.app';
export const ANDROID_ACTIVITY = 'swiss.realunit.app.MainActivity';
export const PLAY_STORE_BASE = 'https://play.google.com/store/apps/details?id=swiss.realunit.app';

/**
 * The two marks the landing shells carry in one element and no other page the
 * site ships carries together: the loading section's id and its aria-busy.
 */
const LANDING_MARKS = ['id="state-loading"', 'aria-busy="true"'];

/**
 * Whether these bytes are a landing shell rather than some other page.
 *
 * Two marks rather than one, because a single substring is a thin thing to
 * serve a page on: an error document that happened to carry the id — in a
 * comment, in a script, in a copied snippet — would be dressed up as an
 * invitation.
 *
 * This stays a substring test, so it does not require the two marks to sit in
 * the same element, or in an element at all. What makes two of them enough is
 * a property of the site rather than of this function, and the property is
 * held by a test: of every page the repo ships, only the two landings reach
 * both marks. The 404 page carries neither, and the two other shells that
 * carry the id — account-merge and confirm-aktionariat — carry no aria-busy.
 * test/middleware.test.mjs walks public/ and pins exactly that.
 */
export function isLandingShell(html) {
  return typeof html === 'string' && LANDING_MARKS.every((mark) => html.includes(mark));
}

/**
 * A suffix that names a file rather than a landing.
 *
 * The gate asks it of the whole path, because `/invite/AB12CD/logo.png` is an
 * asset request whoever owns the first segment. A code never carries a dot
 * (docs/referral-link-rule.md), so a suffixed segment is never a code either.
 *
 * `html` is deliberately not in the list: the shell itself is
 * `/invite/index.html`, which the rule reads as a codeless landing, and the
 * `308` that canonicalises it comes from the platform and is handed on either
 * way.
 */
const ASSET_SUFFIX = /\.(js|css|map|png|svg|json|jpg|jpeg|webp|ico|txt|xml)$/i;

/**
 * The landing the website serves for a request path: 'invite', 'promo' or
 * null. Only the literal paths count (docs/referral-link-rule.md, R2); an
 * escaped kind such as `/%69nvite/AB12CD` gets the platform's 404. The same
 * function the page and the dev server ask.
 */
export function servedLandingKind(pathname) {
  return globalThis.RealUnitReferralLink.servedLandingKind(String(pathname || ''));
}

export function shouldRewriteItunesBanner(pathname) {
  const path = String(pathname || '');
  if (ASSET_SUFFIX.test(path)) {
    return false;
  }
  return servedLandingKind(path) !== null;
}

/**
 * The landing a request URL names, read with the shared referral link rule
 * (docs/referral-link-rule.md, public/js/lib/referral-link.js): path and query
 * of the request; the fragment never reaches the edge. `null` when the path is
 * not an invite or promo landing, else `{ kind, status, code }` where `code`
 * is set only for status `code`. A link the rule rejects is served like a
 * codeless one: the generic tags, no code anywhere.
 */
export function parseLandingFromUrl(urlLike) {
  let url;
  try {
    url = new URL(urlLike, 'https://realunit.app');
  } catch {
    return null;
  }
  // A path the website serves no landing for carries no code here either; a
  // literal landing path always gives the parser its kind.
  if (!servedLandingKind(url.pathname)) return null;
  return globalThis.RealUnitReferralLink.parseLanding(url.pathname, url.search);
}

export function itunesBanner(kind, code) {
  let banner = 'app-id=' + APP_STORE_ID;
  if (kind && code) {
    banner += ', app-argument=realunit-wallet://' + kind + '/' + encodeURIComponent(code);
  }
  return banner;
}

export function injectItunesBannerHtml(html, bannerContent) {
  if (typeof html !== 'string' || html.indexOf('apple-itunes-app') === -1) {
    return html;
  }
  const content = String(bannerContent);
  const named = html.replace(
    /(<meta\b[^>]*\bname=["']apple-itunes-app["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
    '$1' + content + '$3',
  );
  if (named !== html) return named;
  return html.replace(
    /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']apple-itunes-app["'][^>]*>)/i,
    '$1' + content + '$3',
  );
}

export function injectItunesBannerFromRequestUrl(html, urlLike) {
  return injectLandingFromRequestUrl(html, urlLike);
}

export function canonicalOrigin(host) {
  if (host === 'dev.realunit.app') return 'https://dev.realunit.app';
  if (host === 'realunit.app' || host === 'www.realunit.app') return 'https://realunit.app';
  return null;
}

export function requestOrigin(urlLike) {
  try {
    const url = new URL(urlLike, 'https://realunit.app');
    return canonicalOrigin(url.hostname) || url.origin;
  } catch {
    return 'https://realunit.app';
  }
}

export function canonicalLandingHref(urlLike) {
  const parsed = parseLandingFromUrl(urlLike);
  if (!parsed) return null;
  let path = '/' + parsed.kind;
  if (parsed.code) path += '/' + encodeURIComponent(parsed.code);
  return requestOrigin(urlLike) + path;
}

function htmlEscape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Splices `value` into a tagged attribute WITHOUT escaping: text sinks are
// pre-escaped by the caller (htmlEscape) and URL sinks pass through raw, so a
// store URL keeps its literal `&referrer=`. The browser mirror in
// public/js/lib/invite-core.js escapes inside the helper instead (emitting
// `&amp;referrer=`); both are valid — keep the divergence deliberate.
function replaceTaggedAttr(html, namedRe, flippedRe, value) {
  const rep = (m, p1, _p2, p3) => p1 + value + p3;
  const named = html.replace(namedRe, rep);
  if (named !== html) return named;
  return html.replace(flippedRe, rep);
}

export function injectLandingCanonicalHtml(html, href) {
  if (typeof html !== 'string' || !href) return html;
  let out = replaceTaggedAttr(
    html,
    /(<meta\b[^>]*\bproperty=["']og:url["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
    /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bproperty=["']og:url["'][^>]*>)/i,
    href,
  );
  out = replaceTaggedAttr(
    out,
    /(<link\b[^>]*\brel=["']canonical["'][^>]*\bhref=["'])([^"']*)(["'][^>]*>)/i,
    /(<link\b[^>]*\bhref=["'])([^"']*)(["'][^>]*\brel=["']canonical["'][^>]*>)/i,
    href,
  );
  return replaceTaggedAttr(
    out,
    /(<meta\b[^>]*\bname=["']twitter:url["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
    /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']twitter:url["'][^>]*>)/i,
    href,
  );
}

export function parseLangFromUrl(urlLike) {
  try {
    const raw = String(new URL(urlLike, 'https://realunit.app').searchParams.get('lang') || '')
      .slice(0, 2)
      .toLowerCase();
    if (raw === 'en' || raw === 'de') return raw;
    return null;
  } catch {
    return null;
  }
}

/** Crawlers snapshot og:title / twitter:title from the HTML bytes. Names wait for lookup JS. */
export function shareTitle(kind, code, lang) {
  // Keep the kind guard first: this function is exported, and a missing kind
  // must not silently render as an invitation.
  if (!kind) return null;
  // Without a code there is nothing code-specific to say, but ?lang=en still
  // flips html lang and og:locale — leaving the German shell text under an
  // English locale for crawlers. Fall back to a generic English title, using
  // the same strings as I18N.en in invite-core.js.
  if (!code) {
    if (lang !== 'en') return null;
    return kind === 'promo' ? 'RealUnit — Promo code' : 'RealUnit — Invitation';
  }
  if (lang === 'en') {
    return kind === 'promo' ? 'RealUnit — Promo code ' + code : 'RealUnit — Invitation ' + code;
  }
  return kind === 'promo' ? 'RealUnit — Promo-Code ' + code : 'RealUnit — Einladung ' + code;
}

export function injectShareTitleHtml(html, kind, code, lang) {
  if (typeof html !== 'string') return html;
  const title = shareTitle(kind, code, lang);
  if (!title) return html;
  const safe = htmlEscape(title);
  let out = replaceTaggedAttr(
    html,
    /(<meta\b[^>]*\bproperty=["']og:title["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
    /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bproperty=["']og:title["'][^>]*>)/i,
    safe,
  );
  out = replaceTaggedAttr(
    out,
    /(<meta\b[^>]*\bname=["']twitter:title["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
    /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']twitter:title["'][^>]*>)/i,
    safe,
  );
  return out.replace(/<title>[^<]*<\/title>/i, function () {
    return '<title>' + safe + '</title>';
  });
}

/** Crawlers snapshot og:image:alt / twitter:image:alt from the HTML bytes. */
export function injectShareImageAltHtml(html, kind, code, lang) {
  if (typeof html !== 'string') return html;
  // Alt text describes the image, and without a code the image is the generic
  // og.png the shell already labels "RealUnit". The codeless English title
  // from shareTitle is a page title, not a picture caption, so it stops here.
  if (!code) return html;
  const alt = shareTitle(kind, code, lang);
  if (!alt) return html;
  const safe = htmlEscape(alt);
  let out = replaceTaggedAttr(
    html,
    /(<meta\b[^>]*\bproperty=["']og:image:alt["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
    /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bproperty=["']og:image:alt["'][^>]*>)/i,
    safe,
  );
  return replaceTaggedAttr(
    out,
    /(<meta\b[^>]*\bname=["']twitter:image:alt["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
    /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']twitter:image:alt["'][^>]*>)/i,
    safe,
  );
}

/** Crawlers snapshot og:description from the HTML bytes. Names wait for lookup JS. */
export function shareDescription(code, lang, kind) {
  // Same reason as shareTitle: an English locale must not keep German copy.
  // Same string as I18N.en['doc.desc'] in invite-core.js, so the crawler
  // snapshot and the JS-rendered page do not disagree.
  if (!code) return lang === 'en' ? 'Open the RealUnit app with this code.' : null;
  if (lang === 'en') return 'Open the RealUnit app with code ' + code + '.';
  // The promo landing speaks in the formal «Sie» form (PROMO_I18N in
  // invite-core.js); the invite landing stays informal.
  if (kind === 'promo') return 'Öffnen Sie die RealUnit-App mit dem Code ' + code + '.';
  return 'Öffne die RealUnit-App mit dem Code ' + code + '.';
}

export function injectShareDescriptionHtml(html, code, lang, kind) {
  if (typeof html !== 'string') return html;
  const description = shareDescription(code, lang, kind);
  if (!description) return html;
  const safe = htmlEscape(description);
  let out = replaceTaggedAttr(
    html,
    /(<meta\b[^>]*\bproperty=["']og:description["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
    /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bproperty=["']og:description["'][^>]*>)/i,
    safe,
  );
  out = replaceTaggedAttr(
    out,
    /(<meta\b[^>]*\bname=["']twitter:description["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
    /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']twitter:description["'][^>]*>)/i,
    safe,
  );
  return replaceTaggedAttr(
    out,
    /(<meta\b[^>]*\bname=["']description["'][^>]*\bcontent=["'])([^"']*)(["'][^>]*>)/i,
    /(<meta\b[^>]*\bcontent=["'])([^"']*)(["'][^>]*\bname=["']description["'][^>]*>)/i,
    safe,
  );
}

// Crawlers (iMessage, WhatsApp) snapshot og:url / canonical from the HTML
// bytes. Keep mock query params off the canonical path.
export function playStoreUrl(code, kind) {
  if (code) {
    const key = kind === 'promo' ? 'promo' : 'invite';
    return PLAY_STORE_BASE + '&referrer=' + encodeURIComponent(key + '=' + code);
  }
  return PLAY_STORE_BASE;
}

export function androidAppUrl(kind, code) {
  return (
    'android-app://swiss.realunit.app/https/realunit.app/' + kind + '/' + encodeURIComponent(code)
  );
}

export function iosAppUrl(kind, code) {
  return 'ios-app://' + APP_STORE_ID + '/realunit-wallet/' + kind + '/' + encodeURIComponent(code);
}

function upsertAlternate(html, dataAttr, href) {
  const named = new RegExp(
    `(<link\\b[^>]*\\b${dataAttr}\\b[^>]*\\bhref=["'])([^"']*)(["'][^>]*>)`,
    'i',
  );
  if (named.test(html)) return html.replace(named, '$1' + href + '$3');
  const flipped = new RegExp(
    `(<link\\b[^>]*\\bhref=["'])([^"']*)(["'][^>]*\\b${dataAttr}\\b[^>]*>)`,
    'i',
  );
  if (flipped.test(html)) return html.replace(flipped, '$1' + href + '$3');
  const tag = `<link rel="alternate" ${dataAttr} href="${href}" />`;
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, tag + '\n</head>');
  return html + tag;
}

function upsertMeta(html, keyAttr, key, content) {
  const named = new RegExp(
    `(<meta\\b[^>]*\\b${keyAttr}=["']${key}["'][^>]*\\bcontent=["'])([^"']*)(["'][^>]*>)`,
    'i',
  );
  if (named.test(html)) return html.replace(named, '$1' + content + '$3');
  const flipped = new RegExp(
    `(<meta\\b[^>]*\\bcontent=["'])([^"']*)(["'][^>]*\\b${keyAttr}=["']${key}["'][^>]*>)`,
    'i',
  );
  if (flipped.test(html)) return html.replace(flipped, '$1' + content + '$3');
  const tag = `<meta ${keyAttr}="${key}" content="${content}" />`;
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, tag + '\n</head>');
  return html + tag;
}

export function appLink(kind, code) {
  return 'realunit-wallet://' + kind + '/' + encodeURIComponent(code);
}

// X / Twitter snapshots twitter:app:* from the HTML bytes (Offerte Punkt 3).
// twitter:app:url:* is the custom scheme so a tweet opens the app.
export function injectTwitterAppHtml(html, kind, code) {
  if (typeof html !== 'string' || !kind || !code) return html;
  const scheme = appLink(kind, code);
  let out = upsertMeta(html, 'name', 'twitter:app:name:iphone', APP_NAME);
  out = upsertMeta(out, 'name', 'twitter:app:id:iphone', APP_STORE_ID);
  out = upsertMeta(out, 'name', 'twitter:app:url:iphone', scheme);
  out = upsertMeta(out, 'name', 'twitter:app:name:ipad', APP_NAME);
  out = upsertMeta(out, 'name', 'twitter:app:id:ipad', APP_STORE_ID);
  out = upsertMeta(out, 'name', 'twitter:app:url:ipad', scheme);
  out = upsertMeta(out, 'name', 'twitter:app:name:googleplay', APP_NAME);
  out = upsertMeta(out, 'name', 'twitter:app:id:googleplay', ANDROID_PACKAGE);
  out = upsertMeta(out, 'name', 'twitter:app:url:googleplay', scheme);
  return upsertMeta(out, 'name', 'twitter:app:country', 'CH');
}

// WhatsApp / Facebook snapshot al:* App Links from the HTML bytes.
// al:ios:url and al:android:url are the custom scheme so a share opens
// the app; al:web:url is the HTTPS landing (Offerte Punkt 3).
export function injectShareAppLinksHtml(html, kind, code, href) {
  if (typeof html !== 'string' || !kind || !code || !href) return html;
  const scheme = appLink(kind, code);
  let out = upsertMeta(html, 'property', 'al:ios:url', scheme);
  out = upsertMeta(out, 'property', 'al:ios:app_store_id', APP_STORE_ID);
  out = upsertMeta(out, 'property', 'al:ios:app_name', APP_NAME);
  out = upsertMeta(out, 'property', 'al:android:url', scheme);
  out = upsertMeta(out, 'property', 'al:android:package', ANDROID_PACKAGE);
  out = upsertMeta(out, 'property', 'al:android:class', ANDROID_ACTIVITY);
  out = upsertMeta(out, 'property', 'al:android:app_name', APP_NAME);
  out = upsertMeta(out, 'property', 'al:web:url', href);
  return injectTwitterAppHtml(out, kind, code);
}

export function injectInstallHandoffHtml(html, kind, code) {
  if (typeof html !== 'string' || !kind || !code) return html;
  let out = replaceTaggedAttr(
    html,
    /(<a\b[^>]*\bdata-store=["']play["'][^>]*\bhref=["'])([^"']*)(["'][^>]*>)/i,
    /(<a\b[^>]*\bhref=["'])([^"']*)(["'][^>]*\bdata-store=["']play["'][^>]*>)/i,
    playStoreUrl(code, kind),
  );
  out = upsertAlternate(out, 'data-android-app', androidAppUrl(kind, code));
  return upsertAlternate(out, 'data-ios-app', iosAppUrl(kind, code));
}

/** Crawlers snapshot html lang / og:locale from the HTML bytes. */
export function injectShareLocaleHtml(html, lang) {
  if (typeof html !== 'string' || lang !== 'en') return html;
  let out = html.replace(/<html\b([^>]*)\blang=["'][^"']*["']/i, '<html$1lang="en"');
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

/** Crawlers snapshot og:site_name from the HTML bytes. Brand stays RealUnit. */
export function injectSiteNameHtml(html) {
  if (typeof html !== 'string') return html;
  return upsertMeta(html, 'property', 'og:site_name', APP_NAME);
}

export function injectLandingFromRequestUrl(html, urlLike) {
  const parsed = parseLandingFromUrl(urlLike);
  const lang = parseLangFromUrl(urlLike);
  let out = injectItunesBannerHtml(
    html,
    itunesBanner(parsed && parsed.kind, parsed && parsed.code),
  );
  const href = canonicalLandingHref(urlLike);
  out = injectLandingCanonicalHtml(out, href);
  out = injectShareTitleHtml(out, parsed && parsed.kind, parsed && parsed.code, lang);
  out = injectShareImageAltHtml(out, parsed && parsed.kind, parsed && parsed.code, lang);
  out = injectShareDescriptionHtml(out, parsed && parsed.code, lang, parsed && parsed.kind);
  out = injectShareLocaleHtml(out, lang);
  out = injectSiteNameHtml(out);
  out = injectInstallHandoffHtml(out, parsed && parsed.kind, parsed && parsed.code);
  return injectShareAppLinksHtml(out, parsed && parsed.kind, parsed && parsed.code, href);
}
