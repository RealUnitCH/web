import { expect, test } from '@playwright/test';
import { forcePlatform } from './helpers.mjs';

const CONFIRM_ENDPOINT = '**/v1/realunit/confirm-aktionariat**';

// Fulfil the confirm endpoint with a fixed status/body so the fetch → mapResult →
// render path runs deterministically without a live API call.
async function routeConfirm(page, { status = 200, body = {} } = {}) {
  await page.route(CONFIRM_ENDPOINT, (route) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }),
  );
}

test.describe('platform detection', () => {
  test('a desktop visitor gets no data-platform attribute', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop-only');
    await page.goto('/');
    expect(await page.locator('html').getAttribute('data-platform')).toBeNull();
  });

  test('the iPhone device is detected as iOS', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-safari', 'phone-only');
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-platform', 'ios');
  });

  for (const platform of ['ios', 'android']) {
    test(`a forced ${platform} user-agent sets html[data-platform="${platform}"]`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop-chromium', 'runs once on desktop');
      await forcePlatform(page, platform);
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('data-platform', platform);
    });
  }

  test('the landing page links to the App Store, Play Store and the APK release', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'content check, once');
    await page.goto('/');
    await expect(page.locator('a[data-store="apple"]')).toHaveAttribute(
      'href',
      /apps\.apple\.com\/.*id6759720010/,
    );
    await expect(page.locator('a[data-store="play"]')).toHaveAttribute(
      'href',
      /play\.google\.com\/.*id=swiss\.realunit\.app/,
    );
    await expect(page.locator('a[data-store="apk"]')).toHaveAttribute(
      'href',
      /github\.com\/RealUnitCH\/app\/releases\/latest/,
    );
  });
});

test.describe('confirm-aktionariat flow', () => {
  // The confirmation logic is device-agnostic; run it once on desktop.
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop-only confirm-flow checks');
  });

  test('a link without params shows the invalid state and makes no confirm request', async ({
    page,
  }) => {
    const confirmCalls = [];
    await page.route(CONFIRM_ENDPOINT, (route) => {
      confirmCalls.push(route.request().url());
      route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.goto('/confirm-aktionariat/');
    await expect(page.locator('#state-invalid')).toBeVisible();
    await expect(page.locator('#state-loading')).toBeHidden();
    expect(confirmCalls).toEqual([]);
  });

  test('loading a valid link sends no confirm request and shows what it would confirm', async ({
    page,
  }) => {
    const confirmCalls = [];
    await page.route(CONFIRM_ENDPOINT, (route) => {
      confirmCalls.push(route.request().url());
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"status":"confirmed"}',
      });
    });
    await page.goto('/confirm-aktionariat/?email=a%40b.ch&code=C&user=U', {
      waitUntil: 'networkidle',
    });
    await page.waitForTimeout(1000);
    expect(confirmCalls).toEqual([]);
    await expect(page.locator('#state-ready')).toBeVisible();
    await expect(page.locator('#ready-email')).toHaveText('a@b.ch');
    await expect(page.locator('#confirm')).toHaveText('Jetzt bestätigen');
  });

  test('the click on the button sends exactly one confirm request', async ({ page }) => {
    const confirmCalls = [];
    await page.route(CONFIRM_ENDPOINT, (route) => {
      confirmCalls.push(route.request().url());
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"status":"confirmed"}',
      });
    });
    await page.goto('/confirm-aktionariat/?email=a%40b.ch&code=C&user=U');
    await expect(page.locator('#state-ready')).toBeVisible();
    // Two clicks in the same task: the second one arrives before the page has
    // hidden the button, so only the in-flight guard can stop a second request.
    await page.locator('#confirm').evaluate((button) => {
      button.click();
      button.click();
    });
    await expect(page.locator('#state-confirmed')).toBeVisible();
    await page.waitForTimeout(500);
    expect(confirmCalls).toHaveLength(1);
    expect(confirmCalls[0]).toContain('email=a%40b.ch');
  });

  for (const state of ['confirmed', 'invalid', 'no-registration', 'unavailable']) {
    test(`?mock=${state} renders the ${state} state`, async ({ page }) => {
      await page.goto(`/confirm-aktionariat/?mock=${state}`);
      await expect(page.locator(`#state-${state}`)).toBeVisible();
    });
  }

  test('a valid link confirmed by the API shows the confirmed state and calls the DEV base', async ({
    page,
  }) => {
    let requestedUrl = null;
    await page.route(CONFIRM_ENDPOINT, (route) => {
      requestedUrl = route.request().url();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'confirmed' }),
      });
    });
    await page.goto('/confirm-aktionariat/?email=a%40b.ch&code=CODE1&user=U1');
    await page.locator('#confirm').click();
    await expect(page.locator('#state-confirmed')).toBeVisible();
    expect(requestedUrl).toContain('https://dev.api.dfx.swiss/v1/realunit/confirm-aktionariat');
    expect(requestedUrl).toContain('email=a%40b.ch');
    expect(requestedUrl).toContain('code=CODE1');
    expect(requestedUrl).toContain('user=U1');
  });

  test('the confirm GET lower-cases a mixed-case email but keeps code/user case-sensitive', async ({
    page,
  }) => {
    let requestedUrl = null;
    await page.route(CONFIRM_ENDPOINT, (route) => {
      requestedUrl = route.request().url();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'confirmed' }),
      });
    });
    await page.goto('/confirm-aktionariat/?email=Mixed.Case%40Example.COM&code=CoDe1&user=Uu1');
    await page.locator('#confirm').click();
    await expect(page.locator('#state-confirmed')).toBeVisible();
    expect(requestedUrl).toContain('email=mixed.case%40example.com');
    expect(requestedUrl).not.toContain('Example.COM');
    expect(requestedUrl).toContain('code=CoDe1');
    expect(requestedUrl).toContain('user=Uu1');
  });

  test('the confirm GET forwards extra mail-link params to the API but strips the web-only api knob', async ({
    page,
  }) => {
    let requestedUrl = null;
    await page.route(CONFIRM_ENDPOINT, (route) => {
      requestedUrl = route.request().url();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'confirmed' }),
      });
    });
    // The link carries an extra param the API must audit (address) alongside the web's own control knob (api),
    // which selects the API base but must not itself be forwarded as a query param.
    await page.goto(
      '/confirm-aktionariat/?email=a%40b.ch&code=C&user=U&address=0xAbC123&api=https%3A%2F%2Fapi.example.test',
    );
    await page.locator('#confirm').click();
    await expect(page.locator('#state-confirmed')).toBeVisible();
    // the extra mail-link param reaches the chosen API base...
    expect(requestedUrl).toContain('https://api.example.test/v1/realunit/confirm-aktionariat');
    expect(requestedUrl).toContain('address=0xAbC123');
    // ...while the web-only api knob is not forwarded as a query param.
    expect(requestedUrl).not.toContain('api=');
  });

  test('a duplicated modelled key forwards the validated first occurrence, not the last', async ({
    page,
  }) => {
    let requestedUrl = null;
    await page.route(CONFIRM_ENDPOINT, (route) => {
      requestedUrl = route.request().url();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'confirmed' }),
      });
    });
    // A crafted link repeats email with a second value. hasRequiredParams gates on the
    // first occurrence (first@x.ch), so the forwarded confirm call must carry that same
    // first value (lowercased) and never the trailing second@y.ch — while genuine extra
    // params (address) still pass through verbatim.
    await page.goto(
      '/confirm-aktionariat/?email=first%40x.ch&code=C&user=U&address=0xAbC&email=second%40y.ch',
    );
    await page.locator('#confirm').click();
    await expect(page.locator('#state-confirmed')).toBeVisible();
    expect(requestedUrl).toContain('email=first%40x.ch');
    expect(requestedUrl).not.toContain('second');
    expect(requestedUrl).toContain('address=0xAbC');
  });

  test('a 200 response with the invalid status shows the invalid state', async ({ page }) => {
    await routeConfirm(page, { status: 200, body: { status: 'invalid' } });
    await page.goto('/confirm-aktionariat/?email=a%40b.ch&code=C&user=U');
    await page.locator('#confirm').click();
    await expect(page.locator('#state-invalid')).toBeVisible();
  });

  test('a 200 response with the confirmed_no_registration status shows the no-registration state', async ({
    page,
  }) => {
    await routeConfirm(page, { status: 200, body: { status: 'confirmed_no_registration' } });
    await page.goto('/confirm-aktionariat/?email=a%40b.ch&code=C&user=U');
    await page.locator('#confirm').click();
    await expect(page.locator('#state-no-registration')).toBeVisible();
  });

  test('a non-2xx API response shows the unavailable state', async ({ page }) => {
    await routeConfirm(page, { status: 500, body: {} });
    await page.goto('/confirm-aktionariat/?email=a%40b.ch&code=C&user=U');
    await page.locator('#confirm').click();
    await expect(page.locator('#state-unavailable')).toBeVisible();
  });

  test('a 200 response with an unrecognized status shows the unavailable state', async ({
    page,
  }) => {
    await routeConfirm(page, { status: 200, body: { status: 'weird' } });
    await page.goto('/confirm-aktionariat/?email=a%40b.ch&code=C&user=U');
    await page.locator('#confirm').click();
    await expect(page.locator('#state-unavailable')).toBeVisible();
  });

  test('a network error shows the unavailable state', async ({ page }) => {
    await page.route(CONFIRM_ENDPOINT, (route) => route.abort());
    await page.goto('/confirm-aktionariat/?email=a%40b.ch&code=C&user=U');
    await page.locator('#confirm').click();
    await expect(page.locator('#state-unavailable')).toBeVisible();
  });

  test('the retry button re-runs the confirmation', async ({ page }) => {
    let calls = 0;
    await page.route(CONFIRM_ENDPOINT, (route) => {
      calls += 1;
      const ok = calls > 1; // first attempt fails, the retry succeeds
      route.fulfill({
        status: ok ? 200 : 500,
        contentType: 'application/json',
        body: JSON.stringify(ok ? { status: 'confirmed' } : {}),
      });
    });
    await page.goto('/confirm-aktionariat/?email=a%40b.ch&code=C&user=U');
    await page.locator('#confirm').click();
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await page.locator('#retry').click();
    await expect(page.locator('#state-confirmed')).toBeVisible();
    expect(calls).toBe(2);
  });

  test('?lang=en renders English copy and sets <html lang="en">', async ({ page }) => {
    await page.goto('/confirm-aktionariat/?mock=invalid&lang=en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const expected = await page.evaluate(() => window.RealUnitConfirm.I18N.en['invalid.title']);
    await expect(page.locator('#state-invalid h1')).toHaveText(expected);
  });

  test('an ?api= override sends the confirmation to that API base', async ({ page }) => {
    let requestedUrl = null;
    await page.route(CONFIRM_ENDPOINT, (route) => {
      requestedUrl = route.request().url();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'confirmed' }),
      });
    });
    await page.goto(
      '/confirm-aktionariat/?email=a%40b.ch&code=C&user=U&api=https%3A%2F%2Fapi.example.test',
    );
    await page.locator('#confirm').click();
    await expect(page.locator('#state-confirmed')).toBeVisible();
    expect(requestedUrl).toContain('https://api.example.test/v1/realunit/confirm-aktionariat');
  });
});

// Every DFX auth call the merge page could make (preview, confirm, reject and
// the legacy mail-confirm route) goes through this one route, so a test can
// assert exactly which calls were made.
const MERGE_AUTH_ENDPOINT = '**/v1/auth/**';

