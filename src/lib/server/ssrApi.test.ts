import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BusyError,
  clientKey,
  createClientLimiter,
  createSsrApi,
  envInt,
  INTERNAL_CLIENT_IP_HEADER,
  INTERNAL_KEY_HEADER,
  isPublicAddress,
  isPublicContentPath,
  Semaphore
} from './ssrApi';

const KEY = 'k'.repeat(40);
const BACKEND = 'http://backend:5000';

type Seen = { url: string; method: string; headers: Record<string, string> };

/** A stand-in for the API that records what reached it. */
const fakeApi = (respond: (req: Request) => Response | Promise<Response> = () => Response.json({ ok: true })) => {
  const seen: Seen[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(input, init);
    seen.push({ url: req.url, method: req.method, headers: Object.fromEntries(req.headers) });
    return respond(req);
  }) as typeof fetch;
  return { seen, fetchImpl };
};

const api = (overrides: Partial<Parameters<typeof createSsrApi>[0]> = {}, fake = fakeApi()) => ({
  fake,
  client: createSsrApi({
    backendOrigin: BACKEND,
    internalKey: KEY,
    maxConcurrent: 4,
    maxQueue: 100,
    maxWaitMs: 1_000,
    timeoutMs: 1_000,
    cacheTtlMs: 5_000,
    fetchImpl: fake.fetchImpl,
    ...overrides
  })
});

describe('addresses and paths', () => {
  it('only public internet addresses count as a client address', () => {
    for (const ip of ['8.8.8.8', '66.249.66.1', '203.0.113.5', '2a00:1450:4001::1', '::ffff:8.8.4.4']) assert.equal(isPublicAddress(ip), true, ip);
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.18.0.1', '192.168.0.10', '100.64.0.1', '169.254.1.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '999.1.1.1', 'nonsense', '', null]) {
      assert.equal(isPublicAddress(ip), false, String(ip));
    }
  });

  it('limits an IPv6 visitor by its /64 and an IPv4-mapped one as IPv4', () => {
    assert.equal(clientKey('8.8.8.8'), '8.8.8.8');
    assert.equal(clientKey('::ffff:8.8.4.4'), '8.8.4.4');
    assert.equal(clientKey('2a00:1450:4001:81a::200e'), '2a00:1450:4001:81a::/64');
    assert.equal(clientKey('2a00:1450:4001:81a:1:2:3:4'), '2a00:1450:4001:81a::/64');
    assert.equal(clientKey('2A00:1450:4001:081A:ffff::1'), '2a00:1450:4001:81a::/64');
    assert.equal(clientKey('2a00:1450::1'), '2a00:1450:0:0::/64');
  });

  it('shares only the public content routes the API itself caches', () => {
    assert.equal(isPublicContentPath('/api/tours'), true);
    assert.equal(isPublicContentPath('/api/tours/serengeti'), true);
    assert.equal(isPublicContentPath('/api/public/settings'), true);
    assert.equal(isPublicContentPath('/api/quotations/public/abc'), false);
    assert.equal(isPublicContentPath('/api/plan-drafts/abc'), false);
    assert.equal(isPublicContentPath('/api/trip/session'), false);
    assert.equal(isPublicContentPath('/api/toursx'), false);
    assert.equal(isPublicContentPath('/api/redirects/resolve'), false);
  });

  it('reads integers from the environment with safe fallbacks', () => {
    assert.equal(envInt('25', 1), 25);
    assert.equal(envInt(undefined, 7), 7);
    assert.equal(envInt('', 7), 7);
    assert.equal(envInt('-3', 7), 7);
    assert.equal(envInt('2.5', 7), 7);
    assert.equal(envInt('0', 7), 7);
    assert.equal(envInt('0', 7, true), 0);
  });
});

