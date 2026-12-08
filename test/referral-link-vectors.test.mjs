import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import '../public/js/lib/referral-link.js';
import '../public/js/lib/invite-core.js';
import { onRequest } from '../functions/_middleware.js';
import {
  injectLandingFromRequestUrl,
  parseLandingFromUrl,
  shouldRewriteItunesBanner,
} from '../functions/lib/itunes-banner.js';

// The shared cases of docs/referral-link-rule.md. The app keeps a byte-identical
// copy; the hash pins this copy so it cannot drift from the app's silently.
const VECTORS_PATH = resolve('test/referral-link-vectors.json');
const VECTORS_SHA256 = 'ba27e6088372c61c4531736a3fa37e8a98f8784093a2a081d0f24c726b259a77';
const raw = readFileSync(VECTORS_PATH);
const vectors = JSON.parse(raw.toString('utf8'));
const webLinks = vectors.cases.filter((c) => c.type === 'link' && c.web === true);

const SHELLS = {
  invite: readFileSync(resolve('public/invite/index.html'), 'utf8'),
  promo: readFileSync(resolve('public/promo/index.html'), 'utf8'),
};
const NOT_FOUND = readFileSync(resolve('public/404.html'), 'utf8');

const expected = (c) => ({ kind: c.kind, status: c.status, code: c.code });
const withoutFragment = (input) => input.split('#')[0];
const outcome = (r) => ({
  kind: r ? r.kind : null,
  status: r ? r.status : 'none',
  code: r ? r.code : null,
});

// What the edge serves for a request: through the middleware wherever the
// Function is routed, else the rewrite the middleware answers with.
async function servedHtml(input) {
  const url = withoutFragment(input);
  const { pathname } = new URL(url);
  const kind = /^\/promo/i.test(pathname) ? 'promo' : 'invite';
  if (!shouldRewriteItunesBanner(pathname)) {
    return injectLandingFromRequestUrl(SHELLS[kind], url);
  }
  const response = await onRequest({
    request: new Request(url),
    next: () =>
      Promise.resolve(
        new Response(NOT_FOUND, {
          status: 404,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
      ),
    env: {
      ASSETS: {
        fetch: (request) =>
          Promise.resolve(
            new Response(request.url.endsWith('/promo/index.html') ? SHELLS.promo : SHELLS.invite, {
              status: 200,
              headers: { 'content-type': 'text/html; charset=utf-8' },
            }),
          ),
      },
    },
  });
  expect(response.status).toBe(200);
  return response.text();
}

const attr = (html, re) => {
  const m = re.exec(html);
  return m ? m[1] : null;
};

describe('referral link vectors', () => {
  test('the vector file is the pinned shared copy', () => {
    expect(createHash('sha256').update(raw).digest('hex')).toBe(VECTORS_SHA256);
    expect(vectors.version).toBe(1);
    expect(window.RealUnitReferralLink.VERSION).toBe(vectors.version);
    expect(webLinks.length).toBeGreaterThan(50);
  });

  describe.each(webLinks)('$id', (c) => {
    test('browser landing reads path and query', () => {
      const url = new URL(c.input);
      expect(
        outcome(window.RealUnitInvite.parseCodeFromLocation(url.pathname, url.search)),
      ).toEqual(expected(c));
    });

    test('edge reads the request URL without its fragment', () => {
      expect(outcome(parseLandingFromUrl(withoutFragment(c.input)))).toEqual(expected(c));
    });

    test('edge serves exactly that code or none', async () => {
      const html = await servedHtml(c.input);
      const banner = attr(html, /name="apple-itunes-app" content="([^"]*)"/);
      const alIos = attr(html, /property="al:ios:url" content="([^"]*)"/);
      const play = attr(html, /<a\b[^>]*data-store="play"[^>]*href="([^"]*)"/);
      const canonical = attr(html, /rel="canonical" href="([^"]*)"/);
      if (c.status === 'code') {
        const deeplink = `realunit-wallet://${c.kind}/${encodeURIComponent(c.code)}`;
        expect(banner).toBe(`app-id=6759720010, app-argument=${deeplink}`);
        expect(alIos).toBe(deeplink);
        expect(play).toContain('&referrer=' + encodeURIComponent(`${c.kind}=${c.code}`));
        expect(new URL(canonical).pathname).toBe(`/${c.kind}/${encodeURIComponent(c.code)}`);
      } else {
        expect(banner).toBe('app-id=6759720010');
        expect(alIos).toBeNull();
        expect(play).not.toContain('referrer=');
        if (c.kind) expect(new URL(canonical).pathname).toBe(`/${c.kind}`);
      }
    });
  });
});
