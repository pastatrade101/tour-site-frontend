import type { Handle, HandleFetch, RequestEvent } from '@sveltejs/kit';
import { env as privateEnv } from '$env/dynamic/private';
import { env as publicEnv } from '$env/dynamic/public';
import { DEFAULT_LOCALE, localeFromPath, stripLocale } from '$lib/i18n';
import { BusyError, clientKey, createClientLimiter, createSsrApi, envInt, isPublicAddress } from '$lib/server/ssrApi';

// Internal backend origin (server-side only — mirrors src/routes/api/[...path]).
//   • Docker Compose: reachable by service name -> http://backend:5000
//   • Single host: http://127.0.0.1:5000
// Override with BACKEND_ORIGIN when neither applies.
const backendOrigin = (privateEnv.BACKEND_ORIGIN || 'http://127.0.0.1:5000').replace(/\/+$/, '');

/**
 * Server-side API calls made while rendering (see $lib/server/ssrApi): sent
 * over the private network to BACKEND_ORIGIN with the internal key, shared when
 * identical, briefly cached when public, and capped in flight. All settings are
 * server-only environment variables; none of them reaches the browser.
 */
const ssrApi = createSsrApi({
  backendOrigin,
  internalKey: privateEnv.INTERNAL_API_KEY,
  maxConcurrent: envInt(privateEnv.SSR_API_MAX_CONCURRENCY, 24),
  maxQueue: envInt(privateEnv.SSR_API_MAX_QUEUE, 300),
  maxWaitMs: envInt(privateEnv.SSR_API_MAX_WAIT_MS, 10_000),
  timeoutMs: envInt(privateEnv.SSR_API_TIMEOUT_MS, 20_000),
  cacheTtlMs: envInt(privateEnv.SSR_API_CACHE_TTL_MS, 5_000, true)
});

/**
 * Pages per client address: a burst, then a steady rate. Only applied when the
 * client address is a public one, i.e. when the proxy's address header is set
 * up (ADDRESS_HEADER=X-Forwarded-For, XFF_DEPTH=1 behind Caddy). Without it
 * every visitor would share Caddy's address, so nobody is limited. User agents
 * are never trusted: Googlebot and AI crawlers get the same generous limit as
 * everyone, which their usual crawl rates stay well inside.
 */
const pagesPerMinute = envInt(privateEnv.PAGE_RATE_LIMIT_PER_MINUTE, 120, true);
const pageLimiter =
  pagesPerMinute > 0 ? createClientLimiter({ burst: envInt(privateEnv.PAGE_RATE_LIMIT_BURST, 60), perMinute: pagesPerMinute }) : null;

/** The visitor's public address, or null when it is not known reliably. */
const clientAddress = (event: RequestEvent): string | null => {
  try {
    const address = event.getClientAddress();
    return isPublicAddress(address) ? address : null;
  } catch {
    return null;
  }
};

// Where the browser-facing API lives: "/api" on the live site, an absolute
// URL in local development.
const publicApiBase = (publicEnv.PUBLIC_API_URL ?? '').trim();
const publicApiOrigin = /^https?:\/\//i.test(publicApiBase) ? new URL(publicApiBase).origin : null;
const isApiPath = (pathname: string) => pathname === '/api' || pathname.startsWith('/api/');

/**
 * The private address for a server-side API call, or null when the call is not
 * for the API. Only when BACKEND_ORIGIN is set explicitly: then the call goes
 * straight there instead of out through the public domain (or through this
 * app's own /api proxy route).
 */
const internalApiTarget = (url: URL, page: URL): URL | null => {
  if (!privateEnv.BACKEND_ORIGIN?.trim() || !isApiPath(url.pathname)) return null;
  if (url.origin === page.origin || url.origin === publicApiOrigin || url.origin === new URL(backendOrigin).origin) {
    return ssrApi.toBackend(url);
  }
  return null;
};

const busyResponse = () =>
  new Response(JSON.stringify({ success: false, message: 'The website is busy. Please retry shortly.', errors: [] }), {
    status: 503,
    headers: { 'content-type': 'application/json', 'retry-after': '5' }
  });

export const handleFetch: HandleFetch = async ({ event, request, fetch }) => {
  const url = new URL(request.url);
  const target = internalApiTarget(url, event.url);
  if (!target) return fetch(request);

  const headers = new Headers(request.headers);
  // A same-origin call carried the visitor's cookie and authorization (SvelteKit
  // adds them). Keep doing so, so the API applies exactly the same login and
  // session checks as before; the internal key never stands in for either.
  if (url.origin === event.url.origin && request.credentials !== 'omit') {
    const cookie = event.request.headers.get('cookie');
    if (cookie && !headers.has('cookie')) headers.set('cookie', cookie);
    const authorization = event.request.headers.get('authorization');
    if (authorization && !headers.has('authorization')) headers.set('authorization', authorization);
  }
  // SvelteKit's own fetch sends Origin on a cross-origin call and then requires
  // a matching CORS answer. This call skips that fetch, so send the Origin it
  // would have sent; the API answers with its usual CORS header and the load
  // passes the same check as before.
  if (url.origin !== event.url.origin && !headers.has('origin')) headers.set('origin', event.url.origin);
  const method = request.method.toUpperCase();
  const body = method === 'GET' || method === 'HEAD' ? undefined : await request.arrayBuffer();
  const rewritten = new Request(target, { method, headers, body, redirect: request.redirect, signal: request.signal });
  try {
    return await ssrApi.fetch(rewritten, clientAddress(event));
  } catch (cause) {
    // Over the in-flight cap: answer like a busy API, so the page says
    // "try again later" (503) instead of "not found".
    if (cause instanceof BusyError) return busyResponse();
    throw cause;
  }
};