describe('the internal key', () => {
  it('goes only to the private API address, with the visitor address', async () => {
    const { client, fake } = api();
    await client.fetch(new Request(`${BACKEND}/api/tours`), '203.0.113.5');
    await client.fetch(new Request('https://elsewhere.example/api/tours'), '203.0.113.5');
    assert.equal(fake.seen[0].headers[INTERNAL_KEY_HEADER], KEY);
    assert.equal(fake.seen[0].headers[INTERNAL_CLIENT_IP_HEADER], '203.0.113.5');
    assert.equal(fake.seen[1].headers[INTERNAL_KEY_HEADER], undefined);
    assert.equal(fake.seen[1].headers[INTERNAL_CLIENT_IP_HEADER], undefined);
  });

  it('never forwards a private or missing visitor address', async () => {
    const { client, fake } = api();
    await client.fetch(new Request(`${BACKEND}/api/tours?a=1`), '172.18.0.1');
    await client.fetch(new Request(`${BACKEND}/api/tours?a=2`), null);
    assert.equal(fake.seen[0].headers[INTERNAL_CLIENT_IP_HEADER], undefined);
    assert.equal(fake.seen[1].headers[INTERNAL_CLIENT_IP_HEADER], undefined);
    assert.equal(fake.seen[1].headers[INTERNAL_KEY_HEADER], KEY);
  });

  it('replaces anything a caller put in those headers', async () => {
    const { client, fake } = api();
    await client.fetch(
      new Request('https://elsewhere.example/x', { headers: { [INTERNAL_KEY_HEADER]: 'forged', [INTERNAL_CLIENT_IP_HEADER]: '1.2.3.4' } })
    );
    await client.fetch(new Request(`${BACKEND}/api/lodges`, { headers: { [INTERNAL_KEY_HEADER]: 'forged' } }));
    assert.equal(fake.seen[0].headers[INTERNAL_KEY_HEADER], undefined);
    assert.equal(fake.seen[0].headers[INTERNAL_CLIENT_IP_HEADER], undefined);
    assert.equal(fake.seen[1].headers[INTERNAL_KEY_HEADER], KEY);
  });

  it('is not sent at all when shorter than 32 characters', async () => {
    const { client, fake } = api({ internalKey: 'too-short' });
    await client.fetch(new Request(`${BACKEND}/api/tours`), '203.0.113.5');
    assert.equal(fake.seen[0].headers[INTERNAL_KEY_HEADER], undefined);
    assert.equal(fake.seen[0].headers[INTERNAL_CLIENT_IP_HEADER], undefined);
  });

  it('rewrites a public API address to the private one, keeping path and query', () => {
    const { client } = api();
    assert.equal(client.toBackend(new URL('https://goldfinch-adventures.com/api/tours?locale=de&limit=6')).href, `${BACKEND}/api/tours?locale=de&limit=6`);
  });
});

describe('sharing and caching', () => {
  it('sends identical concurrent public calls upstream once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const fake = fakeApi(async () => {
      await gate;
      return Response.json({ items: [1, 2, 3] });
    });
    const { client } = api({}, fake);
    const calls = Array.from({ length: 10 }, () => client.fetch(new Request(`${BACKEND}/api/categories?limit=30`)));
    await new Promise((r) => setTimeout(r, 10));
    release();
    const bodies = await Promise.all((await Promise.all(calls)).map((res) => res.json()));
    assert.equal(fake.seen.length, 1);
    assert.equal(client.stats.coalesced, 9);
    for (const body of bodies) assert.deepEqual(body, { items: [1, 2, 3] });
  });

  it('a caller that gives up does not cancel the shared call for the others', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { client, fake } = api({}, fakeApi(async () => {
      await gate;
      return Response.json({ ok: true });
    }));
    const quitter = new AbortController();
    const first = client.fetch(new Request(`${BACKEND}/api/tours`, { signal: quitter.signal }));
    const second = client.fetch(new Request(`${BACKEND}/api/tours`));
    quitter.abort(new Error('visitor left'));
    await assert.rejects(first, /visitor left/);
    release();
    const res = await second;
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(fake.seen.length, 1);
  });

  it('keeps public content for the cache lifetime, then asks again', async () => {
    let t = 1_000;
    const { client, fake } = api({ now: () => t });
    await client.fetch(new Request(`${BACKEND}/api/homepage`));
    t += 4_000;
    const second = await client.fetch(new Request(`${BACKEND}/api/homepage`));
    assert.deepEqual(await second.json(), { ok: true });
    assert.equal(fake.seen.length, 1);
    t += 2_000;
    await client.fetch(new Request(`${BACKEND}/api/homepage`));
    assert.equal(fake.seen.length, 2);
  });

  it('never keeps a call with a login, a private route, a write, an error, a cookie or private caching', async () => {
    const responses: Record<string, () => Response> = {
      '/api/blog/error': () => Response.json({ ok: false }, { status: 500 }),
      '/api/blog/cookie': () => new Response('{}', { headers: { 'content-type': 'application/json', 'set-cookie': 'a=b' } }),
      '/api/blog/private': () => new Response('{}', { headers: { 'content-type': 'application/json', 'cache-control': 'private' } }),
      '/api/blog/html': () => new Response('<p>', { headers: { 'content-type': 'text/html' } })
    };
    const fake = fakeApi((req) => (responses[new URL(req.url).pathname] ?? (() => Response.json({ ok: true })))());
    const { client } = api({}, fake);
    const twice = async (make: () => Request) => {
      await client.fetch(make());
      await client.fetch(make());
    };
    await twice(() => new Request(`${BACKEND}/api/tours`, { headers: { authorization: 'Bearer editor' } }));
    await twice(() => new Request(`${BACKEND}/api/quotations/public/token-1`));
    await twice(() => new Request(`${BACKEND}/api/tours`, { method: 'POST', body: '{}' }));
    for (const path of Object.keys(responses)) await twice(() => new Request(`${BACKEND}${path}`));
    assert.equal(fake.seen.length, 14);
    // The login went through unchanged.
    assert.equal(fake.seen[0].headers.authorization, 'Bearer editor');
  });

  it('turns the cache off with a lifetime of 0', async () => {
    const { client, fake } = api({ cacheTtlMs: 0 });
    await client.fetch(new Request(`${BACKEND}/api/faqs`));
    await client.fetch(new Request(`${BACKEND}/api/faqs`));
    assert.equal(fake.seen.length, 2);
  });
});

