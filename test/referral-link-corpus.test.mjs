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

// The differential corpus the app runs against its own reading of the rule.
// It is regenerated here from the generator and the current referral-link.js,
// so a change to either that is not committed to the file fails, and the hash
// pins the copy the app compares with.
const CORPUS_SHA256 = '29ad91145f48830cb5b1650f5291621100bbbaab6212beb309abacf23a62ae6f';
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
});
