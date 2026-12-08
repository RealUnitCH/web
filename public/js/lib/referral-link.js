/**
 * The referral link rule (docs/referral-link-rule.md, version 1) for the
 * invite and promo landings. One implementation, loaded by the browser as a
 * classic script before invite-core.js and imported by the Pages Function, so
 * the page and the preview the edge serves can never read a link differently.
 * test/referral-link-vectors.test.mjs runs every shared case against both.
 *
 * No DOM, no network, no side effect beyond the one global.
 *
 * A result is { kind, status, code }:
 *   kind   'invite', 'promo' or null (not a referral link)
 *   status 'code' (exactly one valid code), 'none' (no code) or 'rejected'
 *          (malformed or ambiguous; nothing is guessed)
 *   code   the code for status 'code', else null
 */
(function (global) {
  'use strict';

  var VERSION = 1;
  var MAX_LINK_LENGTH = 2048;
  var REALUNIT_HOSTS = ['realunit.app', 'www.realunit.app', 'dev.realunit.app'];
  var CODE_KEYS = ['code', 'app-argument', 'invite', 'promo'];
  var WRAPPER_KEYS = ['utm_content', 'referrer', 'u', 'q', 'url', 'link'];
  var CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;
  var SCHEME_PATTERN = /^([A-Za-z][A-Za-z0-9+.-]*):/;
  var RAW_HOST_PATTERN = /^[A-Za-z0-9.:-]*$/;

  // Thrown inside one evaluation and turned into status 'rejected' at the top.
  var REJECT = { rejected: true };

  function reject() {
    throw REJECT;
  }

  // R1: only ASCII letters are folded. toUpperCase() would also fold, for
  // example, a dotless i onto I and accept a code nobody issued.
  function foldCode(value) {
    var folded = String(value).replace(/[a-z]+/g, function (letters) {
      return letters.toUpperCase();
    });
    return CODE_PATTERN.test(folded) ? folded : null;
  }

  // Strict percent-decoding as UTF-8: a malformed escape or invalid UTF-8
  // throws, which the callers turn into a rejection or an ignored key.
  function decodeStrict(value) {
    return decodeURIComponent(value);
  }

  // R2: the first path element, exactly invite or promo in lower case: the
  // website serves only these paths, so /INVITE/… is no referral link.
  function kindOf(pathname) {
    var first = String(pathname).replace(/^\//, '').split('/')[0];
    return first === 'invite' || first === 'promo' ? first : null;
  }

  // R3: the codes of the raw path after the kind; the caller has already
  // found the kind in the first element. `//` anywhere after the kind, also a
  // path of exactly `//`, is rejected.
  function readPath(pathname) {
    var path = String(pathname).replace(/^\//, '');
    var slash = path.indexOf('/');
    if (slash !== -1 && path.slice(slash).indexOf('//') !== -1) reject();
    var rest = slash === -1 ? '' : path.slice(slash + 1);
    if (rest.charAt(rest.length - 1) === '/') rest = rest.slice(0, -1);
    if (rest === '') return [];
    if (rest.indexOf('/') !== -1) reject();
    var segment;
    try {
      segment = decodeStrict(rest);
    } catch (e) {
      reject();
    }
    if (segment.toLowerCase() === 'index.html') return [];
    var code = foldCode(segment);
    if (!code) reject();
    return [code];
  }

  function splitQuery(query) {
    var raw = String(query);
    if (raw.charAt(0) === '?') raw = raw.slice(1);
    if (raw === '') return [];
    var out = [];
    var parts = raw.split('&');
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      var eq = part.indexOf('=');
      var rawKey = (eq === -1 ? part : part.slice(0, eq)).replace(/\+/g, ' ');
      var rawValue = eq === -1 ? '' : part.slice(eq + 1).replace(/\+/g, ' ');
      var key;
      try {
        key = decodeStrict(rawKey);
      } catch (e) {
        continue;
      }
      out.push({ key: key, rawValue: rawValue });
    }
    return out;
  }

  // R4: a value examined as a link is cleaned the way a browser cleans a URL:
  // leading and trailing C0 controls and spaces go, and every ASCII tab and
  // newline goes, so `ht\ttps://…` and ` https://…` are read as links. A value
  // examined as a code is not cleaned.
  function cleanValue(value) {
    return value.replace(/^[\u0000- ]+|[\u0000- ]+$/g, '').replace(/[\t\n\r]/g, '');
  }

  // R2: the raw host of a nested link, the text between `//` and the next `/`,
  // `?`, `#` or the end, may hold only ASCII letters, digits, `.`, `-` and `:`.
  // A percent-escape or a non-ASCII character would be mapped onto a host by
  // the URL parser; such a link is rejected instead.
  function checkRawHost(value) {
    var start = value.indexOf('//');
    if (start === -1) return;
    var host = value.slice(start + 2).split(/[/?#]/)[0];
    if (!RAW_HOST_PATTERN.test(host)) reject();
  }

  // R2 without the app carriers: an http(s) link on one of the three hosts, or
  // the realunit-wallet scheme. Read as a browser reads it. Returns
  // { pathname, search } or null when the value is not such a link. `value`
  // is already cleaned (cleanValue).
  function readRealUnitLink(value) {
    var scheme = SCHEME_PATTERN.exec(value);
    if (!scheme) return null;
    var name = scheme[1].toLowerCase();
    if (name !== 'http' && name !== 'https' && name !== 'realunit-wallet') return null;
    checkRawHost(value);
    var url;
    try {
      url = new URL(value);
    } catch (e) {
      return null;
    }
    if (name === 'http' || name === 'https') {
      if (REALUNIT_HOSTS.indexOf(url.host) === -1) return null;
      return { pathname: url.pathname, search: url.search };
    }
    // realunit-wallet://invite/X carries the kind as its host,
    // realunit-wallet:invite/X as the start of an opaque path.
    var pathname = url.host ? '/' + url.host + url.pathname : '/' + url.pathname;
    return { pathname: pathname, search: url.search };
  }

  // R4 for one query. `nested` is true inside a nested link or nested query
  // (R5): there a code key must hold a code, and a wrapper key may not nest
  // again. Returns the codes the query names.
  function readQuery(query, kind, nested) {
    var codes = [];
    var parts = splitQuery(query);
    for (var i = 0; i < parts.length; i++) {
      var key = parts[i].key;
      var isCodeKey = CODE_KEYS.indexOf(key) !== -1;
      if (!isCodeKey && WRAPPER_KEYS.indexOf(key) === -1) continue;
      if (parts[i].rawValue === '') continue;
      var value;
      try {
        value = decodeStrict(parts[i].rawValue);
      } catch (e) {
        reject();
      }
      if (isCodeKey) {
        if ((key === 'invite' || key === 'promo') && key !== kind) reject();
        var code = foldCode(value);
        if (code) {
          codes.push(code);
          continue;
        }
        if (nested) reject();
        var link = readRealUnitLink(cleanValue(value));
        if (!link) reject();
        var fromLink = readNestedLink(link, kind);
        if (!fromLink.length) reject();
        codes = codes.concat(fromLink);
        continue;
      }
      // A wrapper key.
      var cleaned = cleanValue(value);
      var wrapped = readRealUnitLink(cleaned);
      if (nested) {
        if (wrapped || value.indexOf('=') !== -1) reject();
        continue;
      }
      if (wrapped) {
        codes = codes.concat(readNestedLink(wrapped, kind));
        continue;
      }
      if (SCHEME_PATTERN.test(cleaned)) continue;
      // A nested query (R5). Anything else is a campaign name.
      if (value.indexOf('=') !== -1) codes = codes.concat(readQuery(value, kind, true));
    }
    return codes;
  }

  // R5: one level deep, same kind as the outer link.
  function readNestedLink(link, kind) {
    if (kindOf(link.pathname) !== kind) reject();
    return readPath(link.pathname).concat(readQuery(link.search, kind, true));
  }

  // R7.
  function result(kind, codes) {
    var distinct = [];
    for (var i = 0; i < codes.length; i++) {
      if (distinct.indexOf(codes[i]) === -1) distinct.push(codes[i]);
    }
    if (distinct.length === 0) return { kind: kind, status: 'none', code: null };
    if (distinct.length > 1) return { kind: kind, status: 'rejected', code: null };
    return { kind: kind, status: 'code', code: distinct[0] };
  }

  /**
   * The landing's own address: the path and query of the URL it was opened
   * with, as the browser (location.pathname / location.search) or the edge
   * (URL.pathname / URL.search) already read them. The host is not checked
   * and the fragment is never read (R6).
   */
  function parseLanding(pathname, search) {
    var path = typeof pathname === 'string' ? pathname : '';
    var query = typeof search === 'string' ? search : '';
    var kind = kindOf(path);
    if (!kind) return { kind: null, status: 'none', code: null };
    try {
      // R0: the part from the kind to the end of the query, so the path
      // without its leading slash, then the query with its `?`.
      if (path.replace(/^\//, '').length + query.length > MAX_LINK_LENGTH) reject();
      return result(kind, readPath(path).concat(readQuery(query, kind, false)));
    } catch (e) {
      // A rejection, or anything unforeseen: fail closed, never guess a code.
      return { kind: kind, status: 'rejected', code: null };
    }
  }

  global.RealUnitReferralLink = {
    VERSION: VERSION,
    MAX_LINK_LENGTH: MAX_LINK_LENGTH,
    parseLanding: parseLanding,
    foldCode: foldCode,
  };
})(globalThis);
