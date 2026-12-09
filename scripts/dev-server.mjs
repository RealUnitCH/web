import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  injectLandingFromRequestUrl,
  servedLandingKind,
  shouldRewriteItunesBanner,
} from '../functions/lib/itunes-banner.js';
import { PORT } from '../tests/pages.mjs';

// Cloudflare Pages serves the contents of public/ at the site root. Mirror that
// here so the test suite and local preview exercise the same URLs as production.
const root = resolve(fileURLToPath(new URL('../public', import.meta.url)));
const port = process.env.PORT ? Number(process.env.PORT) : PORT;

const mimeTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.ico', 'image/x-icon'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.xml', 'application/xml; charset=utf-8'],
]);

const notFoundPage = join(root, '404.html');

function send(response, status, body = '') {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
  response.end(body);
}

// Mirror functions/_middleware.js: Safari snapshots apple-itunes-app,
// og:url, and og:title from the HTML bytes. Rewrite those from the
// request URL so local preview and Playwright match Cloudflare Pages.
function sendHtml(response, filePath, requestUrl, method) {
  const html = readFileSync(filePath, 'utf8');
  let pathname = '/';
  try {
    pathname = new URL(requestUrl, `http://127.0.0.1:${port}`).pathname;
  } catch {
    pathname = String(requestUrl || '/').split('?')[0];
  }
  const body = shouldRewriteItunesBanner(pathname)
    ? injectLandingFromRequestUrl(html, requestUrl)
    : html;
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  if (method === 'HEAD') {
    response.end();
    return;
  }
  response.end(body);
}

// Serve the custom 404 page with a real 404 status, exactly as Cloudflare Pages
// does for an unmatched path.
function sendNotFound(response) {
  if (existsSync(notFoundPage) && statSync(notFoundPage).isFile()) {
    response.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    createReadStream(notFoundPage).pipe(response);
    return;
  }
  send(response, 404, 'Not Found');
}

// The request path as a file name. A path that does not percent-decode names
// no file; it is left as it came, so a landing link the referral rule rejects
// (say /invite/AB%2) still reaches the landing instead of crashing the server.
function requestPathname(url) {
  const pathname = new URL(url, `http://127.0.0.1:${port}`).pathname;
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

function resolveRequestPath(url) {
  const pathname = requestPathname(url);
  const cleanPath = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const filePath = join(root, cleanPath === '/' ? 'index.html' : cleanPath);
  const resolved = resolve(filePath);

  if (!resolved.startsWith(root)) {
    return null;
  }

  if (existsSync(resolved) && statSync(resolved).isDirectory()) {
    return join(resolved, 'index.html');
  }

  return resolved;
}

createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    send(response, 405, 'Method Not Allowed');
    return;
  }

  const originalUrl = request.url || '/';
  const pathname = new URL(originalUrl, `http://127.0.0.1:${port}`).pathname;
  // The website serves a landing only for the literal paths
  // (docs/referral-link-rule.md, R2). The file lookup below decodes the path,
  // so an escaped kind such as /%70romo/ would find the shell: answer it with
  // the 404 page instead, as the edge does.
  if (!servedLandingKind(pathname) && servedLandingKind(requestPathname(originalUrl))) {
    sendNotFound(response);
    return;
  }
  const filePath = resolveRequestPath(originalUrl);

  if (!filePath || !existsSync(filePath) || !statSync(filePath).isFile()) {
    const kind = servedLandingKind(pathname);
    if (kind) {
      request.url = `/${kind}/index.html`;
    }
    if (request.url === '/invite/index.html' || request.url === '/promo/index.html') {
      const rewritten = resolveRequestPath(request.url);
      if (rewritten && existsSync(rewritten) && statSync(rewritten).isFile()) {
        sendHtml(response, rewritten, originalUrl, request.method);
        return;
      }
    }
    sendNotFound(response);
    return;
  }

  if (extname(filePath) === '.html') {
    sendHtml(response, filePath, originalUrl, request.method);
    return;
  }

  response.writeHead(200, {
    'content-type': mimeTypes.get(extname(filePath)) || 'application/octet-stream',
  });

  if (request.method === 'HEAD') {
    response.end();
    return;
  }

  createReadStream(filePath).pipe(response);
}).listen(port, '127.0.0.1', () => {
  console.log(`Serving ${root} on http://127.0.0.1:${port}`);
});
