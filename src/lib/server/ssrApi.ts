/**
 * How the website's server talks to the API while rendering pages.
 *
 * Pure logic only (no $env, no SvelteKit imports) so it can be unit-tested;
 * hooks.server.ts reads the environment and wires it in.
 *
 *  - Private network: calls go straight to BACKEND_ORIGIN (Docker network or
 *    loopback), never out through the public domain.
 *  - Identification: the internal key is attached only to calls bound for
 *    BACKEND_ORIGIN, so it can never travel to any other host. The API uses it
 *    for rate limiting only; it is not a login.
 *  - Deduplication: identical public content calls made at the same moment
 *    share one upstream request.
 *  - Safe caching: anonymous public content (the same routes the API itself
 *    caches) is kept for a few seconds; nothing with a login, a cookie being
 *    set, or private/no-store caching is ever kept.
 *  - Overload protection: a cap on calls in flight with a bounded, timed
 *    queue; beyond it the render fails fast (the page answers 503) instead of
 *    piling up.
 *  - Per-visitor page limit: a token bucket per client address, so one abusive
 *    client cannot spend everyone's API budget.
 */

export const INTERNAL_KEY_HEADER = 'x-goldfinch-internal-key';
export const INTERNAL_CLIENT_IP_HEADER = 'x-goldfinch-client-ip';
export const MIN_INTERNAL_KEY_LENGTH = 32;

/** Same list as the API's own public cache (backend middleware/public-cache). */
const PUBLIC_CONTENT_PREFIXES = [
  '/api/tours',
  '/api/tour-inclusions',
  '/api/tour-exclusions',
  '/api/tour-images',
  '/api/itineraries',
  '/api/pricing-options',
  '/api/categories',
  '/api/translations',
  '/api/destinations',
  '/api/lodges',
  '/api/activities',
  '/api/trip-points',
  '/api/safety-topics',
  '/api/travel-styles',
  '/api/safari-packages',
  '/api/comparisons',
  '/api/blog',
  '/api/blog-categories',
  '/api/blog-topic-groups',
  '/api/gallery',
  '/api/testimonials',
  '/api/specialists',
  '/api/faqs',
  '/api/homepage',
  '/api/public',
  '/api/branding',
  '/api/reviews',
  '/api/migration-calendar',
  '/api/redirects',
  '/api/page-seo'
];

/** Under a prefix above, but every visit has to reach the API: each use of a redirect is counted. */
const NEVER_SHARED = '/api/redirects/resolve';

export const isPublicContentPath = (pathname: string): boolean =>
  pathname !== NEVER_SHARED &&
  PUBLIC_CONTENT_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/**
 * True for an address on the public internet. Loopback, private, link-local,
 * carrier-grade NAT and unique-local addresses are not: seeing one as "the
 * client" means the address header is not set up (everyone would look the
 * same), so such requests are not limited per client.
 */
export const isPublicAddress = (address: string | null | undefined): boolean => {
  if (!address) return false;
  let ip = address.trim().toLowerCase();
  if (ip.startsWith('::ffff:') && ipv4.test(ip.slice(7))) ip = ip.slice(7);
  const v4 = ip.match(ipv4);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if ([a, b, Number(v4[3]), Number(v4[4])].some((part) => part > 255)) return false;
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  if (!ip.includes(':') || !/^[0-9a-f:]+$/.test(ip)) return false;
  return !(ip === '::' || ip === '::1' || /^f[cd]/.test(ip) || /^fe[89ab]/.test(ip) || /^ff/.test(ip));
};

/**
 * The key a visitor is limited under: an IPv4 address as is, an IPv6 address
 * by its /64 (one household or server usually holds a whole /64, so per-/128
 * buckets would let it rotate freely), and an IPv4-mapped IPv6 address as IPv4.
 */
export const clientKey = (address: string): string => {
  const ip = address.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const mapped = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) return mapped[1];
  if (!ip.includes(':')) return ip;
  const [head, tail = ''] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = ip.includes('::') && tail ? tail.split(':') : [];
  const groups = ip.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  return `${groups.slice(0, 4).map((group) => (parseInt(group || '0', 16) || 0).toString(16)).join(':')}::/64`;
};

/** Settle with `promise`, or reject as soon as `signal` aborts, without cancelling the promise. */
const untilAborted = <T>(promise: Promise<T>, signal: AbortSignal | null | undefined): Promise<T> => {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      }
    );
  });
};

export class BusyError extends Error {
  readonly status = 503;
  constructor(message = 'The website is busy. Please retry shortly.') {
    super(message);
  }
}

/** A cap on concurrent work with a bounded queue and a wait limit. */
export class Semaphore {
  private active = 0;
  private readonly queue: Array<{ grant: () => void; timer: ReturnType<typeof setTimeout> }> = [];

