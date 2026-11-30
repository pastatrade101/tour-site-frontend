# SEO implementation report

Date: 2026-11-30. Frontend only (`frontend/`). No database, backend, server or DNS change. Not yet deployed: everything here was built and verified locally.

## The rule every change follows

The root layout (`src/routes/+layout.svelte`) is the only place that writes the document head. A page hands it `seo` (a `PageSeo`: title, description, og title/description/image, image alt, type) through its `load`. The page's own `<svelte:head>` no longer writes title, description, robots or Open Graph. Overrides set in the admin Page SEO screen still win over everything, as before.

The text that goes into the head is always text the site already had: the record's own SEO fields, the page's existing dictionary strings in the page's language, or the record's name. Nothing new was written.

## Changes

### 1. One title, one description, one set of social tags per page

- Moved each page's title and description from its own `<svelte:head>` into its `load` (`seo`), word for word. Pages: tours, safari-styles, about, gallery, safari-packages, plan-my-trip, accommodation listing, destinations listing, accommodation detail.
- Accommodation detail also dropped its duplicate robots and Open Graph tags. Its share image is still the gallery cover or hero image.
- Package pages (`[slug]`) dropped a second robots tag. The layout already writes `noindex, nofollow` from `package.indexable`.
- Fallback order for title and description: admin page SEO → page `seo` → **Settings `default_meta_title` / `default_meta_description` (new)** → the existing built-in default.
- `og:title` / `og:description` take a page's own social wording when it has one. Plan My Trip already had separate social copy, and it is kept.

### 2. Real titles for pages that only said "Goldfinch Adventures"

Listing pages take the label the page already shows (menu entry or eyebrow) plus the brand, and the sentence already shown under the page heading. Detail pages take the record's own SEO fields, falling back to its name and text.

| Page | New title source | Description source |
|---|---|---|
| `/experiences` | `nav.experiences` | `ui.safari_kilimanjaro_gorillas_or_beach` |
| `/experiences/[slug]` | record `meta_title`, else `{name} \| Goldfinch Adventures` | `meta_description` → `short_description` → `description` |
| `/travel-styles` | `ui.travel_styles` | `ui.honeymoon_family_luxury_photography_and` |
| `/travel-styles/[slug]` | record `seo_title` / `meta_title`, else the style name (via `localizeTravelStyle`) | `meta_description` → `description` |
| `/compare` | `ui.compare` | `ui.the_big_east_africa_decisions` |
| `/compare/[slug]` | record `seo_title` / `meta_title`, else the comparison heading | `meta_description` → `intro` |
| `/destination-scores` | `ui.destination_scores` | `ui.our_honest_110_ratings_across` |
| `/departures` | `ui.scheduled_departures` | `pg_departures.hero_body` |
| `/trip-finder` | `ui.trip_finder` | `ui.a_few_quick_questions_and` |

Contact, Safety and Expert Advice already had their own titles. Only the duplicate tags were removed:
- Contact keeps its existing English description in every locale, as before.
- Safety keeps its hard-coded title and description.
- Expert Advice uses `footer.expert_advice` / `pg_expert_advice.meta_description`, the same strings as before.

Every locale uses its own dictionary entry; a missing entry falls back to English, never to the raw key.

### 3. Content in the server HTML (SSR)

These pages now load their data on the server, so crawlers and AI assistants get the full text on the first request. The components render `data` instead of fetching in `onMount`. Markup, classes and wording are unchanged, and the unused loading branches were removed.

- `/experiences` (categories) and `/experiences/[slug]` (category + 6 tours)
- `/travel-styles` and `/travel-styles/[slug]` (record + other styles). Featured tours still load in the browser.
- `/compare` and `/compare/[slug]` (record + other comparisons; built-in comparisons still work)
- `/expert-advice` (24 posts + general FAQs)
- `/safety` (topics sorted; destination safety text)
- `/destination-scores` (rows computed on the server; images trimmed to the fields the page uses)

`/departures` stays client-rendered on purpose. Its list is live dates, seats and prices that follow the filters, and putting it in the HTML would present availability the page does not promise. Its heading and intro are already in the HTML.

### 4. Correct status codes

- **Unknown addresses answer 404** instead of an empty 200 page: `/tours/…`, `/destinations/…`, `/experiences/…`, `/safari-styles/…`, `/compare/…`, `/travel-styles/…`, in every locale.
  - This applies only when the API itself answers 404. Any other failure keeps the page's existing fallback.
  - `cachedJson` now attaches the HTTP status to its error. `isNotFound()` lives in `src/lib/notFound.ts`.
