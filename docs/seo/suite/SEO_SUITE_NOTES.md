# SEO suite for the Goldfinch CMS: review notes and build plan

Reviewed 11 December 2026 in the public Rank Math demo (demo.rankmath.com, Agency plan features).
We copy the layout and the workflow. The code, wording, icons and colours are our own, in the Goldfinch theme. No AI features.

## 1. What each demo screen does

### Post editor panel (the main one)
- A score button in the top bar (`86 / 100`) opens a panel on the right with four tabs: General, Advanced, Schema, Social.
- **General**, top to bottom:
  - Google preview with the keyword in bold, and an Edit Snippet button.
  - Focus keyword field with removable chips; the first keyword has a star. Checkbox: "This post is Pillar Content".
  - Four folding groups, each with a badge ("All Good" or "4 Errors"), a green tick or red cross per line, and a help icon.

| Group | Checks seen |
|---|---|
| Basic SEO | keyword in SEO title, in meta description, in URL, in the first 10% of the content, in the content; content length |
| Additional | keyword in subheadings, image with keyword as alt text, keyword density, URL length, external links, a dofollow external link, internal links, keyword not used before on another post, Content AI used |
| Title readability | keyword near the start of the title, sentiment, power words, a number in the title |
| Content readability | table of contents, short paragraphs, images or video |

- **Edit Snippet** window: desktop/mobile preview, then title, permalink and description, each with a live counter and a coloured length bar. Limits shown: title 60 characters / 580px, permalink 75, description 160 characters / 920px. A second tab covers social sharing.
- **Advanced**: index/noindex, nofollow, no archive, no image index, no snippet, snippet and image preview limits, canonical URL, redirect switch.
- **Schema**: schema in use (edit, preview, delete) and a generator with a catalogue of types.

### Posts list
- An "SEO Details" column: coloured score badge, keyword, schema type, counts of internal, external and incoming links, search traffic.

### Analytics
- **Dashboard**: ring with the average score and Good / Fair / Poor / No data counts; search traffic, impressions, keywords, average position with change and small line charts; winning and losing keywords; keyword positions chart.
- **Site Analytics**: one stacked bar of good/fair/poor, four count cards, then the content table (score, schema, links, traffic, impressions, clicks, position).
- **SEO Performance**: large figures and one chart over time.
- **Keywords**: positions grouped as top 3, 4–10, 10–50, 51–100.
- **Rank Tracker**: chosen keywords with impressions, clicks, CTR, position and history.
- **Index Status**: Google's status per page, rich results found, last crawl.

### Tools
- **SEO Analyzer**: score out of 100, passed / warnings / failed, then tests grouped as Priority, Basic, Advanced, Performance, Security, each with "How to fix". Also a competitor tab.
- **404 Monitor**: address, hits, last time. **Redirections**: from, to, type, hits, last used, category.
- **Modules page**: every feature is a card with an on/off switch.

## 2. Weak points we avoid
- Their analyzer scored its own site 47/100 because it read the Cloudflare "Just a moment…" page. Ours must recognise a challenge or error page and say "could not check", never score it.
- A post titled "…in 2021!" with the one-word keyword "monetize" still scores 86. A high score does not mean a good page. We warn when a year in the title is old and when a keyword is a single broad word.
- Their 404 log is full of bot scans (`/swagger.json`). We filter known scanner paths out of the counts.
- Keyword density and "power words" push people to write badly. Density is shown as information only and never lowers the score.
- The screens are crowded with upgrade and AI buttons. Ours has none.

## 3. What Goldfinch already has (extend, never rebuild)

| Feature | Where | Status |
|---|---|---|
| Titles, descriptions, Google and share preview, duplicate and length checks, per-language view | `SeoPanel.svelte`, `lib/seoPreview.ts` (tours only) | Extend to other content |
| Per-address overrides: title, robots, canonical, structured data | Admin → Page SEO | Keep; link to it |
| Redirects with a tester | Admin → Redirects | Keep; summary on the dashboard |
| 404 log with one-click redirect | Admin → Error Logs | Keep; summary on the dashboard |
| Sitemap, robots.txt, hreflang, structured data | Public site | Keep; the analyzer tests them |
| Score ring and metric cards | `components/admin/ux` | Reuse |

## 4. What we build

1. **Score engine** (`lib/seoScore.ts`): fixed rules, no AI, unit tested. One engine for the editor and the dashboard, so they can never disagree. Bands are our own choice: good 80+, fair 50–79, poor below 50. With no focus keyword the page shows "No keyword", not a low score.
2. **Editor panel**: score button, focus keyword chips, the four folding groups, Edit Snippet window. In all eight editors: tours, journal articles, destinations, safari styles, lodges, travel styles, safari packages and comparisons.
   - Extra checks for a safari site: number of days and the place in a tour title, old year in the title, keyword already used by another page.