  constructor(
    private readonly maxConcurrent: number,
    private readonly maxQueue: number,
    private readonly maxWaitMs: number
  ) {}

  get inFlight() {
    return this.active;
  }

  get waiting() {
    return this.queue.length;
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await task();
    } finally {
      this.release();
    }
  }

  private acquire(): Promise<void> {
    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return Promise.resolve();
    }
    if (this.queue.length >= this.maxQueue) return Promise.reject(new BusyError());
    return new Promise((resolve, reject) => {
      const entry = {
        grant: () => {
          clearTimeout(entry.timer);
          this.active += 1;
          resolve();
        },
        timer: setTimeout(() => {
          const index = this.queue.indexOf(entry);
          if (index >= 0) this.queue.splice(index, 1);
          reject(new BusyError());
        }, this.maxWaitMs)
      };
      this.queue.push(entry);
    });
  }

  private release() {
    this.active -= 1;
    const next = this.queue.shift();
    if (next) next.grant();
  }
}

type Stored = { status: number; statusText: string; headers: Array<[string, string]>; body: ArrayBuffer };

const DROP_RESPONSE_HEADERS = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie']);

const NULL_BODY_STATUS = new Set([101, 103, 204, 205, 304]);

const toResponse = (stored: Stored) =>
  new Response(NULL_BODY_STATUS.has(stored.status) ? null : stored.body.slice(0), {
    status: stored.status,
    statusText: stored.statusText,
    headers: stored.headers
  });

const store = async (res: Response): Promise<Stored> => ({
  status: res.status,
  statusText: res.statusText,
  headers: [...res.headers].filter(([name]) => !DROP_RESPONSE_HEADERS.has(name.toLowerCase())),
  body: await res.arrayBuffer()
});

const keepable = (res: Response, bytes: number, maxEntryBytes: number) => {
  if (res.status !== 200 || bytes > maxEntryBytes) return false;
  if (res.headers.has('set-cookie')) return false;
  if (/\b(private|no-store)\b/i.test(res.headers.get('cache-control') ?? '')) return false;
  return /\bjson\b/i.test(res.headers.get('content-type') ?? '');
};

export type SsrApiOptions = {
  backendOrigin: string;
  internalKey?: string | null;
  maxConcurrent: number;
  maxQueue: number;
  maxWaitMs: number;
  timeoutMs: number;
  cacheTtlMs: number;
  cacheMaxEntries?: number;
  cacheMaxEntryBytes?: number;
  cacheMaxTotalBytes?: number;
  /** The platform fetch (injected for tests). */
  fetchImpl?: typeof fetch;
  now?: () => number;
};