- **A busy or unreachable API answers 503, not 404**, on stay pages (`/accommodation/[slug]`) and Travel Journal pages (`/blog/[slug]`, `/blog/[category]/[slug]`).
  - A 503 tells search engines to come back later. A 404 tells them to drop the page.
  - The rule is `missingRecordStatus()` in `notFound.ts`, with unit tests.
  - The error page already shows translated copy based on the status, so visitors see the existing error screen.

### 5. Crawlable pagination on /tours

- The page numbers are now links: `/tours` for page 1 and `?page=2`, `?page=3` and so on for later pages. Clicking still changes the list in place, exactly as before.
- Opening `/tours?page=2` directly renders page 2 on the server.
- A changed filter resets to page 1, as before.
- An invalid `?page=` gives page 1; a page past the end gives the last page.
- Canonical: page 2 onwards names itself (`/tours?page=2`), as Google advises for a paginated series, and its hreflang links carry the same `?page=N`. A page number past the end names the last page. Any other query (filters) keeps `/tours`. Previous/Next stay buttons. (Follow-up of 2026-11-30, `listPageSearch` in `$lib/seo`.)
- Same look: the link uses the same classes, and the screenshots are identical.

### 6. Structured data (JSON-LD)

- **Tours and packages.** The offer became `AggregateOffer` with `lowPrice` = the "from" price the page shows. The `InStock` / `OutOfStock` availability claim was removed. This follows the brief: starting prices, with no implied availability or guaranteed price.
- **Tours.** Added `itinerary`: an `ItemList` of the day titles shown on the page, as the package pages already had.
- **Stays.** Added a `LodgingBusiness`: name, URL, description and image as on the page, and `containedInPlace` = its destination. There is no `brand`, `owner` or `offers`, so it does not suggest Goldfinch owns or sells the property.
- **Organisation (`TravelAgency`).**
  - Added `logo`: `/icons/icon-512.png`, the site's existing bird mark at 512×512.
  - Added contact facts from Settings, each only when set: `legalName`, `email`, `telephone`, `address` (street, city, country), `hasMap` (https only) and `sameAs` (https social links, none set today).
  - `support_email` / `support_phone` are left out on purpose, because they hold placeholder values.

### 7. Search-engine ownership tags

`PUBLIC_GOOGLE_SITE_VERIFICATION` and `PUBLIC_BING_SITE_VERIFICATION` (see `.env.example`) write `google-site-verification` / `msvalidate.01` on public pages only. A value is written only if it is a plain token (`[A-Za-z0-9_-]{8,200}`). Both are empty today, so no tag is written. See SEARCH_ENGINE_SETUP.md.

### 8. Tooling

- `scripts/seo-audit.mjs`, run with `npm run seo:audit`. A read-only crawler for the sitemap with JSON + Markdown reports.
  - Against production it is throttled by default: one request at a time, a 4 s pause, a 60-URL sample, and it stops at the first 429/503.
- `npm run test:seo` runs the SEO unit tests (`src/lib/seo.test.ts`, `src/lib/server/sitemap.test.ts`).
- `seo-reports/` (the audit output) is git-ignored.

## Files

New:
- `scripts/seo-audit.mjs`
- `src/lib/notFound.ts`
- `src/lib/seo.test.ts`
- `+page.ts` for `compare`, `compare/[slug]`, `contact`, `departures`, `destination-scores`, `experiences`, `experiences/[slug]`, `expert-advice`, `safety`, `travel-styles`, `travel-styles/[slug]` and `trip-finder`
- `docs/seo/*`

Changed:
- `src/lib/cache.ts`, `seo.ts`, `journalLoad.ts`
- `src/routes/+layout.ts`, `+layout.svelte`
- Pages: `[slug]`, about, accommodation (listing + detail), compare (+ detail), contact, destination-scores, destinations (listing + detail), experiences (+ detail), expert-advice, gallery, plan-my-trip, safari-packages, safari-styles (+ detail), safety, tours (+ detail), travel-styles (+ detail)
- `package.json` (2 scripts), `.gitignore`, `.env.example`

## Not changed, by design

- robots.txt and AI-crawler access (GPTBot, Google-Extended and the rest are allowed today, and that stays the owner's call).
- The sitemap, URLs, slugs, navigation and redirects.
- Visible text, layout, typography, colours.
- Booking and enquiry flows. No form is touched.
- No record in the database was edited.
