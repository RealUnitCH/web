import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

// Importing the classic script runs it against the jsdom window and exposes the
// helpers + copy on window.RealUnitMerge without any side effects.
import '../public/js/lib/merge-core.js';

const core = window.RealUnitMerge;
const {
  SUPPORTED_LANGS,
  REASONS,
  I18N,
  resolveLang,
  isRealUnitHost,
  apiBase,
  hasOtp,
  buildPreviewUrl,
  buildConfirmUrl,
  buildRejectUrl,
  isOpenPreview,
  mapPreviewToState,
  mapConfirmToState,
  mapRejectToState,
  previewCopy,
  countKey,
} = core;

const OPEN = {
  status: 'Open',
  reason: 'Mail',
  addresses: ['0x12***1234'],
  accountMail: 'mast***@example.com',
};

const EXPIRED_MESSAGE = 'Merge request is expired';
const CHANGED_MESSAGE = 'Accounts changed since the merge request, please request the merge again';

function resolve(overrides) {
  return resolveLang({
    urlLang: null,
    navigatorLang: null,
    supported: SUPPORTED_LANGS,
    defaultLang: 'de',
    ...overrides,
  });
}

describe('resolveLang', () => {
  test('prefers a supported ?lang= over the browser language', () => {
    expect(resolve({ urlLang: 'en', navigatorLang: 'de-DE' })).toBe('en');
  });

  test('normalizes a region-tagged ?lang= (EN-us → en)', () => {
    expect(resolve({ urlLang: 'EN-us' })).toBe('en');
  });

  test('a present but unsupported ?lang= falls back to the default (browser not consulted)', () => {
    expect(resolve({ urlLang: 'pt', navigatorLang: 'en-US' })).toBe('de');
  });

  test('uses the browser language when there is no ?lang=', () => {
    expect(resolve({ navigatorLang: 'en-GB' })).toBe('en');
  });

  test('falls back to the explicit default for an unsupported browser language', () => {
    expect(resolve({ navigatorLang: 'fr-FR' })).toBe('de');
  });

  test('falls back to the default when both inputs are absent (null)', () => {
    expect(resolve({ urlLang: null, navigatorLang: null })).toBe('de');
  });

  test('treats a non-string value as absent', () => {
    expect(resolve({ urlLang: 123, navigatorLang: undefined })).toBe('de');
  });
});

describe('isRealUnitHost', () => {
  test('true for the production and dev hosts', () => {
    expect(isRealUnitHost('realunit.app')).toBe(true);
    expect(isRealUnitHost('www.realunit.app')).toBe(true);
    expect(isRealUnitHost('dev.realunit.app')).toBe(true);
  });

  test('false for any other host', () => {
    expect(isRealUnitHost('localhost')).toBe(false);
    expect(isRealUnitHost('127.0.0.1')).toBe(false);
  });
});

describe('apiBase', () => {
  test('production hosts map to the production API', () => {
    expect(apiBase({ host: 'realunit.app' })).toBe('https://api.dfx.swiss');
    expect(apiBase({ host: 'www.realunit.app' })).toBe('https://api.dfx.swiss');
  });

  test('the dev host maps to the dev API', () => {
    expect(apiBase({ host: 'dev.realunit.app' })).toBe('https://dev.api.dfx.swiss');
  });

  test('an unknown host uses an explicit ?api= override when present', () => {
    expect(apiBase({ host: 'localhost', paramApi: 'https://api.example.test' })).toBe(
      'https://api.example.test',
    );
  });

  test('an unknown host without an override falls back to the dev API', () => {
    expect(apiBase({ host: 'localhost', paramApi: null })).toBe('https://dev.api.dfx.swiss');
  });
});