const OPEN_PREVIEW = {
  status: 'Open',
  reason: 'Mail',
  addresses: ['0x12***1234'],
  accountMail: 'mast***@example.com',
};
const EXPIRED_MESSAGE = 'Merge request is expired';
const CHANGED_MESSAGE = 'Accounts changed since the merge request, please request the merge again';

// Answer the merge API from fixed answers and record every call. An answer is
// { status, body } (body: object, or a raw string), 'abort' for a network
// error, or a function of the call number returning either. `hold` keeps the
// confirm/reject answer back until the returned release() is called.
async function mockMergeApi(page, { preview, confirm, reject, hold = false } = {}) {
  const calls = [];
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  const counts = { preview: 0, confirm: 0, reject: 0, other: 0 };
  await page.route(MERGE_AUTH_ENDPOINT, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    let kind = 'other';
    if (request.method() === 'GET' && url.pathname.endsWith('/v1/auth/merge')) kind = 'preview';
    else if (request.method() === 'POST' && url.pathname.endsWith('/v1/auth/merge/confirm'))
      kind = 'confirm';
    else if (request.method() === 'POST' && url.pathname.endsWith('/v1/auth/merge/reject'))
      kind = 'reject';
    counts[kind] += 1;
    calls.push({
      kind,
      method: request.method(),
      url: request.url(),
      body: request.postData(),
      authorization: request.headers()['authorization'],
    });
    let answer = { preview, confirm, reject }[kind];
    if (typeof answer === 'function') answer = answer(counts[kind]);
    if (hold && (kind === 'confirm' || kind === 'reject')) await held;
    // 'stall' never answers, so only the page's own timeout can end the call.
    if (answer === 'stall') return;
    if (!answer || answer === 'abort') {
      await route.abort();
      return;
    }
    await route.fulfill({
      status: answer.status,
      contentType: 'application/json',
      body: typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body ?? {}),
    });
  });
  return { calls, release: () => release() };
}

const kinds = (calls) => calls.map((c) => c.kind);

