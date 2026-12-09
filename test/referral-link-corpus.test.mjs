import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  CORPUS_PATH,
  GENERATOR,
  generateCorpus,
  serializeCorpus,
} from '../scripts/referral-link-corpus.mjs';
import '../public/js/lib/invite-core.js';
import { parseLandingFromUrl, shouldRewriteItunesBanner } from '../functions/lib/itunes-banner.js';

// The differential corpus the app runs against its own parser of the rule
// (parseLanding; see the header of the generator for what it pins).
// It is regenerated here from the generator and the current referral-link.js,
// so a change to either that is not committed to the file fails, and the hash
// pins the copy the app compares with.
const CORPUS_SHA256 = 'fa2a93c47dc03c1f5d3ff46bd5bdf1b3b7812a255ac1fd549e3a4da5bbf0263e';
const raw = readFileSync(resolve(CORPUS_PATH));

describe('referral link corpus', () => {
  test('the committed corpus is what the generator and the rule give today', () => {
    expect(serializeCorpus(generateCorpus())).toBe(raw.toString('utf8'));
  });

  test('the corpus is the pinned copy', () => {
    expect(createHash('sha256').update(raw).digest('hex')).toBe(CORPUS_SHA256);
  });

  test('the corpus is large, distinct and reaches every result', () => {
    const corpus = JSON.parse(raw.toString('utf8'));
    expect(corpus.version).toBe(1);
    expect(corpus.generator).toBe(GENERATOR);
    expect(corpus.cases.length).toBeGreaterThanOrEqual(1500);
    expect(new Set(corpus.cases.map((c) => c.input)).size).toBe(corpus.cases.length);
    const statuses = new Set(corpus.cases.map((c) => `${c.kind}:${c.status}`));
    for (const kind of ['invite', 'promo']) {
      for (const status of ['code', 'none', 'rejected'])
        expect(statuses).toContain(`${kind}:${status}`);
    }
  });

  // The corpus pins the parser. Where its outer path writes the kind as an
  // escape, the website serves no landing: the edge leaves the path alone and
  // neither the edge nor the page reads a code from it.
  test('an outer path that is no literal landing gets no landing on the website', () => {
    const corpus = JSON.parse(raw.toString('utf8'));
    const notServed = corpus.cases.filter(
      (c) => !window.RealUnitReferralLink.servedLandingKind(new URL(c.input).pathname),
    );
    expect(notServed.length).toBeGreaterThan(0);
    expect(notServed.some((c) => c.status === 'code')).toBe(true);
    for (const c of notServed) {
      const url = new URL(c.input);
      expect(shouldRewriteItunesBanner(url.pathname)).toBe(false);
      expect(parseLandingFromUrl(c.input)).toBeNull();
      expect(window.RealUnitInvite.parseCodeFromLocation(url.pathname, url.search)).toEqual({
        kind: null,
        status: 'none',
        code: null,
      });
    }
  });
});
