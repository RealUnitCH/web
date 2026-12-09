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
  // R4: a link value starts with one of these; ASCII letters in any case.
  var HTTP_PATTERN = /^https?:\/\//i;
  var WALLET_PATTERN = /^realunit-wallet:/i;
  // R0: printable ASCII characters that count 3 (a `%` only when it starts
  // no valid escape).
  var ESCAPED_CHARACTERS = '"\'<>\\^`{|}[]%';
  // R2: an escaped tab, newline or carriage return; hex digits in any case.
  var ESCAPED_LINE_BREAK = /%0[9ad]/i;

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
    // R3: ASCII letters in any case; a dotted or dotless i is no i.
    if (lowerAscii(segment) === 'index.html') return [];
    var code = foldCode(segment);
    if (!code) reject();
    return [code];
  }

  // R4: split on `&`, each part at its first `=`. A leading `?` is not
  // removed here: the caller passes the text after the `?` of a link, and a
  // nested query (R5) keeps it as part of its first key.
  function splitQuery(query) {
    var raw = String(query);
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

  // R2: after the browser reading, every percent-escape of an unreserved
  // character (ASCII letter or digit, `-`, `.`, `_`, `~`) in the outer path
  // and query is replaced by that character, once, left to right; every other
  // escape stays. In the same pass a `%` without two hex digits after it is
  // written as `%25`, so no new escape can form. `/%69nvite/AB%31CD` reads as
  // `/invite/AB1CD`, `%%33D` as `%253D`.
  function decodeUnreserved(text) {
    return String(text).replace(/%([0-9A-Fa-f]{2})?/g, function (escape, hex) {
      if (!hex) return '%25';
      var character = String.fromCharCode(parseInt(hex, 16));
      return /[A-Za-z0-9._~-]/.test(character) ? character : escape;
    });
  }

  // R4: a decoded value that starts with http://, https:// or
  // realunit-wallet: (ASCII letters in any case) is a link value. Nothing is
  // trimmed or removed first.
  function isLinkValue(value) {
    return HTTP_PATTERN.test(value) || WALLET_PATTERN.test(value);
  }

  // Folds ASCII letters only: toLowerCase() would also map, for example, the
  // Kelvin sign onto k.
  function lowerAscii(value) {
    return value.replace(/[A-Z]+/g, function (letters) {
      return letters.toLowerCase();
    });
  }

  // R5: a link value read literally, never by a URL parser: no character is
  // removed, `\` is an ordinary character, dot segments stay. Returns
  // { path, query } with the path still carrying its kind (one leading `/`
  // at most, which kindOf and readPath remove), or null when the link is
  // foreign: another host, or a first path element that is not exactly
  // invite or promo.
  function readNestedLinkText(value) {
    var rest;
    var http = HTTP_PATTERN.exec(value);
    if (http) {
      rest = value.slice(http[0].length);
      var hostEnd = rest.search(/[/?#]/);
      if (hostEnd === -1) hostEnd = rest.length;
      if (REALUNIT_HOSTS.indexOf(lowerAscii(rest.slice(0, hostEnd))) === -1) return null;
      rest = rest.slice(hostEnd);
    } else {
      rest = value.slice('realunit-wallet:'.length);
      if (rest.slice(0, 2) === '//') rest = rest.slice(2);
    }
    // Anything from `#` on is ignored; the path ends at the first `?`.
    var hash = rest.indexOf('#');
    if (hash !== -1) rest = rest.slice(0, hash);
    var question = rest.indexOf('?');
    var path = question === -1 ? rest : rest.slice(0, question);
    var query = question === -1 ? '' : rest.slice(question + 1);
    if (!kindOf(path)) return null;
    // R0: the nested link from its kind to the end of its query, literally.
    if (linkCount(rest.replace(/^\//, '')) > MAX_LINK_LENGTH) reject();
    return { path: path, query: query };
  }

  // R0: the canonical count of a link part, the same whether a character
  // arrives escaped or not. A valid `%XX` counts 3; space, the characters a
  // URL encoder may escape (" ' < > \ ^ ` { | } [ ]) and a `%` that starts no
  // valid escape count 3; any other printable ASCII character counts 1; any
  // other character counts 3 for each byte of its UTF-8 encoding.
  function linkCount(text) {
    var count = 0;
    var i = 0;
    while (i < text.length) {
      var c = text.charCodeAt(i);
      if (c === 0x25 && /^%[0-9A-Fa-f]{2}/.test(text.slice(i, i + 3))) {
        count += 3;
        i += 3;
      } else if (c > 0x20 && c < 0x7f) {
        count += ESCAPED_CHARACTERS.indexOf(text.charAt(i)) === -1 ? 1 : 3;
        i += 1;
      } else if (c < 0x80) {
        // Space, a C0 control or DEL: one UTF-8 byte.
        count += 3;
        i += 1;
      } else {
        // A lone surrogate counts as the three bytes of U+FFFD.
        var point = text.codePointAt(i);
        count += 3 * (point < 0x800 ? 2 : point < 0x10000 ? 3 : 4);
        i += point < 0x10000 ? 1 : 2;
      }
    }
    return count;
  }

  // R4 for one query, the text after the `?`. `nested` is true inside a
  // nested link or nested query (R5): there a code key must hold a code, and
  // a wrapper key may not nest again. Returns the codes the query names.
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
        // Inside a nested value nothing nests further; outside, the value
        // must be a link value whose link is RealUnit and carries a code.
        if (nested || !isLinkValue(value)) reject();
        var link = readNestedLinkText(value);
        if (!link) reject();
        var fromLink = readNestedLink(link, kind);
        if (!fromLink.length) reject();
        codes = codes.concat(fromLink);
        continue;
      }
      // A wrapper key.
      var hasEquals = value.indexOf('=') !== -1;
      if (isLinkValue(value)) {
        if (nested) reject();
        var wrapped = readNestedLinkText(value);
        // A foreign or codeless nested link is ignored.
        if (wrapped) codes = codes.concat(readNestedLink(wrapped, kind));
        continue;
      }
      if (!hasEquals) continue; // A campaign name or text with another scheme.
      if (nested) reject();
      // A nested query (R5): the whole value, a leading `?` included.
      codes = codes.concat(readQuery(value, kind, true));
    }
    return codes;
  }

  // R5: one level deep, same kind as the outer link.
  function readNestedLink(link, kind) {
    if (kindOf(link.path) !== kind) reject();
    return readPath(link.path).concat(readQuery(link.query, kind, true));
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
   * and the fragment is never read (R6). Escapes of unreserved characters are
   * decoded before anything else, so R0 counts that form (R2).
   */
  function parseLanding(pathname, search) {
    var path = decodeUnreserved(typeof pathname === 'string' ? pathname : '');
    var query = decodeUnreserved(typeof search === 'string' ? search : '');
    var kind = kindOf(path);
    if (!kind) return { kind: null, status: 'none', code: null };
    try {
      // R0: the part from the kind to the end of the query, so the path
      // without its leading slash, then the query with its `?`.
      if (linkCount(path.replace(/^\//, '') + query) > MAX_LINK_LENGTH) reject();
      // R2: the browser reading removes tab, newline and carriage return only
      // where they stand unescaped; an escaped one left in the path or the
      // query rejects the link.
      if (ESCAPED_LINE_BREAK.test(path) || ESCAPED_LINE_BREAK.test(query)) reject();
      // R4: the query is the text after the `?`.
      var afterQuestion = query.charAt(0) === '?' ? query.slice(1) : query;
      return result(kind, readPath(path).concat(readQuery(afterQuestion, kind, false)));
    } catch (e) {
      // A rejection, or anything unforeseen: fail closed, never guess a code.
      return { kind: kind, status: 'rejected', code: null };
    }
  }

  /**
   * The kind of landing the website serves for a request path, or null. Only
   * the literal paths /invite, /invite/…, /promo and /promo/… are landings
   * (docs/referral-link-rule.md, R2); an escaped kind such as /%69nvite/… is
   * not, although parseLanding reads it. The edge, the dev server and the
   * page all ask this one function.
   */
  function servedLandingKind(pathname) {
    var match = /^\/(invite|promo)(\/|$)/.exec(String(pathname));
    return match ? match[1] : null;
  }

  global.RealUnitReferralLink = {
    VERSION: VERSION,
    MAX_LINK_LENGTH: MAX_LINK_LENGTH,
    linkCount: linkCount,
    decodeUnreserved: decodeUnreserved,
    parseLanding: parseLanding,
    servedLandingKind: servedLandingKind,
    foldCode: foldCode,
  };
})(globalThis);