test.describe('account-merge flow', () => {
  // The merge logic is device-agnostic; run it once on desktop.
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop-only merge-flow checks');
  });

  test('a link without otp shows the invalid state and makes no API call', async ({ page }) => {
    const api = await mockMergeApi(page, { preview: { status: 200, body: OPEN_PREVIEW } });
    await page.goto('/account-merge/');
    await expect(page.locator('#state-invalid')).toBeVisible();
    await expect(page.locator('#state-loading')).toBeHidden();
    expect(api.calls).toEqual([]);
  });

  test('an empty otp shows the invalid state and makes no API call', async ({ page }) => {
    const api = await mockMergeApi(page, { preview: { status: 200, body: OPEN_PREVIEW } });
    await page.goto('/account-merge/?otp=');
    await expect(page.locator('#state-invalid')).toBeVisible();
    expect(api.calls).toEqual([]);
  });

  test('on load only the read-only preview is called — no confirm, reject or legacy call', async ({
    page,
  }) => {
    const api = await mockMergeApi(page, {
      preview: { status: 200, body: OPEN_PREVIEW },
      confirm: { status: 201, body: { kycHash: 'h' } },
      reject: { status: 201, body: '' },
    });
    await page.goto('/account-merge/?otp=abc');
    await expect(page.locator('#state-preview')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(api.calls).toHaveLength(1);
    expect(api.calls[0].kind).toBe('preview');
    expect(api.calls[0].method).toBe('GET');
    expect(api.calls[0].url).toBe('https://dev.api.dfx.swiss/v1/auth/merge?code=abc');
  });

  test('the preview explains which masked address is added to which masked account', async ({
    page,
  }) => {
    await mockMergeApi(page, { preview: { status: 200, body: OPEN_PREVIEW } });
    await page.goto('/account-merge/?otp=abc&lang=de');
    await expect(page.locator('#state-preview')).toBeVisible();
    await expect(page.locator('#preview-intro')).toHaveText(
      'Diese Wallet-Adresse wird dem Konto mast***@example.com hinzugefügt:',
    );
    await expect(page.locator('#preview-addresses li')).toHaveText(['0x12***1234']);
    await expect(page.locator('#preview-outro')).toContainText('zu einem gemeinsamen Konto');
    await expect(page.locator('#preview-reason')).toBeVisible();
    await expect(page.locator('#preview-error')).toBeHidden();
    await expect(page.locator('#add')).toHaveText('Adresse hinzufügen');
    await expect(page.locator('#reject')).toHaveText('Adresse ablehnen');
    await expect(page.locator('#add')).toBeEnabled();
    await expect(page.locator('#reject')).toBeEnabled();
  });

  test('a preview without a mail and with several addresses uses the plural line, no reason', async ({
    page,
  }) => {
    await mockMergeApi(page, {
      preview: {
        status: 200,
        body: { status: 'Open', reason: 'Unknown', addresses: ['0xaa***0001', '0xbb***0002'] },
      },
    });
    await page.goto('/account-merge/?otp=abc&lang=de');
    await expect(page.locator('#preview-intro')).toHaveText(
      'Diese Wallet-Adressen werden Ihrem bestehenden Konto hinzugefügt:',
    );
    await expect(page.locator('#preview-addresses li')).toHaveText(['0xaa***0001', '0xbb***0002']);
    await expect(page.locator('#preview-outro')).toContainText('Danach gehören die Adressen');
    await expect(page.locator('#preview-reason')).toBeHidden();
    await expect(page.locator('#state-preview h1')).toHaveText('Adressen hinzufügen?');
  });

  test('several addresses: a failed add and the confirmed state use the plural copy', async ({
    page,
  }) => {
    const twoAddresses = { ...OPEN_PREVIEW, addresses: ['0xaa***0001', '0xbb***0002'] };
    await mockMergeApi(page, {
      preview: { status: 200, body: twoAddresses },
      confirm: (n) =>
        n === 1 ? { status: 400, body: { message: 'Merge failed' } } : { status: 201, body: {} },
    });
    await page.goto('/account-merge/?otp=abc&lang=de');
    await page.locator('#add').click();
    await expect(page.locator('#preview-error')).toContainText(
      'Die Adressen konnten nicht hinzugefügt werden.',
    );
    await page.locator('#add').click();
    await expect(page.locator('#state-confirmed h1')).toHaveText('Adressen hinzugefügt');
    await expect(page.locator('#state-confirmed .only-desktop')).toHaveText(
      'Die Wallet-Adressen sind Ihrem Konto hinzugefügt. Kehren Sie auf Ihrem Smartphone zur RealUnit-App zurück.',
    );
  });

  test('one address keeps the singular title and confirmed copy', async ({ page }) => {
    await mockMergeApi(page, {
      preview: { status: 200, body: OPEN_PREVIEW },
      confirm: { status: 201, body: {} },
    });
    await page.goto('/account-merge/?otp=abc&lang=de');
    await expect(page.locator('#state-preview h1')).toHaveText('Adresse hinzufügen?');
    await expect(page.locator('#preview-outro')).toContainText('Danach gehören die Adresse und');
    await page.locator('#add').click();
    await expect(page.locator('#state-confirmed h1')).toHaveText('Adresse hinzugefügt');
  });

  test('the page loads a versioned glue and core', async ({ page }) => {
    const scripts = [];
    page.on('request', (request) => {
      if (/merge(-core)?\.js/.test(request.url())) scripts.push(new URL(request.url()).search);
    });
    await page.goto('/account-merge/?mock=invalid');
    await expect(page.locator('#state-invalid')).toBeVisible();
    expect(scripts).toHaveLength(2);
    expect(scripts[0]).toMatch(/^\?v=/);
    expect(scripts[1]).toBe(scripts[0]);
  });

  test('preview values are shown as text, never as markup', async ({ page }) => {
    await mockMergeApi(page, {
      preview: {
        status: 200,
        body: { status: 'Open', addresses: ['<b id="x">a</b>'], accountMail: '<i>m</i>' },
      },
    });
    await page.goto('/account-merge/?otp=abc&lang=de');
    await expect(page.locator('#preview-addresses li')).toHaveText(['<b id="x">a</b>']);
    await expect(page.locator('#preview-intro')).toContainText('<i>m</i>');
    await expect(page.locator('#x')).toHaveCount(0);
  });

  test('?lang=en renders the English preview and buttons', async ({ page }) => {
    await mockMergeApi(page, { preview: { status: 200, body: OPEN_PREVIEW } });
    await page.goto('/account-merge/?otp=abc&lang=en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#preview-intro')).toHaveText(
      'This wallet address will be added to the account mast***@example.com:',
    );
    await expect(page.locator('#add')).toHaveText('Add address');
    await expect(page.locator('#reject')).toHaveText('Reject address');
  });

  test('add sends one confirm with the code and no bearer token, then shows confirmed', async ({
    page,
  }) => {
    const api = await mockMergeApi(page, {
      preview: { status: 200, body: OPEN_PREVIEW },
      confirm: { status: 201, body: { kycHash: 'h', accessToken: 't' } },
    });
    await page.goto('/account-merge/?otp=abc');
    await page.locator('#add').click();
    await expect(page.locator('#state-confirmed')).toBeVisible();
    await expect(page.locator('#state-preview')).toBeHidden();
    expect(kinds(api.calls)).toEqual(['preview', 'confirm']);
    expect(api.calls[1].url).toBe('https://dev.api.dfx.swiss/v1/auth/merge/confirm');
    expect(JSON.parse(api.calls[1].body)).toEqual({ code: 'abc' });
    expect(api.calls[1].authorization).toBeUndefined();
  });

  test('a confirm 201 without kycHash still shows confirmed', async ({ page }) => {
    await mockMergeApi(page, {
      preview: { status: 200, body: OPEN_PREVIEW },
      confirm: { status: 201, body: {} },
    });
    await page.goto('/account-merge/?otp=abc');
    await page.locator('#add').click();
    await expect(page.locator('#state-confirmed')).toBeVisible();
  });

  test('both buttons are disabled while the confirm runs; a second click sends nothing', async ({
    page,
  }) => {
    const api = await mockMergeApi(page, {
      preview: { status: 200, body: OPEN_PREVIEW },
      confirm: { status: 201, body: { kycHash: 'h' } },
      hold: true,
    });
    await page.goto('/account-merge/?otp=abc');
    await page.locator('#add').click();
    await expect(page.locator('#add')).toBeDisabled();
    await expect(page.locator('#reject')).toBeDisabled();
    await page.locator('#add').click({ force: true });
    await page.locator('#reject').click({ force: true });
    api.release();
    await expect(page.locator('#state-confirmed')).toBeVisible();
    expect(kinds(api.calls)).toEqual(['preview', 'confirm']);
  });

  test('reject sends one reject with the code and confirms that nothing was merged', async ({
    page,
  }) => {
    const api = await mockMergeApi(page, {
      preview: { status: 200, body: OPEN_PREVIEW },
      reject: { status: 201, body: '' },
    });
    await page.goto('/account-merge/?otp=abc&lang=de');
    await page.locator('#reject').click();
    await expect(page.locator('#state-rejected')).toBeVisible();
    await expect(page.locator('#state-rejected')).toContainText('Es wurde nichts zusammengeführt');
    expect(kinds(api.calls)).toEqual(['preview', 'reject']);
    expect(api.calls[1].url).toBe('https://dev.api.dfx.swiss/v1/auth/merge/reject');
    expect(JSON.parse(api.calls[1].body)).toEqual({ code: 'abc' });
    expect(api.calls[1].authorization).toBeUndefined();
  });

  test('both buttons are disabled while the reject runs; a second click sends nothing', async ({
    page,
  }) => {
    const api = await mockMergeApi(page, {
      preview: { status: 200, body: OPEN_PREVIEW },
      reject: { status: 201, body: '' },
      hold: true,
    });
    await page.goto('/account-merge/?otp=abc');
    await page.locator('#reject').click();
    await expect(page.locator('#add')).toBeDisabled();
    await expect(page.locator('#reject')).toBeDisabled();
    await page.locator('#add').click({ force: true });
    api.release();
    await expect(page.locator('#state-rejected')).toBeVisible();
    expect(kinds(api.calls)).toEqual(['preview', 'reject']);
  });

  for (const [status, state] of [
    ['Completed', 'already-completed'],
    ['Rejected', 'rejected'],
    ['Expired', 'expired'],
  ]) {
    test(`a ${status} preview shows the ${state} end state without buttons`, async ({ page }) => {
      const api = await mockMergeApi(page, { preview: { status: 200, body: { status } } });
      await page.goto('/account-merge/?otp=abc');
      await expect(page.locator(`#state-${state}`)).toBeVisible();
      await expect(page.locator('#add')).toBeHidden();
      await expect(page.locator('#reject')).toBeHidden();
      expect(kinds(api.calls)).toEqual(['preview']);
    });
  }

  test('an unknown code (preview 404) shows the invalid state', async ({ page }) => {
    await mockMergeApi(page, { preview: { status: 404, body: { message: 'Not found' } } });
    await page.goto('/account-merge/?otp=abc');
    await expect(page.locator('#state-invalid')).toBeVisible();
    await expect(page.locator('#add')).toBeHidden();
  });

  for (const [label, answer] of [
    ['a 503', { status: 503, body: {} }],
    ['a network error', 'abort'],
    ['a malformed', { status: 200, body: { status: 'Open', addresses: [] } }],
  ]) {
    test(`${label} preview answer shows the unavailable state`, async ({ page }) => {
      await mockMergeApi(page, { preview: answer });
      await page.goto('/account-merge/?otp=abc');
      await expect(page.locator('#state-unavailable')).toBeVisible();
    });
  }

  test('a preview that never answers ends in the unavailable state after 15 s', async ({
    page,
  }) => {
    await page.clock.install();
    const api = await mockMergeApi(page, { preview: 'stall' });
    await page.goto('/account-merge/?otp=abc');
    await expect.poll(() => api.calls.length).toBe(1);
    await page.clock.runFor(14000);
    await expect(page.locator('#state-loading')).toBeVisible();
    await page.clock.runFor(1500);
    await expect(page.locator('#state-unavailable')).toBeVisible();
    expect(kinds(api.calls)).toEqual(['preview']);
  });

  test('a confirm that never answers keeps the preview, shows a message and frees the buttons after 15 s', async ({
    page,
  }) => {
    await page.clock.install();
    const api = await mockMergeApi(page, {
      preview: { status: 200, body: OPEN_PREVIEW },
      confirm: 'stall',
    });
    await page.goto('/account-merge/?otp=abc&lang=de');
    await page.locator('#add').click();
    await expect.poll(() => api.calls.length).toBe(2);
    await page.clock.runFor(14000);
    await expect(page.locator('#add')).toBeDisabled();
    await expect(page.locator('#reject')).toBeDisabled();
    await page.clock.runFor(1500);
    const expected = await page.evaluate(() => window.RealUnitMerge.I18N.de['action.unavailable']);
    await expect(page.locator('#preview-error')).toHaveText(expected);
    await expect(page.locator('#state-preview')).toBeVisible();
    await expect(page.locator('#add')).toBeEnabled();
    await expect(page.locator('#reject')).toBeEnabled();
    expect(kinds(api.calls)).toEqual(['preview', 'confirm']);
  });

  test('the retry button loads the preview again and still merges nothing', async ({ page }) => {
    const api = await mockMergeApi(page, {
      preview: (n) => (n === 1 ? { status: 503, body: {} } : { status: 200, body: OPEN_PREVIEW }),
    });
    await page.goto('/account-merge/?otp=abc');
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await page.locator('#retry').click();
    await expect(page.locator('#state-preview')).toBeVisible();
    expect(kinds(api.calls)).toEqual(['preview', 'preview']);
  });

  // Error answers that end the request: the page replaces the preview.
  for (const action of ['add', 'reject']) {
    const kind = action === 'add' ? 'confirm' : 'reject';
    for (const [label, answer, state] of [
      ['404', { status: 404, body: {} }, 'invalid'],
      ['409', { status: 409, body: { message: 'Merge request already used' } }, 'used'],
      ['400 expired', { status: 400, body: { message: EXPIRED_MESSAGE } }, 'expired'],
    ]) {
      test(`${action}: a ${label} answer shows the ${state} state without buttons`, async ({
        page,
      }) => {
        await mockMergeApi(page, { preview: { status: 200, body: OPEN_PREVIEW }, [kind]: answer });
        await page.goto('/account-merge/?otp=abc');
        await page.locator(`#${action}`).click();
        await expect(page.locator(`#state-${state}`)).toBeVisible();
        await expect(page.locator('#add')).toBeHidden();
        await expect(page.locator('#reject')).toBeHidden();
      });
    }
  }

  test('add: a 400 accounts-changed answer shows the changed state without buttons', async ({
    page,
  }) => {
    await mockMergeApi(page, {
      preview: { status: 200, body: OPEN_PREVIEW },
      confirm: { status: 400, body: { message: CHANGED_MESSAGE } },
    });
    await page.goto('/account-merge/?otp=abc');
    await page.locator('#add').click();
    await expect(page.locator('#state-changed')).toBeVisible();
    await expect(page.locator('#add')).toBeHidden();
  });

  // Error answers that leave the request usable: the preview stays, an inline
  // message says what went wrong, and the buttons work again.
  for (const action of ['add', 'reject']) {
    const kind = action === 'add' ? 'confirm' : 'reject';
    const success = kind === 'confirm' ? { status: 201, body: {} } : { status: 201, body: '' };
    for (const [label, answer, key] of [
      ['other 400', { status: 400, body: { message: 'Merge failed' } }, `action.failed.${action}`],
      ['503', { status: 503, body: {} }, 'action.unavailable'],
      ['network error', 'abort', 'action.unavailable'],
    ]) {
      test(`${action}: an ${label} answer keeps the preview with a message and usable buttons`, async ({
        page,
      }) => {
        const api = await mockMergeApi(page, {
          preview: { status: 200, body: OPEN_PREVIEW },
          [kind]: (n) => (n === 1 ? answer : success),
        });
        await page.goto('/account-merge/?otp=abc&lang=de');
        await page.locator(`#${action}`).click();
        const expected = await page.evaluate((k) => window.RealUnitMerge.I18N.de[k], key);
        await expect(page.locator('#preview-error')).toHaveText(expected);
        if (label === 'other 400') {
          // The message names the button that was clicked.
          await expect(page.locator('#preview-error')).toContainText(
            action === 'add' ? 'nicht hinzugefügt' : 'nicht abgelehnt',
          );
        }
        await expect(page.locator('#state-preview')).toBeVisible();
        await expect(page.locator('#add')).toBeEnabled();
        await expect(page.locator('#reject')).toBeEnabled();
        // The next click is a fresh, single call.
        await page.locator(`#${action}`).click();
        const done = action === 'add' ? 'confirmed' : 'rejected';
        await expect(page.locator(`#state-${done}`)).toBeVisible();
        expect(kinds(api.calls)).toEqual(['preview', kind, kind]);
      });
    }
  }

  test('an ?api= override sends preview and confirm to that API base', async ({ page }) => {
    const api = await mockMergeApi(page, {
      preview: { status: 200, body: OPEN_PREVIEW },
      confirm: { status: 201, body: { kycHash: 'h' } },
    });
    await page.goto('/account-merge/?otp=abc&api=https%3A%2F%2Fapi.example.test');
    await page.locator('#add').click();
    await expect(page.locator('#state-confirmed')).toBeVisible();
    expect(api.calls.map((c) => c.url)).toEqual([
      'https://api.example.test/v1/auth/merge?code=abc',
      'https://api.example.test/v1/auth/merge/confirm',
    ]);
  });

  for (const state of [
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
    test(`?mock=${state} renders the ${state} state without an API call`, async ({ page }) => {
      const api = await mockMergeApi(page, {});
      await page.goto(`/account-merge/?mock=${state}`);
      await expect(page.locator(`#state-${state}`)).toBeVisible();
      expect(api.calls).toEqual([]);
    });
  }

  test('?lang=en renders English copy and sets <html lang="en">', async ({ page }) => {
    await page.goto('/account-merge/?mock=invalid&lang=en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const expected = await page.evaluate(() => window.RealUnitMerge.I18N.en['invalid.title']);
    await expect(page.locator('#state-invalid h1')).toHaveText(expected);
  });

  test('?lang=de renders German copy and sets <html lang="de">', async ({ page }) => {
    await page.goto('/account-merge/?mock=invalid&lang=de');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    const expected = await page.evaluate(() => window.RealUnitMerge.I18N.de['invalid.title']);
    await expect(page.locator('#state-invalid h1')).toHaveText(expected);
  });

  test('confirmed state shows the RealUnit logo', async ({ page }) => {
    await mockMergeApi(page, {
      preview: { status: 200, body: OPEN_PREVIEW },
      confirm: { status: 201, body: { kycHash: 'h' } },
    });
    await page.goto('/account-merge/?otp=abc');
    await page.locator('#add').click();
    await expect(page.locator('#state-confirmed')).toBeVisible();
    await expect(page.locator('img.logo')).toBeVisible();
    await expect(page.locator('img.logo')).toHaveAttribute('src', '/assets/realunit-logo.png');
  });
});

const REFERRAL_CODE_ENDPOINT = '**/v1/realunit/referral/code/**';