describe('overload protection', () => {
  it('caps calls in flight, queues a bounded number, and refuses the rest', async () => {
    const gate = new Semaphore(2, 1, 1_000);
    const releases: Array<() => void> = [];
    const hold = () => gate.run(() => new Promise<void>((resolve) => releases.push(resolve)));
    const running = [hold(), hold()];
    const queued = hold();
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(gate.inFlight, 2);
    assert.equal(gate.waiting, 1);
    await assert.rejects(hold(), BusyError);
    releases.splice(0).forEach((release) => release());
    await Promise.all(running);
    await new Promise((r) => setTimeout(r, 5));
    releases.splice(0).forEach((release) => release());
    await queued;
    assert.equal(gate.inFlight, 0);
  });

  it('gives up waiting in the queue after the wait limit', async () => {
    const gate = new Semaphore(1, 5, 30);
    let release!: () => void;
    const first = gate.run(() => new Promise<void>((resolve) => (release = resolve)));
    await assert.rejects(gate.run(async () => 'never'), BusyError);
    release();
    await first;
  });

  it('times out a call the API never answers', async () => {
    const fake = fakeApi(
      (req) =>
        new Promise<Response>((_resolve, reject) => {
          req.signal.addEventListener('abort', () => reject(req.signal.reason));
        })
    );
    const { client } = api({ timeoutMs: 40 }, fake);
    const started = Date.now();
    await assert.rejects(client.fetch(new Request(`${BACKEND}/api/departures`)));
    assert.ok(Date.now() - started < 1_000);
    assert.equal(client.inFlight, 0);
  });
});

describe('per-client page limit', () => {
  it('allows a burst, then a steady rate, per client', () => {
    let t = 0;
    const limiter = createClientLimiter({ burst: 3, perMinute: 60, now: () => t });
    const verdicts = Array.from({ length: 4 }, () => limiter.take('203.0.113.1'));
    assert.deepEqual(verdicts.map((v) => v.allowed), [true, true, true, false]);
    const blocked = verdicts[3];
    assert.equal(blocked.allowed === false && blocked.retryAfterSeconds, 1);
    // Another client is unaffected.
    assert.equal(limiter.take('203.0.113.2').allowed, true);
    // One token back per second at 60 a minute.
    t += 1_000;
    assert.equal(limiter.take('203.0.113.1').allowed, true);
    assert.equal(limiter.take('203.0.113.1').allowed, false);
  });

  it('holds a bounded number of clients', () => {
    const limiter = createClientLimiter({ burst: 1, perMinute: 60, maxClients: 100 });
    for (let i = 0; i < 1_000; i += 1) limiter.take(`client-${i}`);
    assert.ok(limiter.size <= 100);
  });

  it('refuses a configuration that would block everyone', () => {
    assert.throws(() => createClientLimiter({ burst: 0, perMinute: 60 }), RangeError);
    assert.throws(() => createClientLimiter({ burst: 5, perMinute: 0 }), RangeError);
  });
});