const tooManyRequests = (retryAfterSeconds: number) =>
  new Response('Too many requests. Please slow down and try again shortly.', {
    status: 429,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': String(retryAfterSeconds), 'cache-control': 'no-store' }
  });

/**
 * Baseline security headers. Each is set only when the response does not
 * already carry it, so anything a route or the API chose stays. No
 * Content-Security-Policy: the site loads analytics, maps and media from
 * several origins, and a wrong policy would break pages silently.
 */
const SECURITY_HEADERS: [string, string][] = [
  ['strict-transport-security', 'max-age=31536000'],
  ['x-content-type-options', 'nosniff'],
  ['referrer-policy', 'strict-origin-when-cross-origin'],
  ['x-frame-options', 'SAMEORIGIN'],
  ['permissions-policy', 'camera=(), microphone=(), geolocation=()']
];

const withSecurityHeaders = (response: Response): Response => {
  for (const [name, value] of SECURITY_HEADERS) {
    if (response.headers.has(name)) continue;
    try {
      response.headers.set(name, value);
    } catch {
      // Immutable headers (a fetched response passed through): leave it as sent.
    }
  }
  return response;
};

// Never treat these as content pages worth a redirect lookup.
const SKIP_PREFIX = /^\/(api|_app|@|\.well-known)(\/|$)/;
const HAS_EXTENSION = /\.[a-z0-9]+$/i;

/**
 * SEO redirect rescue: when a GET navigation would 404, ask the backend whether
 * the path has a configured redirect (Admin → Redirects). If so, issue a real
 * 301/302 instead of showing the 404. Everything else passes through untouched;
 * if the backend is unreachable the visitor just gets the normal 404 page.
 */
export const handle: Handle = async ({ event, resolve }) => {
  if (pageLimiter && !event.isSubRequest && !/^\/(api|_app)(\/|$)/.test(event.url.pathname)) {
    const client = clientAddress(event);
    if (client) {
      const verdict = pageLimiter.take(clientKey(client));
      if (!verdict.allowed) return withSecurityHeaders(tooManyRequests(verdict.retryAfterSeconds));
    }
  }

  const locale = localeFromPath(event.url.pathname);
  const prefixed = stripLocale(event.url.pathname) !== event.url.pathname;

  // The default language is canonical without a prefix, so /en/tours is a
  // permanent redirect to /tours. Both addresses work; only one is indexable,
  // which is what keeps the default language from competing with itself.
  if (prefixed && locale === DEFAULT_LOCALE) {
    const target = stripLocale(event.url.pathname) + event.url.search;
    return withSecurityHeaders(new Response(null, { status: 301, headers: { location: target } }));
  }

  const response = await resolve(event, {
    // The document must declare the language it is actually written in —
    // screen readers, translation prompts and search engines all read it.
    transformPageChunk: ({ html }) =>
      locale === DEFAULT_LOCALE ? html : html.replace('<html lang="en"', `<html lang="${locale}"`)
  });
  // Set on the response itself, so every return below that passes it on
  // (including the 404 when no redirect matches) carries the headers.
  withSecurityHeaders(response);

  // A page that could not load its content answers 503 (see notFound.ts). Say
  // when to come back, so crawlers retry soon rather than guess. API answers
  // pass through as the API sent them.
  if (response.status === 503 && !SKIP_PREFIX.test(event.url.pathname) && !response.headers.has('retry-after')) {
    try {
      response.headers.set('retry-after', '120');
    } catch {
      // Immutable headers: the 503 alone is still correct.
    }
  }

  if (
    response.status !== 404 ||
    event.request.method !== 'GET' ||
    SKIP_PREFIX.test(event.url.pathname) ||
    HAS_EXTENSION.test(event.url.pathname)
  ) {
    return response;
  }

  try {
    const target = `${backendOrigin}/api/redirects/resolve?path=${encodeURIComponent(event.url.pathname)}&count=1`;
    const res = await ssrApi.fetch(new Request(target), clientAddress(event));
    if (!res.ok) return response;

    const body = (await res.json()) as { data?: { match?: boolean; to_path?: string; status_code?: number } };
    const hit = body?.data;

    if (hit?.match && hit.to_path && hit.to_path !== event.url.pathname) {
      const status = hit.status_code && hit.status_code >= 300 && hit.status_code < 400 ? hit.status_code : 301;
      return withSecurityHeaders(new Response(null, { status, headers: { location: hit.to_path } }));
    }
  } catch {
    // Backend unreachable — fall through to the normal 404 page.
  }

  return response;
};
