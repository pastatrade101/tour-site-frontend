# Technical SEO audit: goldfinch-adventures.com

Date: 2026-11-30. Scope: the public site as served before this round of changes.

Everything below was measured from the site itself: raw HTML (no JavaScript, like a crawler's first pass), HTTP status codes, redirects, robots.txt, the sitemap, and lab page loads in Chromium. None of it is Search Console or Bing data. Rankings, impressions and what each engine has indexed are only visible there (see SEARCH_ENGINE_SETUP.md).

## How it was measured

| Tool | What it did |
|---|---|
| `scripts/seo-audit.mjs` (new, in this repo) | Reads `/sitemap.xml` and fetches every page. Checks status, `<title>`, meta description, canonical, robots, Open Graph, hreflang, JSON-LD parsing, `<h1>`, loading placeholders and image `alt`. Writes `seo-audit.json` + `seo-audit.md`. |
| Full live crawl (1,044 sitemap URLs) | The first run, at 4 requests at a time. It tripped the API rate limit part-way through (see finding 1), so its later results are mixed with throttling errors. Only findings that also showed up in clean pages are reported here. |
| Throttled live sample | 58 URLs spread evenly over the whole sitemap, one at a time with a 4 s pause; nothing was throttled. Found 22 pages with two description tags, 2 sitemap pages with no `<h1>`, 1 loading placeholder, and the generic title "Goldfinch Adventures" on 4 URLs. |
| Playwright lab runs | One run per page, desktop and mobile. Single runs are noisy, so use them only as a before/after reference. |
| Manual checks | `curl -I` for redirects, plus robots.txt, llms.txt and view-source of key pages. |

## Sitemap and robots

- `/sitemap.xml`: 1,044 URLs (212 English, 832 in de/es/fr/it/sw), with hreflang alternates and no `lastmod`. Built from `/api/public/sitemap`. Unpublished, non-indexable and noindex records are already left out.
- `/robots.txt`: `User-agent: *` / `Allow: /`. It disallows `/admin` and `/api` in every locale, links the sitemap, and points AI assistants to `/llms.txt` (HTTP 200, text/plain).
- No crawler is singled out, so GPTBot, Google-Extended, ClaudeBot and the rest are all allowed. **This is the owner's existing policy and was not changed.**

## Findings (before changes)

Severity shows the effect on crawling and indexing. ✅ = fixed in this round (see SEO_IMPLEMENTATION_REPORT.md). ⏸ = documented and not changed (see FUTURE_RECOMMENDATIONS.md).

### High

1. ⏸ **All server rendering shares one API rate-limit bucket.** The API allows 3,000 calls per 15 minutes per client IP. Every page the server renders makes several API calls, and all of them come from the frontend server, so every visitor and every crawler shares that one bucket. That is roughly 300–600 page renders per 15 minutes in total.
   - The audit crawl emptied it. For a few minutes live pages answered 429 (package pages pass the API status through), 503, or 404 (stay pages, see finding 2). It cleared within the 15-minute window.
   - A heavy Googlebot crawl or a traffic spike can do the same to real visitors.
   - The fix is in the backend and needs the owner's approval, because it touches a rate-limit control.
2. ✅ **Stay and Travel Journal pages answered 404 whenever the API failed.** `/accommodation/[slug]`, `/blog/[slug]` and `/blog/[category]/[slug]` turned any failure (throttled, slow or down) into "not found". A crawler that hits one of these pages during an API hiccup is told the page is gone and can drop it from the index.
   - During the throttled crawl, 165 stay URLs and 18 article URLs in fr/it/sw answered 404 this way.
   - The same URLs answer 200 when the API is healthy.
3. ✅ **Soft 404s.** Made-up slugs answered HTTP 200 with an empty page under `/tours/…`, `/destinations/…`, `/experiences/…`, `/safari-styles/…`, `/compare/…` and `/travel-styles/…`, in every locale. For example, `/it/tours/x` returned 200. Search engines report these as "soft 404" and spend crawl budget on them.
4. ✅ **Content missing from the server HTML.** These pages fetched their content in the browser, so a crawler's first pass saw a loading placeholder or nothing:
   - `/experiences`, `/experiences/[slug]`, `/travel-styles/[slug]`, `/compare/[slug]`, `/expert-advice`, `/safety` and `/destination-scores`, in every locale.
   - The clean part of the crawl found 28 sitemap URLs serving a loading placeholder, and the detail pages above had no `<h1>` in the HTML.

### Medium

5. ✅ **Duplicate meta description tags.** 231 of the 838 pages that answered 200 had two `<meta name="description">` tags, one from the layout and one from the page:
   - every stay page (171)
   - six locales each of about, contact, destinations, expert-advice, gallery, plan-my-trip, safari-packages, safari-styles, safety and tours.

   Stay pages also had duplicate robots and Open Graph tags, and package pages a duplicate robots tag.
6. ✅ **Generic titles.** These pages had only "Goldfinch Adventures" as their title:
   - `/experiences`, `/travel-styles`, `/travel-styles/[slug]`
   - `/compare`, `/compare/[slug]`
   - `/destination-scores`, `/departures`, `/trip-finder`
7. ✅ **Pagination was not crawlable.** `/tours` pages 2+ were reachable only by clicking a button. No address returned page 2, so tours past the first 12 were linked only from other pages.
8. ✅ **Structured data claimed availability.** Tour and package offers said `availability: InStock` and gave `price_from` as a fixed `price`. The pages themselves say "from" and confirm prices in a quotation. The brief forbids implying guaranteed price or availability.
9. ⏸ **`http://www.` takes two redirects.** `http://www.goldfinch-adventures.com/tours` → 308 → `https://www.goldfinch-adventures.com/tours` → 301 → `https://goldfinch-adventures.com/tours`. Both are permanent, so this works, but one hop is better. It is a Caddy (server) change.
10. ⏸ **API responses are not compressed.** `/api/tours?limit=100` is about 260 KB of uncompressed JSON. HTML is already compressed (brotli). This slows client-side navigation, especially on mobile. It is a Caddy change.
11. ⏸ **Mobile layout shift on client-rendered pages.** Lab CLS on mobile was 0.554 on `/expert-advice` and 0.63 on `/experiences/chimp-trekking-tours`, above Google's 0.1 "good" line. The content arrived after first paint and pushed the page down.

### Low

12. ✅ **Organisation structured data was thin.** No logo, and no contact facts even though they are in Settings.
13. ✅ **No search-engine ownership tags.** There was no way to add the Google Search Console or Bing Webmaster verification tags without a code change.
14. ⏸ **`/tours` HTML is large.** About 615 KB uncompressed (68 KB on the wire), because every tour's data is embedded for the client-side filters.
15. ⏸ **The "Allow search engine indexing" setting does nothing.** Settings has `robots_indexing_enabled` (currently `true`), but neither the pages nor robots.txt read it. Switching it off today would not stop indexing.
16. ⏸ **Some API failures still give a 200.** On listing pages a 5xx from the API renders the page's empty fallback with HTTP 200 instead of 503.
17. ⏸ **Content duplication the owner should decide on.** `/experiences/[slug]` and `/safari-styles/[slug]` share titles and much of their content for the same themes; for example, "Gorilla Trekking Tours — Bwindi & Volcanoes" is the title of both. Some es/sw pages also reuse the English description because no translation exists yet.

## Lab performance baseline (live, single runs)

| Page | Desktop LCP | Mobile LCP | Mobile CLS |
|---|---|---|---|
| `/` | 2.1 s | 10.8 s (outlier run) | 0.029 |
| `/tours` | 3.3 s | 14.0 s | 0.001 |
| `/tours/1-day-arusha-national-park-safari-from-zanzibar` | 2.4 s | 1.9 s | 0.002 |
| `/destinations/arusha-city` | 2.1 s | 1.8 s | 0.006 |
| `/accommodation` | 5.1 s | 1.7 s | 0.064 |
| `/safari-styles/chimp-trekking-tours` | 2.7 s | 1.6 s | 0.002 |
| `/expert-advice` | 2.0 s | 3.4 s | **0.554** |
| `/experiences/chimp-trekking-tours` | 2.5 s | 3.2 s | **0.63** |

Lab numbers from one machine and one network. Real-user Core Web Vitals come from Search Console's Core Web Vitals report or PageSpeed Insights (CrUX field data).

## What was already in good shape

- Canonical tags on every page. Query strings are stripped, and a locale page without a published translation points its canonical at the English page.
- hreflang alternates in both the head and the sitemap.
- JSON-LD on key templates: TravelAgency, WebSite, BreadcrumbList, FAQPage, TouristTrip, Article. Every block parsed, with zero errors.
- Non-indexable packages get `noindex` and are left out of the sitemap, so the two agree.
- HTML is brotli-compressed, `https` redirects are permanent, and `www` resolves to the apex.
- `/llms.txt` exists and robots.txt points to it.
