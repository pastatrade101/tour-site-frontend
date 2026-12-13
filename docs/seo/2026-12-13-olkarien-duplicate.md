## Olkarien duplicate investigation (read-only, nothing changed)

This is a proposal and needs your confirmation. I did not hide, redirect, edit or deploy anything. I used only read-only SQL (`default_transaction_read_only=on`), GET requests to the public API and sitemap, and file reads.

### Verdict
**Keep `7f9e10d6…` at `/accommodation/olkarien-eco-safari-camp`. Retire `9acb3144…` at `/accommodation/olkarien-eco-safaricp` after confirmation.** The evidence says both records describe the same property:
- The English description is identical in both (same md5 `95e8d676…`, 2,012 chars), and so is the short description.
- Both have the same destination (Central Serengeti, `08b3a37d…`).
- Both were created by the import 1.2 s apart on 2026-08-14.
- The text of both was pasted by the same editor about a minute apart (audit_logs 12:29:14 and 12:30:12).
- The client's source photo folders file the camp twice: `~/Downloads/SAFARI ACC/CENTRAL SERENGETI/LUXURY/Olkarien eco safariCP` and `.../MID RANGE/Olkarien eco safari camp` (both folders are now empty).
- The site's own SEO audit (seo_audits `19f54b0c…`, 2026-12-11, tests[11]) already flags the two pages as sharing a description.

### Field-by-field comparison (lodges row; differences only)
| Field | 7f9e10d6 (keep) | 9acb3144 (retire) |
|---|---|---|
| name | Olkarien eco safari camp | Olkarien eco safariCP |
| slug | olkarien-eco-safari-camp | olkarien-eco-safaricp |
| accommodation_level / lodge_type | MID_RANGE / TENTED_CAMP | LUXURY / ECO_LODGE |
| hero_image_url / mobile_hero_image_url | null | `47274776….avif` (its own photo 05) |
| image_url | null | `8be2aff8….avif`, which is **the keep record's photo 05** |
| created_at / updated_at | 10:53:03 / 12:29:14 | 10:53:05 / 18:56:45 (the 18:56 edit only set the 3 image fields, per audit_logs) |

The other 48 columns are identical:
- Same description, short_description, destination, currency, status=published, indexable=true, show_property_publicly=true, show_rates_publicly=false.
- Empty on both: SEO fields, price, coordinates and every detail field.

### Related data
- **FK tables** (found through pg_constraint): itinerary_days, lodge_alternatives (both columns), amenities, destinations, experiences, highlights, inclusions, rate_room_types, rate_seasons, rate_sheets, rooms, seasonal_rates, suppliers, lodge_tours.
  - **Every one of them is empty for both records**, apart from lodge_images (6 vs 5).
  - Room images, room rates and child rates are also 0, because there are no rooms or rate room types.
  - Public API agrees: `/api/lodges/<slug>` shows `featured_in_tours: []`, 0 rooms, rates, highlights, inclusions, experiences, alternatives and amenities for both.
- **Text/JSON references:** I searched every text, JSON, array and uuid column in the public schema for "olkarien" and both ids.
  - **No tour, itinerary day, blog post, page_seo, FAQ, seo_focus, lead or redirect refers to either record.**
  - Only exception: the **soft-deleted** package "Demo — 6-Day Classic Safari from Zanzibar" (`52b45266…`, deleted 2026-09-26). It lists `9acb3144` at `sections[2].routes[0].comforts[1].accommodation_ids[3]` and `routes[3].comforts[2].accommodation_ids[0]`. It is not public; swap the id if it is ever restored.
  - No hard-coded slug in `frontend/src` or `backend/src`.
- **Translations:** both have 6 published `content_translations` (en, de, es, fr, it, sw). `available_locales` from the API is the same 6 for both.
  - The 5 foreign versions are separate machine translations of the same English text (different hashes and lengths). They hold no unique information.
  - Each translation stores its own `name`: `Olkarien eco safari camp` / `Olkarien eco safariCP`.
- **Images:** 11 files, **none shared** between the galleries. File URLs, sizes and blurhashes all differ (media_library). All sit on the same R2 bucket and are category EXTERIOR.
  - Keep record: `Olkarien eco safari camp 01–06` = c4d744da (cover), 30d78ff5, a06d9b20, 7966adaa, 8be2aff8, 0f149c3d.
  - Retire record: `Olkarien eco safariCP 01–05` = 35a2bbd7 (cover), 61b3afea, 1994f85c, 9a8e6992, 47274776.
  - I did not open the photos, so whether all 11 show the same camp has not been checked visually.

### Traffic (analytics tables; today 2026-12-13, so the 90-day cutoff is 2026-09-14)
| | page_view events, all time / last 90 d | landing sessions (all within 90 d) |
|---|---|---|
| keep (all locales) | 13 / 12 (en 4, de 2, es 2, fr 1, it 1, sw 3; 2026-08-29 → 12-01) | 24 (en 6, de 3, es 6, fr 3, it 2, sw 4) |
| retire (all locales) | 11 / 11 (en 4, es 2, fr 2, it 1, sw 2; 2026-09-29 → 12-06) | 26 (en 6, de 1, es 11, fr 3, it 2, sw 3) |