describe('preview switches only on a local host', () => {
  const OVERRIDE = 'https://api.example.test';

  test('a Pages alias, a preview alias and a trailing-dot host take no ?api= and no ?mock=', () => {
    expect(apiBase({ host: 'realunit-web.pages.dev', paramApi: OVERRIDE })).toBe(
      'https://dev.api.dfx.swiss',
    );
    expect(apiBase({ host: 'abc123.realunit-web.pages.dev', paramApi: OVERRIDE })).toBe(
      'https://dev.api.dfx.swiss',
    );
    expect(apiBase({ host: 'realunit.app.', paramApi: OVERRIDE })).toBe('https://api.dfx.swiss');
    expect(apiBase({ host: 'www.realunit.app.' })).toBe('https://api.dfx.swiss');
    expect(apiBase({ host: 'dev.realunit.app.', paramApi: OVERRIDE })).toBe(
      'https://dev.api.dfx.swiss',
    );
    expect(isRealUnitHost('realunit.app.')).toBe(true);
    for (const host of [
      'realunit-web.pages.dev',
      'abc123.realunit-web.pages.dev',
      'realunit.app.',
      'localhost.example',
      undefined,
    ]) {
      expect([host, core.isLocalPreviewHost(host)]).toEqual([host, false]);
    }
  });

  test('the local dev hosts keep both switches', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]']) {
      expect([host, core.isLocalPreviewHost(host)]).toEqual([host, true]);
      expect(apiBase({ host, paramApi: OVERRIDE })).toBe(OVERRIDE);
    }
  });
});

describe('hasOtp', () => {
  test('true for a non-empty string', () => {
    expect(hasOtp('abc')).toBe(true);
  });

  test('false for empty, null, undefined, or non-string', () => {
    expect(hasOtp('')).toBe(false);
    expect(hasOtp(null)).toBe(false);
    expect(hasOtp(undefined)).toBe(false);
    expect(hasOtp(123)).toBe(false);
  });
});

describe('endpoint URLs', () => {
  test('the preview URL carries the encoded code in the query string', () => {
    expect(buildPreviewUrl('https://dev.api.dfx.swiss', 'x y')).toBe(
      'https://dev.api.dfx.swiss/v1/auth/merge?code=x%20y',
    );
    expect(buildPreviewUrl('https://x', 'a/b')).toContain('code=a%2Fb');
    expect(buildPreviewUrl('https://x', 'ü')).toContain('code=%C3%BC');
  });

  test('confirm and reject are fixed paths (the code goes in the body)', () => {
    expect(buildConfirmUrl('https://dev.api.dfx.swiss')).toBe(
      'https://dev.api.dfx.swiss/v1/auth/merge/confirm',
    );
    expect(buildRejectUrl('https://dev.api.dfx.swiss')).toBe(
      'https://dev.api.dfx.swiss/v1/auth/merge/reject',
    );
  });
});

describe('isOpenPreview', () => {
  test('true for an open request with string addresses, with or without a mail', () => {
    expect(isOpenPreview(OPEN)).toBe(true);
    expect(isOpenPreview({ status: 'Open', addresses: ['a', 'b'] })).toBe(true);
  });

  test('false for a missing body, another status, or no address list', () => {
    expect(isOpenPreview(null)).toBe(false);
    expect(isOpenPreview({ ...OPEN, status: 'Completed' })).toBe(false);
    expect(isOpenPreview({ status: 'Open' })).toBe(false);
    expect(isOpenPreview({ status: 'Open', addresses: 'a' })).toBe(false);
  });

  test('false for an empty list, a non-string address, or a non-string mail', () => {
    expect(isOpenPreview({ status: 'Open', addresses: [] })).toBe(false);
    expect(isOpenPreview({ status: 'Open', addresses: ['a', 1] })).toBe(false);
    expect(isOpenPreview({ ...OPEN, accountMail: 5 })).toBe(false);
  });
});

describe('mapPreviewToState', () => {
  test('an open request maps to preview', () => {
    expect(mapPreviewToState(200, OPEN)).toBe('preview');
  });

  test('the final statuses map to their end states', () => {
    expect(mapPreviewToState(200, { status: 'Completed' })).toBe('already-completed');
    expect(mapPreviewToState(200, { status: 'Rejected' })).toBe('rejected');
    expect(mapPreviewToState(200, { status: 'Expired' })).toBe('expired');
  });

  test('404 (unknown code) maps to invalid', () => {
    expect(mapPreviewToState(404, {})).toBe('invalid');
  });

  test('a malformed or unknown 2xx answer maps to unavailable', () => {
    expect(mapPreviewToState(200, null)).toBe('unavailable');
    expect(mapPreviewToState(200, {})).toBe('unavailable');
    expect(mapPreviewToState(200, { status: 'Open', addresses: [] })).toBe('unavailable');
    expect(mapPreviewToState(200, { status: 'Pending' })).toBe('unavailable');
  });

  test('5xx, 429, 400 and other codes map to unavailable', () => {
    expect(mapPreviewToState(500, {})).toBe('unavailable');
    expect(mapPreviewToState(503, OPEN)).toBe('unavailable');
    expect(mapPreviewToState(429, {})).toBe('unavailable');
    expect(mapPreviewToState(400, {})).toBe('unavailable');
  });
});

