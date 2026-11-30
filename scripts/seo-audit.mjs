#!/usr/bin/env node
/**
 * Technical SEO audit — read-only. Crawls the sitemap of a running site and
 * reports what search engines and AI crawlers receive in the raw HTML (no
 * JavaScript is run, exactly like most crawlers' first pass).
 *
 *   node scripts/seo-audit.mjs                                  # live site
 *   node scripts/seo-audit.mjs --origin http://localhost:4318   # local dev server
 *   node scripts/seo-audit.mjs --limit 40 --links               # also check internal links
 *
 * --origin   where pages are fetched from (default https://goldfinch-adventures.com)
 * --all      on the live site, audit every sitemap URL instead of a 60-URL sample
 * --site     the canonical origin the sitemap and canonicals use (default: the
 *            live domain; locally the sitemap may name another origin — its
 *            paths are fetched from --origin either way)
 * --limit    audit only the first N sitemap URLs (default: all)
 * --links    also request every internal link found, to find broken links and redirects
 *
 * Be gentle with production. Every page the server renders makes several API
 * calls, and the API allows 3,000 calls per 15 minutes for ALL server
 * rendering combined (it is one rate-limit bucket). A fast full crawl of the
 * live site empties that bucket and real visitors get error pages. So against
 * any origin that is not localhost this script fetches one page at a time with
 * a pause (--delay, default 4000 ms), samples 60 URLs unless --all is given,
 * and stops at the first 429 or 503.
 * --out      folder for seo-audit.json and seo-audit.md (default: ./seo-reports)
 *
 * Everything reported is measured here, from the HTML. It says nothing about
 * rankings, impressions or what a search engine has indexed — that is only in
 * Search Console / Bing Webmaster Tools.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const origin = arg('origin', 'https://goldfinch-adventures.com').replace(/\/+$/, '');
const site = arg('site', 'https://goldfinch-adventures.com').replace(/\/+$/, '');
const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);
const sampleAll = process.argv.includes('--all');
const limit = Number(arg('limit', '0')) || (isLocal || sampleAll ? Infinity : 60);
const delayMs = Number(arg('delay', isLocal ? '0' : '4000'));
// Parallel requests: up to --concurrency (default 4) locally, always 1 against a real site.
const concurrency = isLocal ? Math.max(1, Number(arg('concurrency', '4')) || 4) : 1;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let stoppedEarly = '';
const checkLinks = process.argv.includes('--links');
const outDir = arg('out', 'seo-reports');
const UA = 'GoldfinchSeoAudit/1.0 (+read-only technical check)';

const get = async (url, redirect = 'manual') => {
  const started = Date.now();
  const res = await fetch(url, { redirect, headers: { 'user-agent': UA, accept: 'text/html,application/xml' }, signal: AbortSignal.timeout(60_000) });
  const body = redirect === 'manual' && res.status >= 300 && res.status < 400 ? '' : await res.text();
  return { status: res.status, location: res.headers.get('location'), type: res.headers.get('content-type') ?? '', xRobots: res.headers.get('x-robots-tag') ?? '', body, ms: Date.now() - started };
};
const pool = async (items, size, fn) => {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length && !stoppedEarly) {
      const i = next++;
      out[i] = await fn(items[i], i);
      if (!isLocal && [429, 503].includes(out[i]?.status)) stoppedEarly = `stopped at ${items[i]?.url ?? items[i]}: HTTP ${out[i].status} — the server is busy or throttled; wait 15 minutes`;
      if (delayMs) await sleep(delayMs);
    }
  }));
  return out.filter(Boolean);
};
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i')); return m ? decode(m[2] ?? m[3] ?? '') : null; };
const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) ?? [];
// The sitemap names the canonical origin (the live domain, or PUBLIC_SITE_URL
// locally); its paths are fetched from --origin.
let sitemapOrigin = site;
const toLocal = (url) => { try { const u = new URL(url); return u.origin === sitemapOrigin ? origin + u.pathname + u.search : url; } catch { return url; } };

const analyse = (url, res) => {
  const html = res.body;
  const head = html.split(/<\/head>/i)[0] ?? '';
  const titles = [...head.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => decode(m[1].trim()));
  const metas = tags(head, 'meta');
  const metaBy = (key, value) => metas.filter((t) => (attr(t, key) ?? '').toLowerCase() === value).map((t) => attr(t, 'content') ?? '');
  const links = tags(head, 'link');
  const canonicals = links.filter((t) => (attr(t, 'rel') ?? '').toLowerCase() === 'canonical').map((t) => attr(t, 'href'));
  const hreflangs = links.filter((t) => attr(t, 'hreflang')).map((t) => ({ lang: attr(t, 'hreflang'), href: attr(t, 'href') }));
  const ld = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const ldTypes = []; let ldErrors = 0;
  const walk = (node) => { if (Array.isArray(node)) node.forEach(walk); else if (node && typeof node === 'object') { if (node['@type']) ldTypes.push([].concat(node['@type']).join('/')); Object.values(node).forEach(walk); } };
  for (const block of ld) { try { walk(JSON.parse(block)); } catch { ldErrors++; } }
  const body = html.slice(head.length).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ');
  const h1 = [...body.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()));
  const text = decode(body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  const imgs = tags(body, 'img');
  const hrefs = tags(body, 'a').map((t) => attr(t, 'href')).filter(Boolean);
  const robots = [...metaBy('name', 'robots'), res.xRobots].filter(Boolean).join(', ');
  return {
    url, status: res.status, ms: res.ms,
    title: titles[0] ?? '', titleCount: titles.length,
    description: metaBy('name', 'description')[0] ?? '', descriptionCount: metaBy('name', 'description').length,
    canonical: canonicals[0] ?? '', canonicalCount: canonicals.length,
    robots, noindex: /(^|[\s,])(noindex|none)([\s,]|$)/i.test(robots),
    ogTitle: metaBy('property', 'og:title').length, ogImage: metaBy('property', 'og:image')[0] ?? '',
    hreflang: hreflangs.length, ldTypes: [...new Set(ldTypes)], ldErrors,
    h1, textChars: text.length, loadingText: /\bLoading\b[^<]{0,40}\.\.\.|animate-pulse/.test(body),
    images: imgs.length, imagesWithoutAlt: imgs.filter((t) => attr(t, 'alt') === null).length,
    internalLinks: [...new Set(hrefs.filter((h) => h.startsWith('/') && !h.startsWith('//')).map((h) => h.split('#')[0]).filter(Boolean))]
  };
};

const main = async () => {
  const sitemap = await get(`${origin}/sitemap.xml`, 'follow');
  if (sitemap.status !== 200) throw new Error(`sitemap.xml answered ${sitemap.status}`);
  const locs = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decode(m[1]));
  if (locs[0]) sitemapOrigin = new URL(locs[0]).origin;
  const robots = await get(`${origin}/robots.txt`, 'follow');
  // A sample is spread evenly over the sitemap so every section is in it.
  const stride = Math.max(1, Math.ceil(locs.length / Math.min(limit, locs.length)));
  const targets = locs.filter((_, i) => i % stride === 0).slice(0, limit);
  process.stderr.write(`Auditing ${targets.length} of ${locs.length} sitemap URLs from ${origin} (${concurrency} at a time, ${delayMs} ms pause)\n`);
  const pages = await pool(targets, concurrency, async (loc) => {
    try { return analyse(loc, await get(toLocal(loc))); } catch (e) { return { url: loc, status: 0, error: String(e) }; }
  });

  const issues = [];
  const add = (severity, check, url, detail) => issues.push({ severity, check, url, detail });
  const byTitle = new Map(); const byDesc = new Map();
  for (const p of pages) {
    if (p.error || p.status !== 200) { add('high', 'status', p.url, `HTTP ${p.status}${p.error ? ` ${p.error}` : ''} for a sitemap URL`); continue; }
    if (!p.title) add('high', 'title-missing', p.url, '');
    if (p.titleCount > 1) add('medium', 'title-multiple', p.url, `${p.titleCount} <title> tags`);
    if (!p.description) add('medium', 'description-missing', p.url, '');
    if (p.descriptionCount > 1) add('medium', 'description-multiple', p.url, `${p.descriptionCount} description tags`);
    if (!p.canonical) add('high', 'canonical-missing', p.url, '');
    else if (!/^https?:\/\//.test(p.canonical)) add('high', 'canonical-relative', p.url, p.canonical);
    else if (p.canonical !== p.url) add('medium', 'canonical-elsewhere', p.url, `canonical ${p.canonical} — a sitemap URL should be its own canonical`);
    if (p.canonicalCount > 1) add('high', 'canonical-multiple', p.url, `${p.canonicalCount} canonical tags`);
    if (p.noindex) add('high', 'noindex-in-sitemap', p.url, p.robots);
    if (p.ldErrors) add('high', 'jsonld-invalid', p.url, `${p.ldErrors} block(s) do not parse`);
    if (!p.h1.length) add('medium', 'h1-missing', p.url, 'no <h1> in the server HTML — content may be client-rendered');
    if (p.loadingText) add('medium', 'ssr-loading-state', p.url, 'server HTML contains a loading placeholder');
    if (p.imagesWithoutAlt) add('low', 'img-alt-missing', p.url, `${p.imagesWithoutAlt} <img> without an alt attribute`);
    if (!p.ogImage) add('low', 'og-image-missing', p.url, '');
    if (p.title) byTitle.set(p.title, [...(byTitle.get(p.title) ?? []), p.url]);
    if (p.description) byDesc.set(p.description, [...(byDesc.get(p.description) ?? []), p.url]);
  }
  for (const [title, urls] of byTitle) if (urls.length > 1) add('medium', 'title-duplicate', urls[0], `"${title}" on ${urls.length} URLs: ${urls.slice(0, 5).join(', ')}`);
  for (const [, urls] of byDesc) if (urls.length > 1) add('low', 'description-duplicate', urls[0], `same description on ${urls.length} URLs: ${urls.slice(0, 5).join(', ')}`);

  const linkReport = [];
  if (checkLinks) {
    const all = [...new Set(pages.flatMap((p) => p.internalLinks ?? []))];
    process.stderr.write(`Checking ${all.length} internal links\n`);
    const results = await pool(all, concurrency, async (path) => {
      try { const r = await get(origin + path); return { path, status: r.status, location: r.location }; } catch (e) { return { path, status: 0, error: String(e) }; }
    });
    for (const r of results) {
      linkReport.push(r);
      if (r.status >= 400 || r.status === 0) add('high', 'link-broken', r.path, `HTTP ${r.status}`);
      else if (r.status >= 300) add('low', 'link-redirects', r.path, `HTTP ${r.status} → ${r.location}`);
    }
  }

  const ok = pages.filter((p) => p.status === 200);
  const summary = {
    origin, site, generatedFor: 'technical audit of server-rendered HTML (local measurement, not search-engine data)',
    sitemapUrls: locs.length, audited: pages.length, ...(stoppedEarly ? { stoppedEarly } : {}), ok: ok.length, indexable: ok.filter((p) => !p.noindex).length,
    robotsTxt: { status: robots.status, contentType: robots.type, referencesSitemap: /^sitemap:/im.test(robots.body) },
    medianResponseMs: ok.map((p) => p.ms).sort((a, b) => a - b)[Math.floor(ok.length / 2)] ?? null,
    issues: Object.fromEntries([...new Set(issues.map((i) => i.check))].map((c) => [c, issues.filter((i) => i.check === c).length]))
  };
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'seo-audit.json'), JSON.stringify({ summary, issues, pages, links: linkReport }, null, 1));
  const md = [
    `# SEO audit — ${origin}`, '', summary.generatedFor, '',
    `- Sitemap URLs: ${summary.sitemapUrls} (audited ${summary.audited})`,
    ...(stoppedEarly ? [`- **Stopped early:** ${stoppedEarly}`] : []),
    `- HTTP 200: ${summary.ok}; indexable: ${summary.indexable}`,
    `- robots.txt: HTTP ${robots.status}, ${robots.type}, sitemap line: ${summary.robotsTxt.referencesSitemap ? 'yes' : 'no'}`,
    `- Median HTML response: ${summary.medianResponseMs} ms`, '',
    '| Check | Count |', '|---|---|', ...Object.entries(summary.issues).map(([k, v]) => `| ${k} | ${v} |`), '',
    '## Issues', '', ...issues.slice(0, 300).map((i) => `- **${i.severity}** \`${i.check}\` ${i.url} ${i.detail}`)
  ].join('\n');
  writeFileSync(join(outDir, 'seo-audit.md'), md + '\n');
  console.log(JSON.stringify(summary, null, 1));
};

main().catch((e) => { console.error(e); process.exit(1); });
