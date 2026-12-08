import { describe, expect, test } from 'vitest';
import '../public/js/lib/referral-link.js';

// The shared cases of the rule run in test/referral-link-vectors.test.mjs.
// These cover the corners of this implementation the shared cases do not name.
const { parseLanding, foldCode, MAX_LINK_LENGTH } = globalThis.RealUnitReferralLink;

const code = (kind, value) => ({ kind, status: 'code', code: value });
const none = (kind) => ({ kind, status: 'none', code: null });
const rejected = (kind) => ({ kind, status: 'rejected', code: null });

describe('referral link module', () => {
  test('is exposed on the global the page and the edge read', () => {
    expect(globalThis.RealUnitReferralLink.VERSION).toBe(1);
    expect(MAX_LINK_LENGTH).toBe(2048);
  });

  test('folds ASCII letters only', () => {
    expect(foldCode('ab-1_c')).toBe('AB-1_C');
    // A dotless i upper-cases to I in JavaScript; the rule does not fold it.
    expect(foldCode('ınvite1')).toBeNull();
    expect(foldCode('-AB')).toBeNull();
  });

  test('a missing path or query reads as empty', () => {
    expect(parseLanding(undefined, undefined)).toEqual(none(null));
    expect(parseLanding('/invite/AB12CD', null)).toEqual(code('invite', 'AB12CD'));
  });

  test('a landing address longer than the limit is rejected', () => {
    const padding = 'x'.repeat(MAX_LINK_LENGTH);
    expect(parseLanding('/invite/AB12CD', '?utm_source=' + padding)).toEqual(rejected('invite'));
    expect(parseLanding('/pay', '?utm_source=' + padding)).toEqual(none(null));
  });

  test('a query part without a value or with an undecodable key is skipped', () => {
    expect(parseLanding('/invite', '?code&code=AB12CD')).toEqual(code('invite', 'AB12CD'));
    expect(parseLanding('/invite', '?%FF=1&code=AB12CD')).toEqual(code('invite', 'AB12CD'));
    expect(parseLanding('/invite', '?co%64e=AB12CD')).toEqual(code('invite', 'AB12CD'));
  });

  test('the app scheme counts as a RealUnit link in both forms', () => {
    expect(parseLanding('/invite', '?code=realunit-wallet%3Ainvite%2FAB12CD')).toEqual(
      code('invite', 'AB12CD'),
    );
    expect(parseLanding('/promo', '?u=realunit-wallet%3A%2F%2Fpromo%3Fcode%3DEVT12')).toEqual(
      code('promo', 'EVT12'),
    );
  });

  test('an http value that is no URL is no link', () => {
    expect(parseLanding('/invite', '?code=http%3A%2F%2F')).toEqual(rejected('invite'));
    expect(parseLanding('/invite', '?u=http%3A%2F%2F')).toEqual(none('invite'));
  });

  test('a nested link is read literally, never by a URL parser', () => {
    // The host is the text up to the first `/`, `?`, `#` or the end, compared
    // exactly (ASCII letters in any case); anything else is foreign.
    expect(parseLanding('/invite', '?u=http%3A%2F%2F%5B')).toEqual(none('invite'));
    expect(parseLanding('/invite', '?u=' + encodeURIComponent('https://realunit.app'))).toEqual(
      none('invite'),
    );
    expect(parseLanding('/invite', '?code=' + encodeURIComponent('https://realunit.app'))).toEqual(
      rejected('invite'),
    );
    expect(
      parseLanding(
        '/invite',
        '?code=' + encodeURIComponent('hTtP://Dev.RealUnit.App/invite/ab12cd'),
      ),
    ).toEqual(code('invite', 'AB12CD'));
    // Only ASCII letters fold: a host that differs outside ASCII is foreign.
    expect(
      parseLanding('/invite', '?code=' + encodeURIComponent('https://realunit.appK/invite/AB12CD')),
    ).toEqual(rejected('invite'));
    // A first path element that is not exactly invite or promo is foreign.
    expect(parseLanding('/invite', '?u=realunit-wallet%3A%2F%2Finv%2525ite')).toEqual(
      none('invite'),
    );
    // One leading `/` after the optional `//` of the app scheme is removed.
    expect(
      parseLanding('/invite', '?code=' + encodeURIComponent('realunit-wallet:///invite/AB12CD')),
    ).toEqual(code('invite', 'AB12CD'));
    expect(
      parseLanding('/invite', '?code=' + encodeURIComponent('REALUNIT-WALLET:/invite?code=AB12CD')),
    ).toEqual(code('invite', 'AB12CD'));
  });

  test('a fragment ends a nested link, also before its `?`', () => {
    const nested = (link) => '?code=' + encodeURIComponent(link);
    expect(
      parseLanding('/invite', nested('https://realunit.app/invite/AB12CD#x?code=ZZZ999')),
    ).toEqual(code('invite', 'AB12CD'));
    expect(
      parseLanding('/invite', nested('https://realunit.app/invite?code=AB12CD#&code=ZZZ999')),
    ).toEqual(code('invite', 'AB12CD'));
    expect(parseLanding('/invite', nested('https://realunit.app#/invite/AB12CD'))).toEqual(
      rejected('invite'),
    );
  });

  test('a nested query keeps its text as it is', () => {
    // A leading `?` is part of the first key; a value under a code key is not
    // cut at a `#`.
    expect(parseLanding('/invite', '?u=' + encodeURIComponent('?code=AB12CD&code=AB12CD'))).toEqual(
      code('invite', 'AB12CD'),
    );
    expect(parseLanding('/invite', '?u=' + encodeURIComponent('code=AB12CD#x'))).toEqual(
      rejected('invite'),
    );
    // Text with another scheme is a nested query once it holds `=`.
    expect(parseLanding('/invite', '?u=' + encodeURIComponent('mailto:a&code=AB12CD'))).toEqual(
      code('invite', 'AB12CD'),
    );
    expect(parseLanding('/invite', '?u=' + encodeURIComponent('mailto:a?code=AB12CD'))).toEqual(
      none('invite'),
    );
  });

  test('inside a nested link a campaign name is ignored and a non-code is rejected', () => {
    const inner = (query) =>
      '?u=' + encodeURIComponent('https://realunit.app/invite/AB12CD' + query);
    expect(parseLanding('/invite', inner('?utm_content=spring'))).toEqual(code('invite', 'AB12CD'));
    expect(parseLanding('/invite', inner('?code=AB-12!'))).toEqual(rejected('invite'));
    expect(parseLanding('/invite', inner('?referrer=invite%3DAB12CD'))).toEqual(rejected('invite'));
    // The root has no kind: the nested link is foreign, so a wrapper ignores it.
    expect(parseLanding('/invite', '?u=' + encodeURIComponent('https://realunit.app/'))).toEqual(
      none('invite'),
    );
    // Nothing nests further: a link value under a code key of a nested query.
    expect(
      parseLanding(
        '/invite',
        '?u=' +
          encodeURIComponent('code=' + encodeURIComponent('https://realunit.app/invite/AB12CD')),
      ),
    ).toEqual(rejected('invite'));
  });

  test('`//` after the kind rejects, also in a nested link', () => {
    expect(parseLanding('/invite//', '')).toEqual(rejected('invite'));
    expect(parseLanding('/promo//EVT12/', '')).toEqual(rejected('promo'));
    expect(
      parseLanding('/invite', '?u=' + encodeURIComponent('https://realunit.app/invite//')),
    ).toEqual(rejected('invite'));
  });

  test('only a lower-case kind is a referral link, also in a nested link', () => {
    expect(parseLanding('/Invite/AB12CD', '')).toEqual(none(null));
    expect(parseLanding('/PROMO', '?promo=EVT12')).toEqual(none(null));
    expect(
      parseLanding('/invite', '?code=' + encodeURIComponent('https://realunit.app/INVITE/AB12CD')),
    ).toEqual(rejected('invite'));
    expect(
      parseLanding('/invite', '?code=' + encodeURIComponent('realunit-wallet://Invite/AB12CD')),
    ).toEqual(rejected('invite'));
  });

  test('the size limit counts from the kind to the end of the query', () => {
    const query = (n) => '?x=' + 'A'.repeat(n);
    // 'invite/AB12CD' (13) + '?x=' (3) + n characters
    expect(parseLanding('/invite/AB12CD', query(2048 - 13 - 3))).toEqual(code('invite', 'AB12CD'));
    expect(parseLanding('/invite/AB12CD', query(2048 - 13 - 3 + 1))).toEqual(rejected('invite'));
  });

  test('a codeless nested link under a wrapper key is ignored', () => {
    expect(
      parseLanding('/invite', '?u=' + encodeURIComponent('https://realunit.app/invite')),
    ).toEqual(none('invite'));
  });
});