test.describe('invite and promo landing without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('says why nothing resolves instead of spinning for ever', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop-only check');
    // The promo page speaks in the formal «Sie» form and shows the store
    // links above the notice (step 1); the invite page keeps them below.
    const copyByPath = {
      '/invite/AB12CD': {
        de:
          'Diese Seite löst deinen Code über die RealUnit-App auf und braucht dafür JavaScript. ' +
          'Aktiviere JavaScript und lade die Seite neu. Die App selbst findest du über die Links ' +
          'unten.',
        en:
          'This page resolves your code through the RealUnit app and needs JavaScript. Enable ' +
          'JavaScript and reload the page. The app itself is linked below.',
      },
      '/promo/EVT1': {
        de:
          'Diese Seite löst Ihren Code über die RealUnit-App auf und braucht dafür JavaScript. ' +
          'Aktivieren Sie JavaScript und laden Sie die Seite neu. Die App selbst finden Sie über ' +
          'die Links oben.',
        en:
          'This page resolves your code through the RealUnit app and needs JavaScript. Enable ' +
          'JavaScript and reload the page. The app itself is linked above.',
      },
    };
    for (const [path, copy] of Object.entries(copyByPath)) {
      await page.goto(path);
      // Nothing can resolve the code, so the loading state must not be the
      // only thing on screen.
      await expect(page.locator('#state-loading')).toBeHidden();
      // Assert what the visitor can see, not what the bytes contain: a rule
      // like `noscript section { display: none }` would keep the markup and
      // still leave the page blank. Measured on this Playwright version with
      // javaScriptEnabled:false: role and CSS locators do reach into
      // <noscript>, getByText does not — its text engine skips that subtree.
      const heading = page.getByRole('heading', { name: 'JavaScript ist deaktiviert' });
      await expect(heading).toBeVisible();
      await expect(heading).toHaveAttribute('lang', 'de');
      // Full text, not a substring: a truncated or half-translated paragraph
      // would otherwise stay green.
      // toHaveText matches textContent, which display:none leaves untouched —
      // so the visibility of each paragraph is asserted separately.
      await expect(page.locator('main noscript section p[lang="de"]')).toBeVisible();
      await expect(page.locator('main noscript section p[lang="de"]')).toHaveText(copy.de);
      await expect(page.locator('main noscript section p[lang="en"]')).toBeVisible();
      await expect(page.locator('main noscript section p[lang="en"]')).toHaveText(copy.en);
      // The copy points the visitor at the store links, so the links have to
      // be there without JS.
      await expect(page.locator('nav.stores a[data-store="apple"]')).toBeVisible();
      await expect(page.locator('nav.stores a[data-store="play"]')).toBeVisible();
    }
  });

  test('shows the advertising and prospectus note in both languages on invite and promo', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop-only check');
    const de =
      'Dieser Inhalt ist Werbung. Die genehmigten Prospekte zur RealUnit Schweiz AG sind abrufbar unter: https://realunit.ch/ueber-uns/downloads/ (Schweiz) | https://realunit.de/ueber-uns/downloads/ (Deutschland/EU). Ihre Genehmigung ist keine Befürwortung der Wertpapiere. Anlegern wird empfohlen, vor einer Anlageentscheidung den Prospekt zu lesen, um Risiken und Chancen zu verstehen. Frühere Wertentwicklung ist kein zuverlässiger Indikator für die künftige Wertentwicklung.';
    const en =
      'This is an advertisement. The approved prospectuses of RealUnit Schweiz AG are available at: https://realunit.ch/downloads/ (Switzerland) | https://realunit.de/downloads/ (Germany/EU). Their approval is not an endorsement of the securities. Investors are recommended to read the prospectus before making an investment decision in order to understand the risks and rewards. Past performance is not a reliable indicator of future performance.';
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#legal-note')).toBeVisible();
    await expect(page.locator('#legal-note')).toHaveAttribute('lang', 'de');
    await expect(page.locator('#legal-note')).toHaveText(de);
    await expect(page.locator('#legal-note-en')).toBeVisible();
    await expect(page.locator('#legal-note-en')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#legal-note-en')).toHaveText(en);
    await page.goto('/promo/EVT1');
    await expect(page.locator('#legal-note')).toBeVisible();
    await expect(page.locator('#legal-note')).toHaveAttribute('lang', 'de');
    await expect(page.locator('#legal-note')).toHaveText(de);
    await expect(page.locator('#legal-note-en')).toBeVisible();
    await expect(page.locator('#legal-note-en')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#legal-note-en')).toHaveText(en);
  });
});

test.describe('the no-JavaScript notice stays inside <noscript>', () => {
  test('a visitor with JavaScript never sees it', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop-only check');
    // Dropping the <noscript> wrapper would show every visitor a warning about
    // JavaScript being off. Nothing else in the suite would go red for that:
    // the case above runs only with scripting disabled, where the wrapper's
    // children are parsed as ordinary markup either way.
    // ?mock= keeps this off the network; the notice is a property of the
    // shell, not of the lookup result.
    // The second <noscript> on both landings is the English prospectus note, not a second JavaScript warning.
    await page.goto('/invite/AB12CD?mock=loading');
    await expect(page.locator('main noscript')).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'JavaScript ist deaktiviert' })).toHaveCount(0);
    await page.goto('/promo/EVT1?mock=loading');
    await expect(page.locator('main noscript')).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'JavaScript ist deaktiviert' })).toHaveCount(0);
  });
});