export const createSsrApi = (options: SsrApiOptions) => {
  const backend = new URL(options.backendOrigin);
  const key = (options.internalKey ?? '').trim();
  const internalKey = key.length >= MIN_INTERNAL_KEY_LENGTH ? key : null;
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now;
  const gate = new Semaphore(options.maxConcurrent, options.maxQueue, options.maxWaitMs);
  const maxEntries = options.cacheMaxEntries ?? 400;
  const maxEntryBytes = options.cacheMaxEntryBytes ?? 1024 * 1024;
  const maxTotalBytes = options.cacheMaxTotalBytes ?? 24 * 1024 * 1024;
  const cache = new Map<string, Stored & { expires: number }>();
  let cacheBytes = 0;
  const pending = new Map<string, Promise<Stored>>();
  const stats = { upstream: 0, cacheHits: 0, coalesced: 0 };

  const forget = (url: string) => {
    const entry = cache.get(url);
    if (!entry) return;
    cacheBytes -= entry.body.byteLength;
    cache.delete(url);
  };

  const remember = (url: string, stored: Stored) => {
    if (options.cacheTtlMs <= 0) return;
    forget(url);
    for (const oldest of cache.keys()) {
      if (cache.size < maxEntries && cacheBytes + stored.body.byteLength <= maxTotalBytes) break;
      forget(oldest);
    }
    cache.set(url, { ...stored, expires: now() + options.cacheTtlMs });
    cacheBytes += stored.body.byteLength;
  };

  /** Is this URL the API, reached privately? Only such requests ever carry the key. */
  const isBackend = (url: URL) => url.origin === backend.origin;

  /** Send one request upstream under the concurrency cap, with a time limit. */
  const send = (request: Request) =>
    gate.run(async () => {
      stats.upstream += 1;
      // A plain timer rather than AbortSignal.timeout(), whose timer does not
      // keep the process alive and so cannot be relied on in every runtime.
      const timeout = new AbortController();
      const timer = setTimeout(
        () => timeout.abort(new DOMException(`The API did not answer within ${options.timeoutMs} ms.`, 'TimeoutError')),
        options.timeoutMs
      );
      try {
        return await fetchImpl(new Request(request, { signal: AbortSignal.any([request.signal, timeout.signal]) }));
      } finally {
        clearTimeout(timer);
      }
    });

  return {
    stats,
    get inFlight() {
      return gate.inFlight;
    },
    get waiting() {
      return gate.waiting;
    },

    /** The same request, addressed to BACKEND_ORIGIN instead (path and query kept). */
    toBackend(url: URL): URL {
      return new URL(`${url.pathname}${url.search}`, backend);
    },

    /**
     * Fetch from the API. `clientIp` is the visitor this render is for — only
     * a public address is passed on, and only with the key.
     */
    async fetch(request: Request, clientIp?: string | null): Promise<Response> {
      const url = new URL(request.url);
      const headers = new Headers(request.headers);
      // Never forward these from anywhere else, whatever a load put on the request.
      headers.delete(INTERNAL_KEY_HEADER);
      headers.delete(INTERNAL_CLIENT_IP_HEADER);
      if (internalKey && isBackend(url)) {
        headers.set(INTERNAL_KEY_HEADER, internalKey);
        if (clientIp && isPublicAddress(clientIp)) headers.set(INTERNAL_CLIENT_IP_HEADER, clientIp);
      }
      const method = request.method.toUpperCase();
      const shareable =
        method === 'GET' && !headers.has('authorization') && isBackend(url) && isPublicContentPath(url.pathname);
      if (!shareable) return send(new Request(request, { headers }));

      // A shared request belongs to every caller that joins it, so it must not
      // carry one caller's abort signal: it runs under the internal time limit
      // only, and each caller stops waiting when its own signal aborts.
      const outgoing = new Request(request, { headers, signal: null });
      const own = request.signal;

      const cacheKey = url.href;
      const hit = cache.get(cacheKey);
      if (hit && hit.expires > now()) {
        stats.cacheHits += 1;
        return toResponse(hit);
      }
      if (hit) forget(cacheKey);

      const inFlight = pending.get(cacheKey);
      if (inFlight) {
        stats.coalesced += 1;
        return toResponse(await untilAborted(inFlight, own));
      }

      const leader = (async () => {
        const res = await send(outgoing);
        const stored = await store(res);
        if (keepable(res, stored.body.byteLength, maxEntryBytes)) remember(cacheKey, stored);
        return stored;
      })();
      pending.set(cacheKey, leader);
      const settled = leader.finally(() => {
        if (pending.get(cacheKey) === leader) pending.delete(cacheKey);
      });
      // Nobody may be left waiting on it; never let it surface as unhandled.
      settled.catch(() => undefined);
      return toResponse(await untilAborted(settled, own));
    }
  };
};

export type SsrApi = ReturnType<typeof createSsrApi>;

/**
 * Token bucket per client: `burst` requests at once, refilled at `perMinute`.
 * Memory is bounded: idle buckets are dropped, and the oldest go first when
 * the table is full.
 */
export const createClientLimiter = (options: { burst: number; perMinute: number; maxClients?: number; now?: () => number }) => {
  if (!(options.burst >= 1) || !(options.perMinute > 0)) throw new RangeError('A client limiter needs burst >= 1 and perMinute > 0.');
  const now = options.now ?? Date.now;
  const maxClients = options.maxClients ?? 50_000;
  const refillPerMs = options.perMinute / 60_000;
  const buckets = new Map<string, { tokens: number; at: number }>();

  return {
    get size() {
      return buckets.size;
    },
    /** Spend one token. Returns how long to wait when there is none. */
    take(client: string): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
      const t = now();
      let bucket = buckets.get(client);
      if (bucket) {
        bucket.tokens = Math.min(options.burst, bucket.tokens + (t - bucket.at) * refillPerMs);
        bucket.at = t;
        // Re-insert so Map order stays least-recently-used first.
        buckets.delete(client);
      } else {
        bucket = { tokens: options.burst, at: t };
        if (buckets.size >= maxClients) {
          for (const [key, value] of buckets) {
            if (buckets.size < maxClients && t - value.at < 10 * 60_000) break;
            buckets.delete(key);
          }
        }
      }
      buckets.set(client, bucket);
      if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        return { allowed: true };
      }
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((1 - bucket.tokens) / refillPerMs / 1000)) };
    }
  };
};

/** A positive integer from the environment, or the default. 0 is allowed where `allowZero`. */
export const envInt = (value: string | undefined, fallback: number, allowZero = false): number => {
  const n = Number(value);
  if (value === undefined || value.trim() === '' || !Number.isInteger(n)) return fallback;
  if (n < 0 || (n === 0 && !allowZero)) return fallback;
  return n;
};
