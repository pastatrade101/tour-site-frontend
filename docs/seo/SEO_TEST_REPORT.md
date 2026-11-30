# SEO test report

Date: 2026-11-30. All results were measured locally, with the frontend dev server on :4318 and the backend on :5001. Both read the live database (read-only GETs). Production was audited only as the "before" baseline. Production "after" results will be added once the change is deployed.

## Static checks

| Check | Result |
|---|---|
| `svelte-check --threshold warning` | 0 errors, 0 warnings (5,889 files) |
| Unit tests (6 files, `tsx --test`) | **48 / 48 pass** |
| `npm run build` (adapter-node) | Passes |

New SEO unit tests in `src/lib/seo.test.ts`:
- `titleWithBrand` adds the brand once and never twice.
- `dictionarySeo` uses the page's own strings in its language (en/de), and a missing key falls back to English, never to the raw key.
- `organizationFactsLd` drops empty facts and keeps only https links (`javascript:` and `http:` are rejected).
- `faqLd` answers are plain text (HTML stripped).
- `isNotFound` is true only for an API 404.
- `missingRecordStatus`: 404 for an API 404 or an empty answer; 503 for 429, 500 or unreachable.

## Audit: same 58 URLs, before (live) vs after (local)

The sample is spread evenly over the 1,044-URL sitemap, all sections and locales. Command: `npm run seo:audit -- --limit 60`, and the same with `--origin http://localhost:4318`.

| Issue | Before (live) | After (local) |
|---|---|---|
| Non-200 sitemap URLs | 0 | 0 |
| Two `<meta name="description">` tags | **22** | **0** |
| No `<h1>` in server HTML | **2** | **0** |
| Loading placeholder in server HTML | **1** | **0** |
| Generic title "Goldfinch Adventures" shared by several URLs | **4 URLs** | **0** |
| One description repeated across many URLs | **24 URLs** | **0** |
| Same title in two languages (lodge proper names, e.g. "Embalakai") | 3 | 3 (expected: names are not translated) |
| Invalid JSON-LD blocks | 0 | 0 |
| Missing canonical / canonical not absolute | 0 | 0 |
| `noindex` on a sitemap URL | 0 | 0 |

A wider local run (209 URLs, `--limit 250`) gave the same picture: all 200 and indexable, 0 duplicate tags, 0 missing h1, and 0 JSON-LD errors. Its leftovers:
- 1 loading placeholder: `/departures`, client-rendered on purpose.
- Title and description duplicates caused only by proper names or missing es/sw translations.
- The experiences / safari-styles overlap (see FUTURE_RECOMMENDATIONS.md).

## Status codes

| Request | Before (live) | After (local) |
|---|---|---|
| `/tours/<unknown>` and `/it/tours/x` | 200 (soft 404) | **404** |
| `/destinations/`, `/experiences/`, `/safari-styles/`, `/compare/`, `/travel-styles/` `<unknown>`; `/de/tours/<unknown>` | 200 | **404** |
| Real pages (all of the above) | 200 | 200 |
| `/accommodation/no-such-stay-xyz`, `/blog/no-such-thing`, `/blog/expert-advice/no-such-post` | 404 | 404 |
| `/accommodation/acacia-farm`, `/blog/expert-advice/tanzania-safari-costs`, `/blog/expert-advice` **with the API stopped** | 404 (stays, articles) | **503** |
| The same three with the API running again | 200 | 200 |
| `/blog/tanzania-safari-costs` (old address) | 301 → `/blog/expert-advice/tanzania-safari-costs` | 301 (unchanged) |

## Head tags

- 33 sample pages, including `/de/...`: each has exactly one `<title>`, one meta description, one `og:title` and one `og:description`.
- `og:image` is present on every page in the 58-URL sample.

## Pagination (/tours)

| Check | Result |
|---|---|
| Page links in the server HTML | `<a href="/tours">1</a>`, `<a href="?page=2">2</a>` … |
| Click "2" | List changes in place; URL unchanged (same as before) |
| Open `/tours?page=2` directly | Server renders "Showing 13–24 of 61 tours"; still page 2 after hydration |
| `?page=abc` | Page 1 |
| `?page=999` | Last page |
| Change a filter while on page 2 | Back to page 1 |
| Canonical on `?page=2` | `/tours?page=2` (self, since 2026-11-30 follow-up); `?page=999` → `?page=6`; a filtered list (`?page=2&category=…`) → `/tours` |
| Screenshot vs live | Identical |

## Content preservation

See CONTENT_PRESERVATION_REPORT.md: 31 pages with 0 visible-text differences and 0 % screenshot difference, re-run after the final code change.

## Not tested here

- Search Console and Bing data, such as indexing, rankings and real-user Core Web Vitals. They need the owner's accounts.
- Production behaviour after deploy. To do after deploy:
  - rerun `npm run seo:audit` (the throttled sample) and compare with the "before" column
  - re-check the 404s and pagination on the live domain.
- Rich Results Test / Schema validator runs for each template. These are recommended after deploy, using the live URLs.
