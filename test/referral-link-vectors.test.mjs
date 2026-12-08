import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import '../public/js/lib/referral-link.js';
import '../public/js/lib/invite-core.js';
import { onRequest } from '../functions/_middleware.js';
import { parseLandingFromUrl } from '../functions/lib/itunes-banner.js';

// The shared cases of docs/referral-link-rule.md. The app keeps a byte-identical
// copy; the hash pins this copy so it cannot drift from the app's silently.
const VECTORS_PATH = resolve('test/referral-link-vectors.json');
const VECTORS_SHA256 = '6898e8aba8a6685d7922d36c7888232dacc53d3694b1e96610f31a85b40e43e6';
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

// What the edge serves for a request: every case goes through the real
// middleware. The platform behind it answers a code-bearing path with the 404
// page, as Pages does, and the asset binding serves the two shells by name.
// A path the middleware does not own keeps the platform's answer.
async function served(input) {
  const response = await onRequest({
    request: new Request(withoutFragment(input)),
    next: () =>
      Promise.resolve(
        new Response(NOT_FOUND, {
          status: 404,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
      ),
    env: {
      ASSETS: {
        fetch: (request) => {
          const { pathname } = new URL(request.url);
          const shell =
            pathname === '/promo/index.html'
              ? SHELLS.promo
              : pathname === '/invite/index.html'
                ? SHELLS.invite
                : null;
          return Promise.resolve(
            new Response(shell || NOT_FOUND, {
              status: shell ? 200 : 404,
              headers: { 'content-type': 'text/html; charset=utf-8' },
            }),
          );
        },
      },
    },
  });
  return { status: response.status, html: await response.text() };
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

    test('the middleware serves exactly that code or none', async () => {
      const { status, html } = await served(c.input);
      const banner = attr(html, /name="apple-itunes-app" content="([^"]*)"/);
      const alIos = attr(html, /property="al:ios:url" content="([^"]*)"/);
      const play = attr(html, /<a\b[^>]*data-store="play"[^>]*href="([^"]*)"/);
      const canonical = attr(html, /rel="canonical" href="([^"]*)"/);
      if (c.status !== 'code') {
        // Nothing the edge serves names a code the rule did not find.
        expect(html).not.toMatch(/realunit-wallet:\/\/(invite|promo)\/[^"']/);
        expect(html).not.toContain('referrer=');
      }
      if (!c.kind) {
        // Not a landing: the middleware leaves the platform's 404 standing.
        expect(status).toBe(404);
        expect(html).toBe(NOT_FOUND);
        return;
      }
      expect(status).toBe(200);
      expect(html).toContain(c.kind === 'promo' ? 'id="promo-step1"' : 'id="ok-retap"');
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
        expect(new URL(canonical).pathname).toBe(`/${c.kind}`);
      }
    });
  });
});