describe('mapConfirmToState', () => {
  test('201 with a kycHash maps to confirmed (accessToken optional)', () => {
    expect(mapConfirmToState(201, { kycHash: 'h' })).toBe('confirmed');
    expect(mapConfirmToState(201, { kycHash: 'h', accessToken: 't' })).toBe('confirmed');
  });

  test('2xx without a kycHash still means merged', () => {
    expect(mapConfirmToState(201, {})).toBe('confirmed');
    expect(mapConfirmToState(200, null)).toBe('confirmed');
  });

  test('404 maps to invalid and 409 to used', () => {
    expect(mapConfirmToState(404, {})).toBe('invalid');
    expect(mapConfirmToState(409, { message: 'Merge request already used' })).toBe('used');
  });

  test('400 expired maps to expired, 400 accounts changed maps to changed', () => {
    expect(mapConfirmToState(400, { message: EXPIRED_MESSAGE })).toBe('expired');
    expect(mapConfirmToState(400, { message: CHANGED_MESSAGE })).toBe('changed');
  });

  test('any other 400 from the merge maps to failed (request stays usable)', () => {
    expect(mapConfirmToState(400, { message: 'Something else' })).toBe('failed');
    expect(mapConfirmToState(400, { message: ['a', 'b'] })).toBe('failed');
    expect(mapConfirmToState(400, null)).toBe('failed');
  });

  test('5xx, 429 and other codes map to retry', () => {
    expect(mapConfirmToState(500, {})).toBe('retry');
    expect(mapConfirmToState(503, {})).toBe('retry');
    expect(mapConfirmToState(429, {})).toBe('retry');
    expect(mapConfirmToState(401, {})).toBe('retry');
  });
});

describe('mapRejectToState', () => {
  test('201 with an empty body maps to rejected', () => {
    expect(mapRejectToState(201, {})).toBe('rejected');
    expect(mapRejectToState(200, null)).toBe('rejected');
  });

  test('404, 409 and an expired 400 end the page', () => {
    expect(mapRejectToState(404, {})).toBe('invalid');
    expect(mapRejectToState(409, { message: 'Merge request already used' })).toBe('used');
    expect(mapRejectToState(400, { message: EXPIRED_MESSAGE })).toBe('expired');
  });

  test('another 400 maps to failed and 5xx to retry', () => {
    expect(mapRejectToState(400, { message: 'x' })).toBe('failed');
    expect(mapRejectToState(502, {})).toBe('retry');
  });
});

