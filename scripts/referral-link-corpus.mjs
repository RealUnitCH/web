/**
 * The differential corpus of the referral link rule (docs/referral-link-rule.md).
 *
 * Generates about 1500 landing links that stress R4 and R5 (keys, nesting,
 * encodings, hosts, paths) from fixed building blocks with a seeded generator,
 * reads each with public/js/lib/referral-link.js and writes
 * test/referral-link-corpus.json. The app runs the same inputs against its own
 * implementation, so any difference between the two readings shows up as a
 * failing case. Nothing depends on the clock or the machine: the same source
 * always gives the same file, which test/referral-link-corpus.test.mjs checks.
 *
 * Every outer link is already in the form a browser reads (WHATWG URL): its
 * path and query come back unchanged from `new URL()`, so the corpus tests the
 * reading of the query, not a URL parser.
 *
 * What it pins: the PARSER of the rule, parseLanding (path and query in, kind,
 * status and code out), the reading the app's parser must match case by case.
 * It does not say what the website serves. Some outer paths write a letter of
 * the kind as an escape (/%69nvite/…); the parser reads those as landings,
 * but the website serves a landing only for the literal paths, so for them
 * the corpus test checks that the edge and the page show no landing and no
 * code.
 *
 *   node scripts/referral-link-corpus.mjs   writes the file
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import '../public/js/lib/referral-link.js';

export const CORPUS_PATH = 'test/referral-link-corpus.json';
export const GENERATOR = 'scripts/referral-link-corpus.mjs';
const TARGET = 1500;
const SEED = 0x5eed1;

// mulberry32: small, fixed and the same on every engine.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KINDS = ['invite', 'promo'];
const CODES = ['AB12CD', 'ab12cd', 'EVT12', 'AAA111', 'BBB222', 'A_B-9'];
const BAD_CODES = [
  'AB',
  'AB 12CD',
  '-AB12CD',
  'AB12CD.',
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456',
  'ＡＢ１２ＣＤ',
  'AB12CD%2Fx',
  '%41B12CD',
  'index.html',
  '%EF%BB%BFAB12CD',
  'İNDEX.html',
  '%C4%B0NDEX.html',
  'ıNDEX.HTML',
];
const CODE_KEYS = ['code', 'app-argument', 'invite', 'promo'];
const WRAPPER_KEYS = ['utm_content', 'referrer', 'u', 'q', 'url', 'link'];
const OTHER_KEYS = ['Code', 'CODE', 'U', 'Url', 'x', 'utm_source', '?code', 'code ', 'co%64e'];
const SCHEMES = [
  'https://',
  'http://',
  'HTTPS://',
  'HtTp://',
  'https:',
  'https:/',
  'https:\\\\',
  ' https://',
  'ht\ttps://',
  '\thttps://',
  'ftp://',
];
const WALLET_SCHEMES = [
  'realunit-wallet:',
  'realunit-wallet://',
  'realunit-wallet:///',
  'REALUNIT-WALLET:',
  'Realunit-Wallet://',
  ' realunit-wallet:',
  'realunit-wallet:/',
];
const HOSTS = [
  'realunit.app',
  'www.realunit.app',
  'dev.realunit.app',
  'REALUNIT.APP',
  'Www.RealUnit.App',
  'realunit.app.',
  'realunit.app:443',
  'realunit%2Eapp',
  'realunit%252Eapp',
  'ｒealunit.app',
  'evil.example',
  'user@realunit.app',
  'realunit.app.evil.example',
  'realunit.app\\',
  '',
];
const SEPARATORS = ['/', '/', '/', '\\', '//', '/./', '/../'];

const pick = (next, list) => list[Math.floor(next() * list.length)];
const chance = (next, p) => next() < p;

function anyCode(next) {
  return chance(next, 0.75) ? pick(next, CODES) : pick(next, BAD_CODES);
}

function anyKind(next, kind) {
  return chance(next, 0.8) ? kind : KINDS.find((k) => k !== kind);
}

// The path of a nested link after its host or scheme, with its kind.
function nestedPath(next, kind) {
  const k = chance(next, 0.9) ? anyKind(next, kind) : pick(next, ['INVITE', 'Promo', '', 'pay']);
  const sep = pick(next, SEPARATORS);
  switch (Math.floor(next() * 9)) {
    case 0:
      return `${k}`;
    case 1:
      return `${k}/`;
    case 2:
      return `${k}${sep}${anyCode(next)}/`;
    case 3:
      return `${k}/${anyCode(next)}/x`;
    case 4:
      return `promo/../${k}/${anyCode(next)}`;
    case 5:
      return `${k}//${anyCode(next)}`;
    default:
      return `${k}${sep}${anyCode(next)}`;
  }
}

// A query of a nested link, or the text of a nested query, with its `?`, `#`
// and a value that may try to nest once more.
function innerParts(next, kind) {
  const parts = [];
  const n = 1 + Math.floor(next() * 2);
  for (let i = 0; i < n; i++) {
    const r = next();
    if (r < 0.4) parts.push(`${pick(next, CODE_KEYS.slice(0, 2))}=${anyCode(next)}`);
    else if (r < 0.55) parts.push(`${anyKind(next, kind)}=${anyCode(next)}`);
    else if (r < 0.65) parts.push(`${pick(next, WRAPPER_KEYS)}=spring`);
    else if (r < 0.75) parts.push(`${pick(next, WRAPPER_KEYS)}=${kind}%3D${anyCode(next)}`);
    else if (r < 0.85)
      parts.push(
        `${pick(next, [...CODE_KEYS, ...WRAPPER_KEYS])}=${encodeURIComponent(
          `https://realunit.app/${kind}/${anyCode(next)}`,
        )}`,
      );
    else if (r < 0.92) parts.push(`${pick(next, OTHER_KEYS)}=${anyCode(next)}`);
    else parts.push(`x=//%41&${pick(next, ['code', 'utm_content'])}=mailto:a=b`);
  }
  return parts.join(pick(next, ['&', '&', '&&', '&#&']));
}

function nestedLink(next, kind) {
  let link;
  if (chance(next, 0.3)) {
    link = pick(next, WALLET_SCHEMES) + nestedPath(next, kind);
  } else if (chance(next, 0.25)) {
    // A literal `\` as the end of the host or as a path separator.
    const scheme = pick(next, SCHEMES.slice(0, 4));
    const host = pick(next, HOSTS.slice(0, 5));
    const path = nestedPath(next, kind).replace(/\//g, '\\');
    link = scheme + host + pick(next, ['\\', '/']) + path;
  } else {
    const host = pick(next, HOSTS);
    const path = chance(next, 0.12) ? pick(next, ['', '/']) : '/' + nestedPath(next, kind);
    link = pick(next, SCHEMES) + host + path;
  }
  const r = next();
  if (r < 0.35) link += '?' + innerParts(next, kind);
  else if (r < 0.45) link += '#?' + innerParts(next, kind);
  else if (r < 0.55) link += '?' + innerParts(next, kind) + '#' + innerParts(next, kind);
  return link;
}

function nestedQuery(next, kind) {
  const prefix = pick(next, ['', '', '', '?', '&', 'mailto:a&', ' x:y&', 'https:x&']);
  const text = prefix + innerParts(next, kind);
  return chance(next, 0.1) ? text + '#' + anyCode(next) : text;
}

function anyValue(next, kind) {
  const r = next();
  if (r < 0.5) return nestedLink(next, kind);
  if (r < 0.75) return nestedQuery(next, kind);
  if (r < 0.9) return anyCode(next);
  return pick(next, ['spring', 'summer_campaign', 'mailto:a', 'a b', '%FF', '%E2%80%8B']);
}

// Characters a browser would change in a query, encoded so the outer link is
// already in its read form: everything outside printable ASCII and "#<>'`.
function outerSafe(text) {
  return text.replace(/[^\x21-\x7e]|["#<>'`]/gu, (c) => encodeURIComponent(c));
}

// The value placed into the outer query: encoded once, twice, three times,
// with `+` for spaces, once but with every `\` left literal, or as it is. A
// browser keeps a `\` in the query as it is.
function encodeValue(next, value) {
  const r = next();
  if (r < 0.35) return encodeURIComponent(value);
  if (r < 0.55) return encodeURIComponent(value).replace(/%5C/g, '\\');
  if (r < 0.7) return encodeURIComponent(encodeURIComponent(value));
  if (r < 0.77) return encodeURIComponent(encodeURIComponent(encodeURIComponent(value)));
  if (r < 0.87) return encodeURIComponent(value).replace(/%20/g, '+');
  return outerSafe(value);
}

// Writes some unreserved characters (ASCII letters and digits, - . _ ~) as
// percent-escapes, in either case of hex digit, also the digits of an escape
// already there: the rule decodes such escapes once, before anything else.
function escapeUnreserved(next, text, share) {
  let out = '';
  for (const c of text) {
    if (/[A-Za-z0-9._~-]/.test(c) && chance(next, share)) {
      const hex = c.charCodeAt(0).toString(16).toUpperCase();
      out += '%' + (chance(next, 0.5) ? hex : hex.toLowerCase());
    } else {
      out += c;
    }
  }
  return out;
}

function outerLink(next) {
  const kind = pick(next, KINDS);
  const plainPath = chance(next, 0.1)
    ? pick(next, [
        `${kind}/INDEX.HTML`,
        `${kind}/%C4%B0NDEX.html`,
        `${kind}/%C4%B1NDEX.HTML`,
        `${kind}/%EF%BB%BFAB12CD`,
      ])
    : pick(next, [kind, kind, `${kind}/`, `${kind}/AB12CD`, `${kind}/AAA111`, `${kind}/ab12cd`]);
  const parts = [];
  const n = 1 + Math.floor(next() * (chance(next, 0.8) ? 1 : 3));
  for (let i = 0; i < n; i++) {
    const r = next();
    const key =
      r < 0.4 ? pick(next, CODE_KEYS) : r < 0.9 ? pick(next, WRAPPER_KEYS) : pick(next, OTHER_KEYS);
    parts.push(`${key}=${encodeValue(next, anyValue(next, kind))}`);
  }
  const fragment = chance(next, 0.05) ? '#' + pick(next, ['BBB222', '?code=BBB222']) : '';
  // A share of the links writes some unreserved characters of the path and
  // the query as escapes.
  const path = chance(next, 0.2) ? escapeUnreserved(next, plainPath, 0.2) : plainPath;
  const plainQuery = parts.join('&');
  const query = chance(next, 0.2) ? escapeUnreserved(next, plainQuery, 0.1) : plainQuery;
  return `https://realunit.app/${path}?${query}${fragment}`;
}

// R0 boundaries: `filler` repeated, padded with `A` (count 1) so the counted
// part reaches `target` exactly. `prefix` and `unit` are the counts of the
// text before the filler and of one filler, worked out by hand from the rule.
function fillTo(target, prefix, filler, unit) {
  const n = Math.floor((target - prefix) / unit);
  return 'A'.repeat(target - prefix - n * unit) + filler.repeat(n);
}

// Links whose count is 2047, 2048 or 2049: the outer link with characters a
// browser leaves (`|`, `\`, `^`, `[`, `{`) or has escaped (`'`, non-ASCII),
// with escapes of unreserved characters (counted after they are decoded),
// and a nested link whose `+` (1 outside) is a space (3 inside), under a
// wrapper and a code key, in both schemes and after one character that
// counts differently from a letter.
function sizeBoundaryLinks() {
  const outerFillers = [
    ['%27', 3],
    ['|', 3],
    ['%7C', 3],
    ['\\', 3],
    ['^', 3],
    ['[', 3],
    ['{', 3],
    ['%C3%A9', 6],
    ['%E2%82%AC', 9],
    // Escapes of unreserved characters count as the character after it.
    ['%41', 1],
    ['%7e', 1],
    ['%41%27', 4],
    ['%5F|', 4],
    // A stray `%` is written as `%25`, the escapes after it decode: `%2541`,
    // 3 + 1 + 1, and `%25z`, 3 + 1.
    ['%%34%31', 5],
    ['%z', 4],
  ];
  const links = [];
  for (const target of [2047, 2048, 2049]) {
    for (const kind of KINDS) {
      // `${kind}/AB12CD?x=`: the kind, 10 characters, then the filler.
      const prefix = kind.length + 10;
      for (const [filler, unit] of outerFillers) {
        links.push(`https://realunit.app/${kind}/AB12CD?x=${fillTo(target, prefix, filler, unit)}`);
      }
      // The kind, a code letter and the key written as escapes: same count.
      const escapedKind = '%' + kind.charCodeAt(0).toString(16) + kind.slice(1);
      links.push(
        `https://realunit.app/${escapedKind}/%41B12CD?%78=${fillTo(target, prefix, '%27', 3)}`,
      );
      for (const [key, start] of [
        ['u', 'https://realunit.app/'],
        ['code', 'https://www.realunit.app/'],
        ['link', 'realunit-wallet:'],
      ]) {
        const nested = encodeURIComponent(`${start}${kind}/AB12CD?x=`);
        links.push(
          `https://realunit.app/${kind}?${key}=${nested}${fillTo(target, prefix, '+', 3)}`,
        );
      }
      // One character before the spaces whose count inside differs from a
      // plain letter: é (6), € (9), `%zz` (3 + 1 + 1), `%27` (a valid escape,
      // 3) and `|` (3), each written as the outer link carries it.
      for (const [lead, count] of [
        ['%C3%A9', 6],
        ['%E2%82%AC', 9],
        ['%25zz', 5],
        ['%2527', 3],
        ['%7C', 3],
      ]) {
        const nested = encodeURIComponent(`https://realunit.app/${kind}/AB12CD?x=`);
        const tail = lead + fillTo(target, prefix + count, '+', 3);
        links.push(`https://realunit.app/${kind}?u=${nested}${tail}`);
      }
    }
  }
  return links;
}

// R2: an escaped tab, newline or carriage return (hex digits in either case)
// in the outer path, a key, a value, a nested link or after an `&` rejects;
// one that kind or fragment hides, and one escaped twice (`%2509`, which the
// nested reading decodes to the text `%09`), do not.
function escapedLineBreakLinks() {
  const links = [];
  for (const kind of KINDS) {
    for (const e of ['%09', '%0A', '%0D', '%0a', '%0d']) {
      const twice = '%25' + e.slice(1);
      links.push(
        `https://realunit.app/${kind}/AB12CD${e}`,
        `https://realunit.app/${kind}/${e}AB12CD`,
        `https://realunit.app/${kind}${e}/AB12CD`,
        `https://realunit.app/${kind}/AB12CD?x=${e}`,
        `https://realunit.app/${kind}?code=AB12CD${e}`,
        `https://realunit.app/${kind}?cod${e}e=AB12CD`,
        `https://realunit.app/${kind}/AB12CD?x=1&${e}`,
        `https://realunit.app/${kind}?u=https%3A%2F%2Frealunit.app%2F${kind}%2FAB12CD${e}`,
        `https://realunit.app/${kind}/AB12CD?x=${twice}`,
        `https://realunit.app/${kind}?u=https%3A%2F%2Frealunit.app%2F${kind}%2FAB12CD%3Fx%3D${twice}`,
        `https://realunit.app/${kind}/AB12CD?code=AB12CD#${e}`,
      );
    }
  }
  return links;
}

export function generateCorpus() {
  const next = random(SEED);
  const seen = new Set();
  const cases = [];
  const { parseLanding } = globalThis.RealUnitReferralLink;
  const add = (input) => {
    if (seen.has(input)) return;
    seen.add(input);
    const url = new URL(input);
    const raw = input.split('#')[0];
    // Keep only links a browser leaves as they are (see the header).
    if (url.origin + url.pathname + url.search !== raw) return;
    const r = parseLanding(url.pathname, url.search);
    cases.push({ input, kind: r.kind, status: r.status, code: r.code });
  };
  while (cases.length < TARGET) add(outerLink(next));
  sizeBoundaryLinks().forEach(add);
  escapedLineBreakLinks().forEach(add);
  return { version: 1, generator: GENERATOR, cases };
}

export function serializeCorpus(corpus) {
  return JSON.stringify(corpus, null, 2) + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  writeFileSync(resolve(CORPUS_PATH), serializeCorpus(generateCorpus()));
}