- All 50 landing sessions have no referrer, no UTM tags and only 1 page view.
- For scale: the whole site logged 20,990 page views since 2026-08-04, of which 1,112 were on lodge pages across 55 lodges.
- Traffic is negligible and roughly equal, so it does not favour either record. I did not look into why sessions outnumber events.

### Search and backlink data
- **No Search Console or backlink data is stored in the database.**
  - The only seo_* tables are seo_audits, seo_focus and seo_link_checks; seo_link_checks has 0 rows.
  - The `seo_suite` setting holds only configuration.
  - Search Console is queried live with an in-memory cache only (`backend/src/services/search-console.service.ts:92-111`), behind the CMS login. I could not read it.
- The Search Console API has no Links report. **Backlink data is not available to me.** You could check it in the Search Console web UI (Links report, Performance > Pages filtered on "olkarien", URL Inspection for both URLs), which needs your sign-in.
- No 404s were logged for either URL (error_logs = 0).
- slug_redirects has no rule for either slug.

### Why keep 7f9e10d6
1. **Cleaner URL and name.** The slug already matches the name the content itself uses ("Olkarien Eco Safari Camp"); only the capitals need fixing. "safariCP" looks like a folder-name leftover. I did not check the name on the web.
2. **More photos:** 6 against 5. Its missing hero and main image hardly matter, because the detail page uses the gallery cover first (`frontend/src/routes/accommodation/[slug]/+page.svelte:81-85`).
3. **No connections or rates on either side**, and traffic is equal, so nothing extra has to be moved.
4. **Keeping 9acb3144 instead would mean changing its slug.** `lodges_slug_key` is a unique index that also covers soft-deleted rows, and `createUniqueSlug` would hand out a suffixed slug. That means extra steps and risk.

### What to move onto 7f9e10d6 (after confirmation)
- The 5 CP gallery photos (35a2bbd7, 61b3afea, 1994f85c, 9a8e6992, 47274776), after a visual check. Rewrite their alt texts: they currently read "Olkarien eco safariCP — photo N" in lodge_images and "Olkarien eco safariCP 0N" in media_library.
- Optional: set hero, mobile hero and main image, since the cards use them (navbar uses `hero_image_url || image_url`, `Navbar.svelte:350`). The CP choices were 47274776 for hero and 8be2aff8 for main.
- **Classification:** client decision between MID_RANGE/TENTED_CAMP and LUXURY/ECO_LODGE. The text says "eco-luxury … camp" with a pool and spa. This choice decides which safari-style pages list the lodge (`safari-styles/[slug]/+page.ts:72` filters on accommodation_level).
- **Name:** change it to "Olkarien Eco Safari Camp", and change it in all 5 translations too. Otherwise the translated pages keep the old casing. The English edit will also mark the translations "possibly outdated" (`backend/src/utils/translations.ts:906-912`).
- Nothing else is unique: no rates, rooms, suppliers, amenities, tours or FAQs.

### Redirect, internal links and sitemap
- **One CMS redirect is enough:** `/accommodation/olkarien-eco-safaricp` → `/accommodation/olkarien-eco-safari-camp`, 301, active, no end date. This matches the existing 67 rules, which are all 301 with no locale prefix.
  - **Locale variants are handled by that one rule.** A rule without a language prefix also catches `/de|sw|fr|es|it/...` and keeps the visitor's language (`backend/src/controllers/redirects.controller.ts:51,64-110`). So `/de/accommodation/olkarien-eco-safaricp` goes to `/de/accommodation/olkarien-eco-safari-camp`.
- **Catch:** redirects fire only when the page returns 404 (`frontend/src/hooks.server.ts:192-212`). The CP record has to stop resolving:
  - **Soft-delete it in the CMS** (`deleted_at`). Setting `show_property_publicly=false` would also work.
  - **Changing the status to draft is not enough.** The public `GET /api/lodges/:slug` has no status filter (`backend/src/controllers/lodges.controller.ts:47-57`), so a draft page would still answer 200. Today all 55 lodges are published and public, so this has no live effect now.
  - Create the redirect first, then soft-delete, so there is no 404 gap.
- **Internal links update themselves.** Every link to a lodge is built from the lodges list: /accommodation, the "other places to stay" rail, the destination page, the navbar menu, safari-style pages, compare, llms.txt and the CMS link picker. Soft-deleting removes the CP links; there are no stored links to edit.
- **Sitemap:** the live `/sitemap.xml` (1,044 URLs) currently lists **12 Olkarien URLs**, 6 per record. The sitemap leaves out deleted and non-public lodges (`backend/src/controllers/sitemap.controller.ts:28-31`), so the 6 CP URLs drop out by themselves. I did not check how long the sitemap is cached.
- **Checks after applying:**
  - all 6 CP URLs return 301 to the matching-language camp URL
  - the camp pages return 200
  - the sitemap shows 6 Olkarien URLs
  - the SEO site audit no longer reports the duplicate description

### Decisions needed from you or the client
1. Confirm that the two records are the same property. A quick visual check of the 11 photos would help.
2. Choose the correct level and type: MID_RANGE/TENTED_CAMP or LUXURY/ECO_LODGE.
3. Confirm the display name "Olkarien Eco Safari Camp".
4. Approve the merge, the redirect and the soft-delete, in that order.