3. **SEO dashboard** (Admin → SEO): average score ring, good/fair/poor bar, content table with score, keyword, schema and link counts, pages with no incoming links, 404 and redirect summaries.
4. **Link checker**: reads the links in our own content, tests them slowly in the background, and lists broken ones with the page they are on. Only public http(s) addresses, never private network addresses.
5. **Site analyzer**: tests the live pages (title, description, H1, canonical, robots, hreflang, structured data, sitemap, HTTPS, response time) with "How to fix".
6. **Search Console screens** (traffic, keywords, positions, index status): only after the owner connects Google Search Console. Until then they show "Not connected", never sample numbers.

## 5. Paid features (PRO, Business, Agency)

From the comparison table on rankmath.com/pricing, read 11 December 2026. The owner asked for all of the suite, paid features included.

| Paid feature there | Ours |
|---|---|
| Unlimited focus keywords, full score | Yes, every content type |
| Link report, broken link detector, orphan page detector | Links screen |
| Internal linking suggestions, automated keyword linking | Yes, with fixed rules (theirs uses AI) |
| Schema generator, unlimited schemas per page, custom JSON-LD, templates with display conditions, import from a website, validate with Google | Schema screen |
| Video, FAQ, Event, Service, Attraction, Person, Job, Podcast episode, Fact check | Forms in the Schema screen |
| Speakable, Dataset, Carousel, Mentions and About | Written as code under "Custom code"; no form of their own |
| Image SEO PRO: find and replace, fill in missing text from a pattern | Images screen, for descriptions (alt text). Captions are edited where the photo is |
| Advanced bulk edit, quick edit, filters, CSV import and export of SEO data and keywords | Content screen |
| Google Trends | Opens Google Trends for the keyword |
| Video sitemap, News sitemap | Yes, each with a switch, off by default |
| Local SEO with several locations | Locations in Settings |
| Competitor analyzer | One public page per check, typed in by the user |
| PageSpeed for each page | Google PageSpeed Insights |
| AI search traffic tracker | Counts visits that arrive from ChatGPT, Perplexity and similar. It measures visits; it does not use AI |
| Rank tracker, position history, winning and losing keywords and pages, ranking keywords per page, one-country data | Search screen, after Search Console is connected |
| Google index status | Search screen, after Search Console is connected |
| SEO performance email reports | Through the email service already in use |
| Redirect import and export, 404 export | CSV on the existing screens |

**Left out, with the reason**
- Content AI, AI internal linking, AI visibility, MCP tools: they are AI, and the owner asked for none.
- WooCommerce, EDD, Elementor, Divi, bbPress, AMP, .htaccess sync: these are WordPress parts and Goldfinch is not WordPress.
- Podcast feed and AdSense: Goldfinch has no podcast and no ads.
- Client management and white label: for agencies running many sites.

**Redirect categories, start and end dates, and hit counts** are built too. They need the second SQL file (section 6); until it has been run, the fields stay hidden and every redirect works as before. A redirect with an end date must be temporary (302 or 307), because browsers remember a permanent one. The count covers visits by people and search engines, not "Test a path".

## 6. New database tables (approved 11 December 2026; the owner runs the SQL)

| Table | Holds |
|---|---|
| `seo_focus` | content type, content id, focus keywords, pillar flag |
| `seo_link_checks` | address, last result, pages it appears on, last checked |
| `seo_audits` | each check with its results: site, competitor, page speed, index status |
| `slug_redirect_hits` (second file) | redirect, number of uses, last use |

All are new tables. The second file also adds three empty columns to `slug_redirects` (category, start, end) and one function that adds a hit. No existing row changes. Scores are worked out live and not stored, so they cannot go stale.
Settings for the suite (schema templates, link rules, tracked keywords, report schedule) go in the existing `website_settings` table.
Search Console keeps 16 months of history itself, so positions are read from Google and not copied here.

## 7. What the owner still has to add

1. Done, 11 December 2026: both SQL files have been run (`2026-12-11-seo-suite.sql` and `2026-12-11-redirect-extras.sql`).
2. Done, 11 December 2026: the Google Search Console API and the PageSpeed Insights API are on in Google Cloud project `goldfinch-500410`. The backend code then answered "connected" for `https://goldfinch-adventures.com/`.
3. Done, 11 December 2026: the property `https://goldfinch-adventures.com/` exists in Search Console under the client's Google account, verified through Google Tag Manager, with the service account as a Full user. Removing the Tag Manager container from the site would remove the verification.
4. Done, 11 December 2026: `PAGESPEED_API_KEY` is in the server's backend `.env` (key "Goldfinch CMS PageSpeed", limited to the PageSpeed Insights API) and Google accepted it in a test from the server. The running backend picks it up at the next deploy.
5. In SEO → Settings, if wanted: report addresses, Google News publication name, office addresses. Every switch that changes the live site or sends something is off by default.

## 8. Found on the live site, 11 December 2026

Website check: 86 out of 100, 212 English pages read.
- 92 titles are longer than Google shows.
- Two pairs of pages share a description.
- `/trip-finder` has no single main heading.
- 7 pages have very little text.
- One broken link: `http://serengeti.game/`, on the 6 day safari from Zanzibar.
- 466 of 473 photos have only a name or a number as description; 7 have none.