describe('previewCopy', () => {
  test('one address with a mail names the masked mail', () => {
    const copy = previewCopy(I18N.de, OPEN);
    expect(copy.intro).toBe('Diese Wallet-Adresse wird dem Konto mast***@example.com hinzugefügt:');
    expect(copy.addresses).toEqual(['0x12***1234']);
    expect(copy.outro).toBe(
      'Danach gehören die Adresse und das Konto zu einem gemeinsamen Konto. Wenn Sie diese Anfrage nicht kennen, lehnen Sie sie ab.',
    );
    expect(copy.reason).toBe(I18N.de['preview.reason.Mail']);
  });

  test('several addresses use the plural intro and outro', () => {
    const copy = previewCopy(I18N.en, { ...OPEN, addresses: ['a', 'b'] });
    expect(copy.intro).toBe(
      'These wallet addresses will be added to the account mast***@example.com:',
    );
    expect(copy.outro).toBe(
      'Afterwards the addresses and the account belong to one account. If you don’t recognise this request, reject it.',
    );
    expect(copy.addresses).toEqual(['a', 'b']);
  });

  test('$ sequences in the mail are inserted literally', () => {
    const copy = previewCopy(I18N.en, { ...OPEN, accountMail: "a$&b$'c$$d" });
    expect(copy.intro).toBe("This wallet address will be added to the account a$&b$'c$$d:");
  });

  test('without a mail (missing or empty) the line names "your existing account"', () => {
    expect(previewCopy(I18N.de, { status: 'Open', addresses: ['a'] }).intro).toBe(
      I18N.de['preview.intro.one'],
    );
    expect(
      previewCopy(I18N.en, { status: 'Open', addresses: ['a', 'b'], accountMail: '' }).intro,
    ).toBe(I18N.en['preview.intro.many']);
  });

  test('every known reason has a sentence; an unknown reason has none', () => {
    for (const reason of REASONS) {
      expect(previewCopy(I18N.de, { ...OPEN, reason }).reason).toBe(
        I18N.de['preview.reason.' + reason],
      );
    }
    expect(previewCopy(I18N.de, { ...OPEN, reason: 'Other' }).reason).toBe('');
    expect(previewCopy(I18N.de, { status: 'Open', addresses: ['a'] }).reason).toBe('');
  });

  test('the address list is a copy, not the answer itself', () => {
    const body = { ...OPEN, addresses: ['a'] };
    previewCopy(I18N.de, body).addresses.push('b');
    expect(body.addresses).toEqual(['a']);
  });
});

describe('countKey', () => {
  test('several addresses pick the plural variant where one exists', () => {
    expect(countKey(I18N.de, 'confirmed.title', 2)).toBe('confirmed.title.many');
    expect(I18N.de[countKey(I18N.de, 'confirmed.title', 3)]).toBe('Adressen hinzugefügt');
    expect(I18N.en[countKey(I18N.en, 'action.failed.add', 2)]).toBe(
      'The addresses could not be added. Please try again or contact support.',
    );
  });

  test('one address, or no preview seen (0), keeps the singular key', () => {
    expect(countKey(I18N.de, 'confirmed.title', 1)).toBe('confirmed.title');
    expect(countKey(I18N.de, 'confirmed.title', 0)).toBe('confirmed.title');
  });

  test('a key without a plural variant stays as it is', () => {
    expect(countKey(I18N.de, 'confirmed.cta', 2)).toBe('confirmed.cta');
    expect(countKey(I18N.de, 'action.failed.reject', 2)).toBe('action.failed.reject');
  });
});

describe('i18n copy', () => {
  test('glue and core are loaded with the same version', () => {
    const html = readFileSync('public/account-merge/index.html', 'utf8');
    const core = html.match(/src="\/js\/lib\/merge-core\.js\?v=([^"]+)"/);
    const glue = html.match(/src="\/account-merge\/merge\.js\?v=([^"]+)"/);
    expect(core).not.toBeNull();
    expect(glue).not.toBeNull();
    expect(glue[1]).toBe(core[1]);
  });

  test('de and en carry the exact same keys', () => {
    expect(Object.keys(I18N.en).sort()).toEqual(Object.keys(I18N.de).sort());
  });

  test('the two buttons read "Adresse hinzufügen" / "Adresse ablehnen" in German', () => {
    expect(I18N.de['preview.add']).toBe('Adresse hinzufügen');
    expect(I18N.de['preview.reject']).toBe('Adresse ablehnen');
  });

  test('every data-i18n* key used in the merge page exists in both languages', () => {
    const html = readFileSync('public/account-merge/index.html', 'utf8');
    const keys = new Set();
    for (const match of html.matchAll(/data-i18n(?:-alt|-aria)?=["']([^"']+)["']/g)) {
      keys.add(match[1]);
    }
    expect(keys.size).toBeGreaterThan(0);
    for (const key of keys) {
      expect(I18N.de).toHaveProperty([key]);
      expect(I18N.en).toHaveProperty([key]);
    }
  });

  test('every page state has its own section in the merge page', () => {
    const html = readFileSync('public/account-merge/index.html', 'utf8');
    for (const state of [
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
    ]) {
      expect(html).toContain(`id="state-${state}"`);
    }
  });
});