test.describe('invite and promo landing', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop-only invite-flow checks');
  });

  test('a lookup that never answers gives up after the fifteen-second budget', async ({ page }) => {
    // The unit suite pinned the exported number against a literal and stopped
    // there; nothing exercised what the number is for. This does: a request
    // that never answers must not leave the visitor on the loading state for
    // ever.
    // Real time, not the fake clock: the budget's timer is armed while the page
    // loads, and a clock installed before that leaves the page in a state this
    // case is not about.
    test.setTimeout(60_000);
    let pending = 0;
    await page.route(REFERRAL_CODE_ENDPOINT, () => {
      pending += 1; // never fulfilled, never aborted
    });
    await page.goto('/invite/AB12CD');
    // The page shows the code straight away and says it is checking it; the
    // spinner section is only the step before that.
    await expect(page.locator('#ok-code-hint')).toHaveText('Code wird geprüft…');
    // The clock starts here, not at the navigation: a slow page load would
    // otherwise be counted against the budget and could push the upper bound
    // over on a busy machine.
    const started = Date.now();
    await expect(page.locator('#state-unavailable')).toBeVisible({ timeout: 25_000 });
    // Two separate claims, because either alone would let something through.
    // The size is pinned outright: without it, a budget moved to five seconds
    // or to twenty would still satisfy bounds computed from itself. The
    // elapsed time is then measured against it, so a page that gave up for
    // some other reason, or on some other timer, does not pass for the one
    // this case is named after.
    const budget = await page.evaluate(() => window.RealUnitInvite.LOOKUP_TIMEOUT_MS);
    expect(budget).toBe(15_000);
    const elapsed = Date.now() - started;
    expect(elapsed).toBeGreaterThan(budget - 2_000);
    expect(elapsed).toBeLessThan(budget + 6_000);
    expect(pending).toBe(1);
  });

  test('an invite path without a code is invalid and does not call the API', async ({ page }) => {
    const calls = [];
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      calls.push(route.request().url());
      route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.goto('/invite/');
    await expect(page.locator('#state-invalid')).toBeVisible();
    await expect(page).toHaveTitle('Link ungültig oder abgelaufen');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'Link ungültig oder abgelaufen',
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      'Dieser Einladungs- oder Promo-Link ist ungültig oder bereits abgelaufen.',
    );
    await expect(page.locator('meta[property="og:locale:alternate"]')).toHaveAttribute(
      'content',
      'en_GB',
    );
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#E02523');
    await expect(page.locator('#invalid-home')).toBeVisible();
    await expect(page.locator('#invalid-home')).toBeFocused();
    await expect(page.locator('#invalid-home')).toHaveAttribute('href', '/');
    await expect(page.locator('#invalid-home')).toHaveText('Zur Startseite');
    expect(calls).toEqual([]);
    await page.goto('/invite');
    await expect(page.locator('#state-invalid')).toBeVisible();
    await page.goto('/promo');
    await expect(page.locator('#state-invalid')).toBeVisible();
    expect(calls).toEqual([]);
  });

  test('a bare /invite?code= looks up the query code', async ({ page }) => {
    let requestedUrl = null;
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      requestedUrl = route.request().url();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      });
    });
    await page.goto('/invite?code=AB12CD');
    await expect(page.locator('#state-ok')).toBeVisible();
    expect(requestedUrl).toContain('/v1/realunit/referral/code/AB12CD');
    await expect(page.locator('#ok-title')).toHaveText('Hey Alice');
  });

  test('a wrapped {data: {...}} lookup still greets the invitee', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            kind: 'invite',
            inviterName: 'Björn',
            inviteeName: 'Alice',
          },
        }),
      }),
    );
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#ok-title')).toHaveText('Hey Alice');
    await expect(page.locator('#ok-body')).toHaveText('Björn lädt dich ein zu RealUnit.');
  });

  test('a sibling data object does not hide invite greeting fields', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
          data: { kind: 'promo', actionText: 'ignore' },
        }),
      }),
    );
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#ok-title')).toHaveText('Hey Alice');
    await expect(page.locator('#ok-body')).toHaveText('Björn lädt dich ein zu RealUnit.');
  });

  test('a promo code reached through /invite hands the app the confirmed kind', async ({
    page,
  }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'promo',
          actionText: 'Mit dem Code EVT1 schenken wir dir 20 Token.',
        }),
      }),
    );
    await page.goto('/invite/EVT1');
    await expect(page.locator('#state-ok')).toBeVisible();

    // The path said invite, the API said promo. The page already switches its
    // copy on the API answer; the hand-off to the app must follow it too, or
    // the install referrer and the smart app banner claim the wrong programme.
    await expect(page.locator('a[data-store="play"]').first()).toHaveAttribute(
      'href',
      /referrer=promo%3DEVT1/,
    );
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      /app-argument=[^"]*promo/,
    );
  });

  test('a successful invite lookup shows the greeting and the custom-scheme CTA', async ({
    page,
  }) => {
    let requestedUrl = null;
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      requestedUrl = route.request().url();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
          actionText: '',
        }),
      });
    });
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#state-ok')).toBeVisible();
    expect(requestedUrl).toContain('/v1/realunit/referral/code/AB12CD');
    await expect(page.locator('#ok-title')).toHaveText('Hey Alice');
    await expect(page.locator('#ok-title')).toBeFocused();
    await expect(page.locator('#ok-body')).toHaveText('Björn lädt dich ein zu RealUnit.');
    await expect(page.locator('#ok-title')).toHaveAttribute('translate', 'no');
    await expect(page.locator('#ok-title')).toHaveClass(/notranslate/);
    await expect(page.locator('#ok-body')).toHaveAttribute('translate', 'no');
    await expect(page.locator('#ok-body')).toHaveClass(/notranslate/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'Hey Alice');
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      'content',
      'Björn lädt dich ein zu RealUnit.',
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      'Björn lädt dich ein zu RealUnit.',
    );
    await expect(page.locator('meta[property="og:locale:alternate"]')).toHaveAttribute(
      'content',
      'en_GB',
    );
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
      'content',
      'Hey Alice',
    );
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute(
      'content',
      'Björn lädt dich ein zu RealUnit.',
    );
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute(
      'content',
      'Hey Alice',
    );
    await expect(page.locator('meta[name="twitter:image:alt"]')).toHaveAttribute(
      'content',
      'Hey Alice',
    );
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1988C6');
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'de_CH');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      /\/invite\/AB12CD$/,
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      'content',
      /\/invite\/AB12CD$/,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      'https://realunit.app/assets/og.png',
    );
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010, app-argument=realunit-wallet://invite/AB12CD',
    );
    await expect(page.locator('link[rel="alternate"][data-android-app]')).toHaveAttribute(
      'href',
      'android-app://swiss.realunit.app/https/realunit.app/invite/AB12CD',
    );
    await expect(page.locator('link[rel="alternate"][data-ios-app]')).toHaveAttribute(
      'href',
      'ios-app://6759720010/realunit-wallet/invite/AB12CD',
    );
    await expect(page.locator('#ok-retap')).toHaveText(/nochmals antippen/);
    await expect(page.locator('#ok-retap')).toBeHidden();
    await expect(page.locator('#ok-code')).toHaveText('AB12CD');
    await expect(page.locator('#ok-code')).toHaveAttribute('role', 'button');
    await expect(page.locator('#ok-code')).toHaveAttribute('translate', 'no');
    await expect(page.locator('#ok-code')).toHaveClass(/notranslate/);
    await expect(page.locator('#ok-code')).toHaveAttribute('lang', 'zxx');
    await expect(page.locator('#ok-code')).toHaveAttribute('aria-label', /AB12CD/);
    await expect(page.locator('#ok-code')).toHaveAttribute('aria-describedby', 'ok-code-hint');
    await expect(page.locator('#state-ok')).toHaveAttribute('role', 'status');
    await expect(page.locator('#state-ok')).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('#ok-copy')).not.toHaveAttribute('aria-live');
    await expect(page.locator('#ok-copy')).toHaveAttribute('aria-label', /AB12CD/);
    await expect(page.locator('#ok-code-label')).toHaveText('Dein Code');
    await expect(page.locator('#ok-copy')).toHaveText('Code kopieren');
    await expect(page.locator('#ok-copy-link')).toBeVisible();
    await expect(page.locator('#ok-copy-link')).toHaveText('Link kopieren');
    await expect(page.locator('#ok-copy-link')).toHaveAttribute(
      'aria-label',
      /Link kopieren .*\/invite\/AB12CD$/,
    );
    await expect(page.locator('#ok-open')).toBeHidden();
    await expect(page.locator('#ok-cta')).toBeHidden();
    await expect(page.locator('#ok-cta')).toHaveAttribute(
      'href',
      'realunit-wallet://invite/AB12CD',
    );
    await expect(page.locator('a[data-store="play"]')).toHaveAttribute(
      'href',
      'https://play.google.com/store/apps/details?id=swiss.realunit.app&referrer=invite%3DAB12CD',
    );
    await expect(page.locator('a[data-store="apple"]')).toHaveAttribute(
      'href',
      'https://apps.apple.com/ch/app/realunit/id6759720010',
    );
  });

  test('copy confirmation includes the code in the live label', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      }),
    );
    await page.goto('/invite/AB12CD');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.resolve() },
      });
    });
    await expect(page.locator('#state-ok')).toBeVisible();
    await page.clock.install();
    await expect(page.locator('#ok-copy')).not.toHaveAttribute('aria-live');
    await page.locator('#ok-copy').click();
    await expect(page.locator('#ok-copy')).toHaveText('Kopiert');
    await expect(page.locator('#ok-copy')).toHaveAttribute('aria-label', /Kopiert AB12CD/);
    await expect(page.locator('#ok-copy')).not.toHaveAttribute('aria-live');
    await expect(page.locator('#ok-code-hint')).toHaveText('Kopiert');
    await expect(page.locator('#ok-code')).toHaveAttribute('aria-label', /Kopiert AB12CD/);
    await page.clock.fastForward(500);
    await page.locator('#ok-copy').click();
    await page.clock.fastForward(1700);
    await expect(page.locator('#ok-copy')).toHaveText('Kopiert');
    await page.clock.fastForward(400);
    await expect(page.locator('#ok-copy')).toHaveText('Code kopieren');
    await expect(page.locator('#ok-code')).toHaveAttribute('aria-label', /Dein Code AB12CD/);
    await expect(page.locator('#ok-code-hint')).toHaveText(/Registrierung/);
  });

  test('failed copy does not announce Kopiert', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      }),
    );
    await page.goto('/invite/AB12CD');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error('denied')) },
      });
      document.execCommand = function () {
        return false;
      };
    });
    await expect(page.locator('#state-ok')).toBeVisible();
    await page.locator('#ok-copy').click();
    await expect(page.locator('#ok-copy')).toHaveText('Code kopieren');
    await expect(page.locator('#ok-copy')).toHaveClass(/btn-copy-failed/);
    await expect(page.locator('#ok-code')).toHaveClass(/code-copy-failed/);
    await expect(page.locator('#ok-copy')).not.toHaveAttribute('aria-live');
    await expect(page.locator('#ok-code')).toHaveAttribute('aria-label', /Dein Code AB12CD/);
    await expect(page.locator('#ok-code-hint')).not.toHaveText('Kopiert');
    await page.locator('#ok-copy-link').click();
    await expect(page.locator('#ok-copy-link')).toHaveText('Link kopieren');
    await expect(page.locator('#ok-copy-link')).toHaveClass(/btn-copy-failed/);
    await expect(page.locator('#ok-copy-link')).not.toHaveAttribute('aria-live');
  });

  test('ignores a second copy tap while writeText is in flight', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      }),
    );
    await page.goto('/invite/AB12CD');
    await page.evaluate(() => {
      window.__copyWrites = 0;
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: () => {
            window.__copyWrites += 1;
            return new Promise(() => {});
          },
        },
      });
    });
    await expect(page.locator('#state-ok')).toBeVisible();
    await page.locator('#ok-copy').click();
    await expect(page.locator('#ok-copy')).toBeDisabled();
    await expect(page.locator('#ok-copy')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#ok-code')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#ok-code')).toHaveAttribute('aria-disabled', 'true');
    await page.evaluate(() => document.getElementById('ok-copy').click());
    await page.evaluate(() => document.getElementById('ok-code').click());
    expect(await page.evaluate(() => window.__copyWrites)).toBe(1);
    await expect(page.locator('#ok-copy')).toHaveText('Code kopieren');
  });

  test('a hung writeText falls back after two seconds so copy is not stuck', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      }),
    );
    await page.goto('/invite/AB12CD');
    await page.evaluate(() => {
      window.__copyWrites = 0;
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: () => {
            window.__copyWrites += 1;
            return new Promise(() => {});
          },
        },
      });
    });
    await expect(page.locator('#state-ok')).toBeVisible();
    await page.locator('#ok-copy').click();
    expect(await page.evaluate(() => window.__copyWrites)).toBe(1);
    await page.waitForTimeout(2100);
    await page.locator('#ok-copy').click();
    expect(await page.evaluate(() => window.__copyWrites)).toBe(2);
  });

  test('code and link copy can run while the other writeText is in flight', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'copy-link is desktop-only');
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      }),
    );
    await page.goto('/invite/AB12CD');
    await page.evaluate(() => {
      window.__copyWrites = 0;
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: () => {
            window.__copyWrites += 1;
            return new Promise(() => {});
          },
        },
      });
    });
    await expect(page.locator('#state-ok')).toBeVisible();
    await page.locator('#ok-copy').click();
    await page.locator('#ok-copy-link').click();
    expect(await page.evaluate(() => window.__copyWrites)).toBe(2);
  });

  test('desktop copy-link copies the canonical invite URL', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      }),
    );
    await page.goto('/invite/AB12CD');
    // The stub records what it was handed. Resolving and discarding it would
    // let this case pass on any string at all, including none.
    await page.evaluate(() => {
      window.__written = [];
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: (text) => {
            window.__written.push(text);
            return Promise.resolve();
          },
        },
      });
    });
    await expect(page.locator('#ok-copy-link')).toBeVisible();
    await expect(page.locator('#ok-copy-link')).toHaveAttribute(
      'aria-label',
      /Link kopieren .*\/invite\/AB12CD$/,
    );
    await expect(page.locator('#state-ok')).toBeVisible();
    await page.clock.install();
    await expect(page.locator('#ok-copy-link')).not.toHaveAttribute('aria-live');
    await page.locator('#ok-copy-link').click();
    await expect(page.locator('#ok-copy-link')).toHaveText('Kopiert');
    // The clipboard itself, not the label beside it: the label is written from
    // the DOM and would read the same whatever was copied. Exactly one write,
    // and the same href the canonical link names — the host differs between
    // the deploy and this server, the path with the code does not.
    await expect.poll(() => page.evaluate(() => window.__written.length)).toBe(1);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical).toMatch(/\/invite\/AB12CD$/);
    expect(await page.evaluate(() => window.__written[0])).toBe(canonical);
    await expect(page.locator('#ok-copy-link')).toHaveAttribute(
      'aria-label',
      /Kopiert .*\/invite\/AB12CD$/,
    );
    await expect(page.locator('#ok-copy-link')).not.toHaveAttribute('aria-live');
    await expect(page.locator('#ok-code-hint')).toHaveText('Kopiert');
    await page.clock.fastForward(500);
    await page.locator('#ok-copy-link').click();
    await page.clock.fastForward(1700);
    await expect(page.locator('#ok-copy-link')).toHaveText('Kopiert');
    await page.clock.fastForward(400);
    await expect(page.locator('#ok-copy-link')).toHaveText('Link kopieren');
  });

  test('iOS shows the re-tap hint after a successful lookup', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      }),
    );
    await forcePlatform(page, 'ios');
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#ok-retap')).toBeVisible();
    await expect(page.locator('#ok-code-box').locator('#ok-retap')).toBeVisible();
    await expect(page.locator('#ok-copy-link')).toBeHidden();
    await expect(page.locator('#ok-retap')).toHaveAttribute('role', 'note');
    await expect(page.locator('#ok-retap')).toHaveText(/Code unten kopieren/);
    await expect(page.locator('#ok-cta')).toBeVisible();
    await expect(page.locator('#ok-cta')).toHaveAttribute('aria-describedby', 'ok-retap');
    await expect(page.locator('a[data-store="apple"]')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('a[data-store="play"]')).not.toHaveAttribute('aria-current');
    await expect(page.locator('#ok-code')).toHaveText('AB12CD');
    await expect(page.locator('#ok-code-hint')).toHaveText(/Registrierung/);
  });

  test('App Store tap copies the code for iOS install handoff', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      }),
    );
    await forcePlatform(page, 'ios');
    await page.goto('/invite/AB12CD');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.resolve() },
      });
    });
    await expect(page.locator('#state-ok')).toBeVisible();
    page.on('popup', (popup) => popup.close());
    await page.locator('a[data-store="apple"]').click();
    await expect(page.locator('#ok-copy')).toHaveText('Kopiert');
    await expect(page.locator('#ok-code-hint')).toHaveText('Kopiert');
  });

  test('an invalid lookup does not copy the code on an App Store tap', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }),
    );
    await page.goto('/invite/NOPE');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.resolve() },
      });
    });
    await expect(page.locator('#state-invalid')).toBeVisible();
    page.on('popup', (popup) => popup.close());
    await page.locator('a[data-store="apple"]').click();
    await expect(page.locator('#ok-copy')).toHaveText('Code kopieren');
    await expect(page.locator('#ok-code-hint')).not.toHaveText('Kopiert');
  });

  test('iOS re-tap hint is visible while lookup is in flight', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await page.route(REFERRAL_CODE_ENDPOINT, async (route) => {
      await gate;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      });
    });
    await forcePlatform(page, 'ios');
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#ok-code-box')).toBeVisible();
    await expect(page.locator('#ok-open')).toBeHidden();
    await expect(page.locator('#ok-retap')).toBeVisible();
    await expect(page.locator('#ok-cta')).toBeHidden();
    release();
    await expect(page.locator('#ok-cta')).toBeVisible();
    await expect(page.locator('#ok-retap')).toBeVisible();
  });

  test('Android hides the re-tap hint (Play Install Referrer keeps the code)', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ kind: 'promo', actionText: '20 REALU extra' }),
      }),
    );
    await forcePlatform(page, 'android');
    await page.goto('/promo/EVT1');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#promo-step3')).toHaveText('Schritt 3: RealUnit-Aktientoken kaufen');
    await expect(page.locator('#ok-retap')).toBeHidden();
    await expect(page.locator('#ok-copy-link')).toBeHidden();
    await expect(page.locator('#ok-cta')).toBeVisible();
    await expect(page.locator('#ok-cta')).not.toHaveAttribute('aria-describedby');
    await expect(page.locator('a[data-store="play"]')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('a[data-store="apple"]')).not.toHaveAttribute('aria-current');
    await expect(page.locator('#ok-cta')).toHaveAttribute(
      'href',
      /intent:\/\/realunit\.app\/promo\/EVT1#Intent;scheme=https;package=swiss\.realunit\.app/,
    );
    await expect(page.locator('#ok-code')).toHaveAttribute('aria-label', /EVT1/);
    await expect(page.locator('#ok-copy')).not.toHaveAttribute('aria-live');
    await expect(page.locator('#ok-copy')).toHaveAttribute('aria-label', /EVT1/);
  });

  test('CTA stays hidden until lookup finishes', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await page.route(REFERRAL_CODE_ENDPOINT, async (route) => {
      await gate;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      });
    });
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#ok-code-box')).toBeVisible();
    await expect(page.locator('#ok-open')).toBeHidden();
    await expect(page.locator('#ok-copy-link')).toBeVisible();
    await expect(page.locator('#ok-desktop')).toBeVisible();
    await expect(page.locator('#ok-desktop')).toHaveText(/Smartphone/);
    await expect(page.locator('#ok-pitch')).toBeVisible();
    await expect(page.locator('#ok-pitch')).toHaveText(/Aktionärin/);
    await expect(page.locator('#ok-retap')).toBeHidden();
    await expect(page.locator('#state-loading')).toBeHidden();
    await expect(page.locator('#ok-code-hint')).toHaveText('Code wird geprüft…');
    await expect(page).toHaveTitle('Einladung wird geladen…');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'Einladung wird geladen…',
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      'Einen Moment bitte.',
    );
    await expect(page.locator('#ok-code-hint')).toHaveAttribute('role', 'status');
    await expect(page.locator('#ok-code-hint')).toHaveAttribute('aria-live', 'polite');
    await expect(page.locator('#ok-code-hint')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('a[data-store="play"]')).toHaveAttribute(
      'href',
      /referrer=invite%3DAB12CD/,
    );
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010, app-argument=realunit-wallet://invite/AB12CD',
    );
    await expect(page.locator('link[rel="alternate"][data-android-app]')).toHaveAttribute(
      'href',
      'android-app://swiss.realunit.app/https/realunit.app/invite/AB12CD',
    );
    release();
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page).toHaveTitle('RealUnit — Einladung');
    await expect(page.locator('#ok-open')).toBeHidden();
    await expect(page.locator('#ok-cta')).toBeHidden();
    await expect(page.locator('#ok-code-hint')).toHaveText(/Registrierung/);
    await expect(page.locator('#ok-code-hint')).toHaveAttribute('aria-busy', 'false');
  });

  test('a 404 invite is invalid; a 500 is unavailable', async ({ page }) => {
    let status = 404;
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({ status, contentType: 'application/json', body: '{}' }),
    );
    await page.goto('/invite/NOPE');
    await expect(page.locator('#state-invalid')).toBeVisible();
    await expect(page).toHaveTitle('Link ungültig oder abgelaufen');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      'Dieser Einladungs- oder Promo-Link ist ungültig oder bereits abgelaufen.',
    );
    await expect(page.locator('#invalid-home')).toBeFocused();
    await expect(page.locator('#invalid-home')).toHaveCSS('outline-color', 'rgb(25, 136, 198)');
    await expect(page.locator('#invalid-home')).toBeVisible();
    await expect(page.locator('#invalid-home')).toHaveAttribute('href', '/');
    await expect(page.locator('#invalid-title')).toHaveCSS('color', 'rgb(224, 37, 35)');
    await expect(page.locator('#invalid-body')).toHaveCSS('color', 'rgb(224, 37, 35)');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#E02523');
    await expect(page.locator('#invalid-status')).toHaveAttribute('role', 'status');
    await expect(page.locator('#invalid-status')).toHaveAttribute('aria-live', 'assertive');
    await expect(page.locator('#invalid-status #invalid-home')).toHaveCount(0);
    await expect(page.locator('#ok-code-box')).toBeHidden();
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010',
    );
    await expect(page.locator('a[data-store="play"]')).toHaveAttribute(
      'href',
      'https://play.google.com/store/apps/details?id=swiss.realunit.app',
    );
    await expect(page.locator('a[data-store="play"]')).not.toHaveAttribute('href', /referrer=/);
    status = 500;
    await page.goto('/invite/NOPE');
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await expect(page).toHaveTitle('Dienst vorübergehend nicht erreichbar');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      'Wir konnten den Code gerade nicht prüfen. Bitte versuche es später erneut.',
    );
    await expect(page.locator('#unavailable-status')).toHaveAttribute('role', 'status');
    await expect(page.locator('#unavailable-status')).toHaveAttribute('aria-live', 'polite');
    await expect(page.locator('#state-unavailable')).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('#unavailable-status #unavailable-cta')).toHaveCount(0);
    await expect(page.locator('#unavailable-status #unavailable-home')).toHaveCount(0);
    await expect(page.locator('#unavailable-cta')).toHaveAttribute(
      'aria-describedby',
      'unavailable-body',
    );
    await expect(page.locator('#unavailable-cta')).toBeFocused();
    await expect(page.locator('#unavailable-cta')).toHaveCSS('outline-color', 'rgb(25, 136, 198)');
    await expect(page.locator('#unavailable-home')).toBeVisible();
    await expect(page.locator('#unavailable-home')).toHaveAttribute('href', '/');
    await expect(page.locator('#unavailable-home')).toHaveText('Zur Startseite');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1988C6');
    await expect(page.locator('#ok-code-box')).toBeVisible();
    await expect(page.locator('#ok-code')).toHaveText('NOPE');
    await expect(page.locator('#ok-open')).toBeHidden();
    await expect(page.locator('#ok-pitch')).toHaveText(/Aktionärin/);
    await expect(page.locator('#ok-cta')).toHaveAttribute('href', 'realunit-wallet://invite/NOPE');
    await expect(page.locator('a[data-store="apple"]')).toBeVisible();
    await expect(page.locator('a[data-store="play"]')).toHaveAttribute(
      'href',
      /referrer=invite%3DNOPE/,
    );
  });

  test('a NestJS unmounted-route 404 is unavailable, not expired', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 404,
          message: 'Cannot GET /v1/realunit/referral/code/TEST',
          error: 'Not Found',
        }),
      }),
    );
    await page.goto('/invite/TEST');
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await expect(page.locator('#state-invalid')).toBeHidden();
  });

  test('unavailable retry looks up again without a reload', async ({ page }) => {
    let calls = 0;
    let releaseSecond;
    const second = new Promise((resolve) => {
      releaseSecond = resolve;
    });
    await page.route(REFERRAL_CODE_ENDPOINT, async (route) => {
      calls += 1;
      if (calls === 1) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: '{}',
        });
        return;
      }
      await second;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      });
    });
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await expect(page.locator('#unavailable-cta')).toBeFocused();
    await page.locator('#unavailable-cta').click();
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await expect(page.locator('#unavailable-cta')).toBeDisabled();
    await expect(page.locator('#unavailable-cta')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#ok-code-box')).toBeVisible();
    releaseSecond();
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#ok-title')).toHaveText(/Alice/);
    await expect(page.locator('#ok-title')).toBeFocused();
    expect(calls).toBe(2);
  });

  test('unavailable retry ignores a second tap while lookup is in flight', async ({ page }) => {
    let calls = 0;
    await page.route(REFERRAL_CODE_ENDPOINT, async (route) => {
      calls += 1;
      if (calls === 1) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: '{}',
        });
        return;
      }
      await new Promise(() => {});
    });
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await expect(page.locator('#unavailable-cta')).toBeEnabled();
    await page.evaluate(() => {
      const btn = document.getElementById('unavailable-cta');
      btn.click();
      btn.click();
    });
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await expect(page.locator('#unavailable-cta')).toBeDisabled();
    await expect(page.locator('#unavailable-cta')).toHaveAttribute('aria-busy', 'true');
    expect(calls).toBe(2);
  });

  test('unavailable retry that still fails returns focus to retry', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: '{}',
      }),
    );
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await expect(page.locator('#unavailable-cta')).toBeFocused();
    await page.locator('#unavailable-cta').click();
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await expect(page.locator('#unavailable-cta')).toBeFocused();
  });

  test('409, 410 and 422 lookups are invalid', async ({ page }) => {
    let status = 409;
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({ status, contentType: 'application/json', body: '{}' }),
    );
    await page.goto('/invite/USED');
    await expect(page.locator('#state-invalid')).toBeVisible();
    status = 410;
    await page.goto('/invite/GONE');
    await expect(page.locator('#state-invalid')).toBeVisible();
    status = 422;
    await page.goto('/promo/BAD');
    await expect(page.locator('#state-invalid')).toBeVisible();
  });

  test('a percent-encoded invite path is looked up decoded', async ({ page }) => {
    let requestedUrl = null;
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      requestedUrl = route.request().url();
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
        }),
      });
    });
    await page.goto('/invite/%41b12cd');
    await expect(page.locator('#state-ok')).toBeVisible();
    expect(requestedUrl).toContain('/v1/realunit/referral/code/AB12CD');
    await expect(page.locator('#ok-cta')).toHaveAttribute(
      'href',
      'realunit-wallet://invite/AB12CD',
    );
  });

  test('a link the referral rule rejects is invalid and makes no lookup', async ({ page }) => {
    // docs/referral-link-rule.md: an encoded slash, an extra path segment and
    // two different codes are malformed or ambiguous, so nothing is guessed.
    const calls = [];
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      calls.push(route.request().url());
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"kind":"promo"}' });
    });
    for (const path of [
      '/promo/ATTK1234%2Fpromo%2FEVT1',
      '/promo/EVT1/realunit-wallet:promo/ATTK1234',
      '/invite/AAA111?code=BBB222',
    ]) {
      await page.goto(path);
      await expect(page.locator('#state-invalid')).toBeVisible();
      await expect(page.locator('#ok-code')).toBeHidden();
      await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
        'content',
        'app-id=6759720010',
      );
      await expect(page.locator('a[data-store="play"]').first()).not.toHaveAttribute(
        'href',
        /referrer=/,
      );
    }
    expect(calls).toEqual([]);
  });

  test('an escaped kind is no landing: the 404 page, no code, no lookup', async ({ page }) => {
    // docs/referral-link-rule.md: the website serves a landing only for the
    // literal paths /invite, /invite/…, /promo and /promo/….
    const calls = [];
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      calls.push(route.request().url());
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"kind":"promo"}' });
    });
    for (const path of ['/%70romo/EVT12', '/%69nvite/AB12CD', '/%70romo/?promo=EVT12']) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.locator('h1')).toHaveText('Seite nicht gefunden');
      expect(await page.content()).not.toMatch(/EVT12|AB12CD/);
    }
    expect(calls).toEqual([]);
  });

  test('the fragment carries no code', async ({ page }) => {
    const calls = [];
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      calls.push(route.request().url());
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"kind":"invite"}' });
    });
    await page.goto('/invite#AB12CD');
    await expect(page.locator('#state-invalid')).toBeVisible();
    expect(calls).toEqual([]);
  });

  test('the invite and promo landings carry the advertising and prospectus note in every state', async ({
    page,
  }) => {
    const de =
      'Dieser Inhalt ist Werbung. Die genehmigten Prospekte zur RealUnit Schweiz AG sind abrufbar unter: https://realunit.ch/ueber-uns/downloads/ (Schweiz) | https://realunit.de/ueber-uns/downloads/ (Deutschland/EU). Ihre Genehmigung ist keine Befürwortung der Wertpapiere. Anlegern wird empfohlen, vor einer Anlageentscheidung den Prospekt zu lesen, um Risiken und Chancen zu verstehen. Frühere Wertentwicklung ist kein zuverlässiger Indikator für die künftige Wertentwicklung.';
    const en =
      'This is an advertisement. The approved prospectuses of RealUnit Schweiz AG are available at: https://realunit.ch/downloads/ (Switzerland) | https://realunit.de/downloads/ (Germany/EU). Their approval is not an endorsement of the securities. Investors are recommended to read the prospectus before making an investment decision in order to understand the risks and rewards. Past performance is not a reliable indicator of future performance.';
    await page.goto('/invite/AB12CD?mock=1&lang=de');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#legal-note')).toBeVisible();
    await expect(page.locator('#legal-note')).toHaveText(de);
    await expect(page.locator('#legal-note')).toHaveAttribute('lang', 'de');
    await expect(page.locator('#legal-note')).not.toContainText('20 REALU');
    await page.goto('/invite/AB12CD?mock=1&lang=en');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#legal-note')).toHaveText(en);
    await expect(page.locator('#legal-note')).toHaveAttribute('lang', 'en');
    await page.goto('/invite/AB12CD?mock=invalid&lang=de');
    await expect(page.locator('#state-invalid')).toBeVisible();
    await expect(page.locator('#legal-note')).toHaveText(de);
    await page.goto('/invite?lang=de');
    await expect(page.locator('#legal-note')).toHaveText(de);
    await page.goto('/promo/EVT1?mock=1&lang=de');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#legal-note')).toHaveText(de);
    await expect(page.locator('#legal-note')).toHaveAttribute('lang', 'de');
    await page.goto('/promo/EVT1?mock=1&lang=en');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#legal-note')).toHaveText(en);
    await expect(page.locator('#legal-note')).toHaveAttribute('lang', 'en');
    await page.goto('/promo/EVT1?mock=invalid&lang=de');
    await expect(page.locator('#state-invalid')).toBeVisible();
    await expect(page.locator('#legal-note')).toHaveText(de);
  });

  test('a blank inviter name uses the fallback body', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: '   ',
          inviteeName: 'Alice',
        }),
      }),
    );
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#ok-title')).toHaveText('Hey Alice');
    await expect(page.locator('#ok-title')).toHaveAttribute('translate', 'no');
    await expect(page.locator('#ok-body')).toHaveText('Du bist zu RealUnit eingeladen.');
    await expect(page.locator('#ok-body')).not.toHaveAttribute('translate');
  });

  test('a blank invitee name uses the fallback title', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: '   ',
        }),
      }),
    );
    await page.goto('/invite/AB12CD');
    await expect(page.locator('#ok-title')).toHaveText('Du bist eingeladen');
    await expect(page.locator('#ok-title')).not.toHaveAttribute('translate');
    await expect(page.locator('#ok-body')).toHaveText('Björn lädt dich ein zu RealUnit.');
    await expect(page.locator('#ok-body')).toHaveAttribute('translate', 'no');
  });

  test('a promo path without kind still uses promo copy', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ actionText: '20 REALU extra' }),
      }),
    );
    await page.goto('/promo/EVT1');
    await expect(page.locator('#ok-title')).toHaveText('Promo-Code');
    await expect(page.locator('#ok-title')).not.toHaveAttribute('translate');
    await expect(page.locator('#ok-body')).toHaveText('20 REALU extra');
    await expect(page.locator('#ok-body')).toHaveAttribute('translate', 'no');
  });

  test('an invite path with campaign text and no kind still renders as promo', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ actionText: '20 REALU extra' }),
      }),
    );
    await page.goto('/invite/EVT1');
    await expect(page.locator('#ok-title')).toHaveText('Promo-Code');
    await expect(page.locator('#ok-body')).toHaveText('20 REALU extra');
  });

  test('a promo path renders the API action text 1:1', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ kind: 'promo', actionText: '20 REALU extra' }),
      }),
    );
    await page.goto('/promo/EVT1');
    await expect(page.locator('#ok-body')).toHaveText('20 REALU extra');
    await expect(page.locator('a[data-store="play"]')).toHaveAttribute(
      'href',
      'https://play.google.com/store/apps/details?id=swiss.realunit.app&referrer=promo%3DEVT1',
    );
  });

  test('a promo path with lang=en prefers campaignTextEn', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'Promo',
          actionText: 'DE Aktion',
          campaignTextEn: 'EN campaign',
        }),
      }),
    );
    await page.goto('/promo/EVT1?lang=en');
    await expect(page.locator('#ok-body')).toHaveText('EN campaign');
    await expect(page.locator('#ok-body')).not.toHaveAttribute('lang');
  });

  test('an English landing marks German promo fallback with lang=de', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ kind: 'promo', actionText: 'DE Aktion' }),
      }),
    );
    await page.goto('/promo/EVT1?lang=en');
    await expect(page.locator('#ok-body')).toHaveText('DE Aktion');
    await expect(page.locator('#ok-body')).toHaveAttribute('lang', 'de');
  });

  test('an English invite landing uses the inviter greeting, not leftover actionText', async ({
    page,
  }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
          actionText: 'DE action',
          actionTextEn: 'EN action',
        }),
      }),
    );
    await page.goto('/invite/AB12CD?lang=en');
    await expect(page.locator('#ok-body')).toHaveText('Björn is inviting you to RealUnit.');
    await expect(page.locator('#ok-body')).not.toHaveAttribute('lang');
  });

  test('an English invite landing ignores leftover German actionText', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'invite',
          inviterName: 'Björn',
          inviteeName: 'Alice',
          actionText: 'DE action',
        }),
      }),
    );
    await page.goto('/invite/AB12CD?lang=en');
    await expect(page.locator('#ok-body')).toHaveText('Björn is inviting you to RealUnit.');
    await expect(page.locator('#ok-body')).not.toHaveAttribute('lang');
  });

  test('the promo landing shows the three steps in the formal form', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'promo',
          minBuyRealu: 200,
          campaignText: 'Mit dem Code EVT1 schenken wir Ihnen 20 Token dazu.',
        }),
      }),
    );
    await page.goto('/promo/EVT1');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#promo-logo')).toHaveAttribute('alt', 'RealUnit Schweiz AG');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText('Schweizer Vermögensschutz');
    await expect(page.locator('#promo-hero-tagline')).toHaveText(
      'Einfach. Sicher. Bankenunabhängig.',
    );
    await expect(page.locator('#promo-step1')).toHaveText('Schritt 1: App herunterladen');
    await expect(page.locator('#promo-step1 + nav.stores')).toBeVisible();
    await expect(page.locator('#promo-step2')).toHaveText(
      'Schritt 2: App öffnen, neues Wallet erstellen und bei der Registrierung den Code eingeben',
    );
    await expect(page.locator('#ok-code-label')).toHaveText('Ihr Code');
    await expect(page.locator('#ok-code')).toHaveText('EVT1');
    await expect(page.locator('#ok-copy')).toHaveText('Code kopieren');
    await expect(page.locator('#ok-desktop')).toBeVisible();
    await expect(page.locator('#ok-desktop')).toHaveText(
      'Öffnen Sie diesen Link auf Ihrem Smartphone; die App startet und übernimmt den Code.',
    );
    await expect(page.locator('#promo-step3')).toHaveText(
      'Schritt 3: Mindestens 200 RealUnit-Aktientoken kaufen',
    );
    await expect(page.locator('#ok-title')).toHaveText('Promo-Code');
    await expect(page.locator('#ok-body')).toHaveText(
      'Mit dem Code EVT1 schenken wir Ihnen 20 Token dazu.',
    );
    // The steps are read first: the result below them does not take focus.
    await expect(page.locator('#ok-title')).not.toBeFocused();
    await expect(page.locator('#ok-pitch')).toHaveCount(0);
    await expect(page.locator('#ok-copy-link')).toHaveCount(0);
    await expect(page.locator('#ok-retap')).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText(/\b(du|dein|deinen|dich)\b/i);
  });

  test('the promo landing shows the three steps in English', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ kind: 'promo', minBuyRealu: 150, campaignTextEn: 'EN text' }),
      }),
    );
    await page.goto('/promo/EVT1?lang=en');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('h1')).toHaveText('Swiss wealth protection');
    await expect(page.locator('#promo-hero-tagline')).toHaveText(
      'Simple. Secure. Independent of banks.',
    );
    await expect(page.locator('#promo-step1')).toHaveText('Step 1: Download the app');
    await expect(page.locator('#promo-step2')).toHaveText(
      'Step 2: Open the app, create a new wallet and enter the code when you register',
    );
    await expect(page.locator('#ok-code-label')).toHaveText('Your code');
    await expect(page.locator('#ok-desktop')).toHaveText(
      'Open this link on your smartphone; the app starts and applies the code.',
    );
    await expect(page.locator('#promo-step3')).toHaveText(
      'Step 3: Buy at least 150 RealUnit share tokens',
    );
    await expect(page.locator('#ok-title')).toHaveText('Promo code');
    await expect(page.locator('#ok-body')).toHaveText('EN text');
  });

  test('the promo landing on a phone offers the app button inside step 2', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ kind: 'promo', minBuyRealu: 200, campaignText: 'Aktion' }),
      }),
    );
    await forcePlatform(page, 'ios');
    await page.goto('/promo/EVT1');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#ok-code-box #ok-cta')).toBeVisible();
    await expect(page.locator('#ok-cta')).toHaveText('In der App öffnen');
    await expect(page.locator('#ok-cta')).not.toHaveAttribute('aria-describedby');
    await expect(page.locator('#ok-desktop')).toBeHidden();
  });

  test('a promo payload without action text uses the fallback body', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ kind: 'promo' }),
      }),
    );
    await page.goto('/promo/EVT1');
    await expect(page.locator('#ok-body')).toHaveText(
      'Öffnen Sie die App, um den Promo-Code zu übernehmen.',
    );
  });

  test('Smart App Banner stays generic when code= holds a foreign link', async ({ page }) => {
    await page.route('**/invite/invite.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '',
      }),
    );
    await page.goto('/invite?code=https://example.com/foo&invite=AB12CD&mock=1');
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010',
    );
  });

  test('Smart App Banner stays generic when a nested link holds a foreign code=', async ({
    page,
  }) => {
    await page.route('**/invite/invite.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '',
      }),
    );
    await page.goto(
      '/invite?utm_content=' +
        encodeURIComponent(
          'https://realunit.app/invite?code=https://example.com/foo&invite=AB12CD',
        ) +
        '&mock=1',
    );
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010',
    );
  });

  test('Smart App Banner skips a campaign utm_content and uses a later wrapper key', async ({
    page,
  }) => {
    await page.route('**/invite/invite.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '',
      }),
    );
    await page.goto(
      '/invite?utm_content=summer-sale&link=' +
        encodeURIComponent('https://realunit.app/invite/AB12CD') +
        '&mock=1',
    );
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010, app-argument=realunit-wallet://invite/AB12CD',
    );
  });

  test('Smart App Banner unwraps email link= but no other scheme in utm_content', async ({
    page,
  }) => {
    await page.route('**/invite/invite.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '',
      }),
    );
    await page.goto(
      '/invite?link=' + encodeURIComponent('https://realunit.app/invite/AB12CD') + '&mock=1',
    );
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010, app-argument=realunit-wallet://invite/AB12CD',
    );
    await page.goto(
      '/invite?utm_content=' + encodeURIComponent('ios-app://6759720010/invite/AB12CD') + '&mock=1',
    );
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010',
    );
    await page.goto('/invite?link=hello&mock=1');
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010',
    );
  });

  test('Smart App Banner carries the code before invite.js runs', async ({ page }) => {
    await page.route('**/invite/invite.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '',
      }),
    );
    await page.goto('/invite/AB12CD?mock=1');
    await expect(page.locator('script[src="/js/invite-banner.js"]')).toHaveCount(1);
    await expect(page.locator('meta[name="format-detection"]')).toHaveAttribute(
      'content',
      'telephone=no, date=no',
    );
    await expect(page.locator('#ok-code')).toHaveAttribute('x-apple-data-detectors', 'false');
    await expect(page.locator('#ok-body')).toHaveAttribute('x-apple-data-detectors', 'false');
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010, app-argument=realunit-wallet://invite/AB12CD',
    );
    await page.goto('/promo/EVT1?mock=1');
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010, app-argument=realunit-wallet://promo/EVT1',
    );
  });

  test('without the head banner script the HTML already carries app-argument', async ({ page }) => {
    await page.route('**/js/invite-banner.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '',
      }),
    );
    await page.route('**/invite/invite.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '',
      }),
    );
    await page.goto('/invite/AB12CD?mock=1');
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute(
      'content',
      'app-id=6759720010, app-argument=realunit-wallet://invite/AB12CD',
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      /\/invite\/AB12CD$/,
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      'content',
      /\/invite\/AB12CD$/,
    );
    await expect(page.locator('a[data-store="play"]')).toHaveAttribute(
      'href',
      /referrer=invite%3DAB12CD/,
    );
    await expect(page.locator('link[rel="alternate"][data-android-app]')).toHaveAttribute(
      'href',
      'android-app://swiss.realunit.app/https/realunit.app/invite/AB12CD',
    );
    await expect(page.locator('link[rel="alternate"][data-ios-app]')).toHaveAttribute(
      'href',
      'ios-app://6759720010/realunit-wallet/invite/AB12CD',
    );
    await expect(page.locator('meta[name="twitter:url"]')).toHaveAttribute(
      'content',
      /\/invite\/AB12CD$/,
    );
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
      'content',
      'RealUnit',
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'RealUnit — Einladung AB12CD',
    );
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
      'content',
      'RealUnit — Einladung AB12CD',
    );
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute(
      'content',
      'RealUnit — Einladung AB12CD',
    );
    await expect(page.locator('meta[name="twitter:image:alt"]')).toHaveAttribute(
      'content',
      'RealUnit — Einladung AB12CD',
    );
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      'content',
      'Öffne die RealUnit-App mit dem Code AB12CD.',
    );
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute(
      'content',
      'Öffne die RealUnit-App mit dem Code AB12CD.',
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      'Öffne die RealUnit-App mit dem Code AB12CD.',
    );
    await expect(page.locator('meta[property="al:ios:url"]')).toHaveAttribute(
      'content',
      'realunit-wallet://invite/AB12CD',
    );
    await expect(page.locator('meta[property="al:ios:app_store_id"]')).toHaveAttribute(
      'content',
      '6759720010',
    );
    await expect(page.locator('meta[property="al:android:package"]')).toHaveAttribute(
      'content',
      'swiss.realunit.app',
    );
    await expect(page.locator('meta[property="al:android:class"]')).toHaveAttribute(
      'content',
      'swiss.realunit.app.MainActivity',
    );
    await expect(page.locator('meta[property="al:android:url"]')).toHaveAttribute(
      'content',
      'realunit-wallet://invite/AB12CD',
    );
    await expect(page.locator('meta[property="al:web:url"]')).toHaveAttribute(
      'content',
      /\/invite\/AB12CD$/,
    );
    await expect(page.locator('meta[name="twitter:app:url:iphone"]')).toHaveAttribute(
      'content',
      'realunit-wallet://invite/AB12CD',
    );
    await expect(page.locator('meta[name="twitter:app:id:iphone"]')).toHaveAttribute(
      'content',
      '6759720010',
    );
    await expect(page.locator('meta[name="twitter:app:url:googleplay"]')).toHaveAttribute(
      'content',
      'realunit-wallet://invite/AB12CD',
    );
    await expect(page.locator('meta[name="twitter:app:id:googleplay"]')).toHaveAttribute(
      'content',
      'swiss.realunit.app',
    );
    await expect(page.locator('meta[name="twitter:app:country"]')).toHaveAttribute('content', 'CH');
    await page.goto('/invite/AB12CD?mock=1&lang=en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_GB');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'RealUnit — Invitation AB12CD',
    );
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute(
      'content',
      'RealUnit — Invitation AB12CD',
    );
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      'content',
      'Open the RealUnit app with code AB12CD.',
    );
  });

  test('?mock=1 does not call the API and greets the invitee', async ({ page }) => {
    const calls = [];
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      calls.push(route.request().url());
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
    });
    await page.goto('/invite/AB12CD?mock=1');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#ok-title')).toHaveText('Hey Alice');
    expect(calls).toEqual([]);
  });

  test('?mock=fallback uses nameless invite and promo copy without calling the API', async ({
    page,
  }) => {
    const calls = [];
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      calls.push(route.request().url());
      route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.goto('/invite/AB12CD?mock=fallback');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#ok-title')).toHaveText('Du bist eingeladen');
    await expect(page.locator('#ok-body')).toHaveText('Du bist zu RealUnit eingeladen.');
    await page.goto('/promo/EVT1?mock=fallback');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('#ok-title')).toHaveText('Promo-Code');
    await expect(page.locator('#ok-body')).toHaveText(
      'Öffnen Sie die App, um den Promo-Code zu übernehmen.',
    );
    expect(calls).toEqual([]);
  });

  test('?mock=loading stays on the loading state and does not call the API', async ({ page }) => {
    const calls = [];
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      calls.push(route.request().url());
      route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.goto('/invite/AB12CD?mock=loading');
    await expect(page.locator('#state-loading')).toBeVisible();
    await expect(page.locator('#loading-title')).toHaveText('Einladung wird geladen…');
    await page.goto('/promo/EVT1?mock=loading');
    await expect(page.locator('#state-loading')).toBeVisible();
    await expect(page.locator('#loading-title')).toHaveText('Promo-Code wird geladen…');
    expect(calls).toEqual([]);
  });

  test('?mock=spent shows already-used copy without calling the API', async ({ page }) => {
    const calls = [];
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      calls.push(route.request().url());
      route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.goto('/invite/AB12CD?mock=spent');
    await expect(page.locator('#state-invalid')).toBeVisible();
    await expect(page.locator('#invalid-title')).toHaveText('Code bereits eingelöst');
    await expect(page.locator('#invalid-body')).toHaveText(/bereits verwendet/);
    await page.goto('/invite/AB12CD?mock=spent&lang=en');
    await expect(page.locator('#invalid-title')).toHaveText('Code already used');
    await page.goto('/promo/EVT1?mock=spent&lang=de');
    await expect(page.locator('#state-invalid')).toBeVisible();
    await expect(page.locator('#invalid-title')).toHaveText('Code bereits eingelöst');
    await expect(page.locator('#invalid-body')).toHaveText(/bereits verwendet/);
    expect(calls).toEqual([]);
  });

  test('?mock=invalid and ?mock=unavailable skip the API', async ({ page }) => {
    const calls = [];
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      calls.push(route.request().url());
      route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.goto('/invite/AB12CD?mock=invalid');
    await expect(page.locator('#state-invalid')).toBeVisible();
    await expect(page.locator('#invalid-home')).toHaveText('Zur Startseite');
    await page.goto('/invite/AB12CD?mock=invalid&lang=en');
    await expect(page.locator('#invalid-home')).toHaveText('Back to homepage');
    await expect(page.locator('#invalid-home')).toHaveAttribute('href', '/');
    await page.goto('/promo/EVT1?mock=unavailable');
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await expect(page.locator('#unavailable-home')).toHaveText('Zur Startseite');
    await page.goto('/promo/EVT1?mock=unavailable&lang=en');
    await expect(page.locator('#unavailable-home')).toHaveText('Back to homepage');
    await expect(page.locator('#unavailable-home')).toHaveAttribute('href', '/');
    expect(calls).toEqual([]);
  });

  test('promo mock copy includes the 200 REALU first-purchase floor', async ({ page }) => {
    await page.goto('/promo/EVT1?mock=1');
    await expect(page.locator('#ok-body')).toHaveText(/mindestens 200 RealUnit-Aktientoken/);
    await expect(page.locator('#ok-body')).toHaveText(/begrenzt auf 100 Einlösungen/);
  });

  test('promo mock with lang=en uses campaignTextEn', async ({ page }) => {
    await page.goto('/promo/EVT1?mock=1&lang=en');
    await expect(page.locator('#ok-body')).toHaveText(/at least 200 RealUnit share tokens/);
    await expect(page.locator('#ok-body')).toHaveText(/limited to 100 redemptions/);
  });

  test('English landings localize store badge labels', async ({ page }) => {
    await page.goto('/invite/AB12CD?mock=1&lang=en');
    await expect(page.locator('#state-ok')).toBeVisible();
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_GB');
    await expect(page.locator('meta[property="og:locale:alternate"]')).toHaveAttribute(
      'content',
      'de_CH',
    );
    await expect(page.locator('nav.stores')).toHaveAttribute('aria-label', 'Download the app');
    await expect(page.locator('a[data-store="apple"]')).toHaveAttribute(
      'aria-label',
      'Get RealUnit on the App Store',
    );
    await expect(page.locator('a[data-store="play"]')).toHaveAttribute(
      'aria-label',
      'Get RealUnit on Google Play',
    );
    await expect(page.locator('a[data-store="apple"] img')).toHaveAttribute('alt', '');
    await expect(page.locator('a[data-store="play"] img')).toHaveAttribute('alt', '');
  });

  test('a plain-text "Cannot GET" 404 is unavailable, not invalid', async ({ page }) => {
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 404,
        contentType: 'text/html; charset=utf-8',
        body: 'Cannot GET /v1/realunit/referral/code/TEST',
      }),
    );
    await page.goto('/invite/TEST');
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await expect(page.locator('#state-invalid')).toBeHidden();
  });

  test('the promo action text is rendered verbatim, not trimmed', async ({ page }) => {
    const padded = '  20 REALU extra - jetzt einloesen  ';
    await page.route(REFERRAL_CODE_ENDPOINT, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ kind: 'promo', actionText: padded }),
      }),
    );
    await page.goto('/promo/EVT1');
    await expect(page.locator('#ok-body')).toBeVisible();
    expect(await page.locator('#ok-body').textContent()).toBe(padded);
  });

  test('a 200 response with a non-JSON body is unavailable, not a false success', async ({
    page,
  }) => {
    let routeHits = 0;
    await page.route(REFERRAL_CODE_ENDPOINT, (route) => {
      routeHits += 1;
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<html><body>proxy error</body></html>',
      });
    });
    await page.goto('/invite/TEST');
    await expect(page.locator('#state-unavailable')).toBeVisible();
    await expect(page.locator('#ok-body')).toBeHidden();
    expect(routeHits).toBeGreaterThan(0);
  });
});
