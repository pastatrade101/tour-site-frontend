# Future recommendations

None of these were implemented. Each one either:
- touches the server or backend and needs the owner's approval,
- would change visible content or design (ruled out by the preservation policy), or
- is a business decision.

They are ordered by expected impact on crawling and indexing.

## Needs approval: server and backend

1. **Stop server rendering from sharing one API rate-limit bucket.** (High)
   - Every page the frontend renders calls the API from the same server address. The global limit is 3,000 calls per 15 minutes (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS` in `backend/src/config/env.ts`), so the whole site gets roughly 300–600 server-rendered page views per 15 minutes.
   - The audit crawl on 2026-11-30 used that up. For a few minutes, live pages answered 429/503/404 to everyone.
   - Googlebot crawling hard, or a traffic spike, can do the same.
   - Options, safest first:
     - (a) The frontend sends a private header on its server-side API calls, and the backend skips the global limiter for requests carrying it. The secret lives only in both servers' env, and you set it.
     - (b) Skip the limiter for requests that reach the backend directly from the frontend container, not through Caddy. This depends on the deployment network and must be checked on the server first.
     - (c) Raise `RATE_LIMIT_MAX`. Simplest, but it also raises the limit for direct API abuse.
   - The form limiters (`publicFormLimiter` and the others) stay as they are in every option.
2. **One redirect hop for `http://www.`** (Medium). Today `http://www.goldfinch-adventures.com/x` → 308 → `https://www.…/x` → 301 → `https://goldfinch-adventures.com/x`. Adding this to the Caddyfile, then `caddy validate` and a reload, makes it one 301:
   ```
   http://www.goldfinch-adventures.com {
       redir https://goldfinch-adventures.com{uri} permanent
   }
   ```
3. **Compress API responses** (Medium, mainly mobile speed). Add `encode zstd gzip` to the `/api` handler in the Caddyfile. `/api/tours?limit=100` is about 260 KB of uncompressed JSON today.
4. **IndexNow** (Low–Medium). It tells Bing, Yandex and others immediately when a tour, stay or article is published or changed. It needs a key file served at the site root and a backend hook on publish. Google does not use IndexNow.
5. **Security headers on HTML pages** (Low for SEO). `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, and a CSP tested in report-only mode first. Belongs in Caddy or `hooks.server.ts`; test it against GA4/GTM, Clarity, the CDN and maps before enforcing.

## Needs a decision: content and business

6. **Experiences vs Safari Styles.** `/experiences/[slug]` and `/safari-styles/[slug]` cover the same themes, with matching titles such as "Gorilla Trekking Tours — Bwindi & Volcanoes" and overlapping text. Search engines will pick one of each pair to show. Options:
   - point one set's canonical at the other
   - merge them with 301 redirects
   - make the two clearly different (for example, inspiration vs. how the trip runs).

   Any of these changes URLs or content, so it is the owner's call.
7. **Missing translations.** Some es/sw pages reuse the English description, and some sw destination titles are still English, because no translation is published. With hreflang that is acceptable, but translated text would rank better in those languages. Run the existing translation pass for the new records and review it.
8. **Contact page description.** The description is an English sentence in every language. A translated dictionary entry per language would fix it, but that is new copy, so it needs approval.
9. **AI-training opt-out.** All AI crawlers are allowed today. If the owner wants to stay in AI search answers but opt out of training, block `Google-Extended` and `GPTBot` in robots.txt. That is a policy decision; nothing was changed.

## Code follow-ups (no visible change, can be done next)

10. **Honour the "Allow search engine indexing" setting** (`robots_indexing_enabled`, currently `true`). Today it does nothing. If wired up, switching it off should write `noindex` on every page and a `Disallow: /` in robots.txt. **Careful:** it is a one-click way to remove the whole site from Google, so add a confirmation in the admin first.
11. **API 5xx on listing pages should answer 503, not 200.** Listing pages (and tour/destination detail pages on a 5xx) show their empty fallback with HTTP 200. A 503 would stop crawlers from indexing an empty list.
    - On detail pages, the browser still loads the content after the 200 shell. A 503 would show visitors the error screen instead, so weigh that trade-off first.
12. **Smaller `/tours` HTML.** About 615 KB uncompressed, because every tour's full record is embedded for the client-side filters. Sending only the fields the cards and filters use would cut it a lot and help mobile LCP. No visible change.
13. **`/departures` server rendering.** Only if the owner is comfortable with dates and seat counts appearing in search snippets, which can go stale. Today it stays client-rendered.
14. **`<main>` landmark.** Wrapping page content in `<main>` helps accessibility tools and some parsers. It needs a check that no CSS targets the current structure.
15. **About page heading.** The `<h1>` is two spans with no space between them, so text extraction reads "GoldfinchAdventures". Adding a space inside the markup (no visual change) fixes what crawlers read.

## Monitoring to set up

- Search Console: Pages, Core Web Vitals, Enhancements and Sitemaps, weekly for the first month after deploy.
- `npm run seo:audit` (the throttled sample) after every deploy that touches routes or the layout.
- Watch backend logs for 429s from the frontend's own address. That is the early warning for item 1.
