# Title pattern proposal for long page titles (review only; nothing was changed)

**Nothing was changed.** No file edits, no DB writes (every SQL ran with `default_transaction_read_only=on`), no POST requests, no deploy.

## How I checked
- **Overrides:** `page_seo` has 0 rows, so no admin override changes any title. What the code and CMS produce is what goes live.
- **Traffic:** `analytics_events.page_path`, `event_name='page_view'`, last 90 days, admin and lab paths left out, language prefixes merged.
  - About 1,913 of roughly 14,250 sessions in 90 days came from Google with UTM tags, which is most likely Ads. Ads text does not use the `<title>`.
  - Organic Google/Bing sessions without UTM were only about 300. 135 of them landed on the homepage.
  - Some hits look automated: `/data-retention` had 152 views from 152 sessions, and a junk path `/dGVybXMtY2` had 33 views. Treat the ranking as a guide only.
- **Not checked:**
  - Search Console impressions and CTR per page. It is connected inside the CMS, but I did not open it.
  - Backlinks: there is no data source for them here.

## 1. The most important pages (live English titles)

| Page | 90-day views (sessions), all languages | Live title | Chars | Where the title comes from | Why it is long |
|---|---|---|---|---|---|
| /safari-styles/private-tanzania-safaris | 2,629 (1,918) | Private Tanzania Safaris — Serengeti, Ngorongoro & More \| Goldfinch Adventures | 78 | CMS `tour_categories.meta_title`, brand typed into the field | The brand pushes it over (own words 55) |
| / | 2,060 (859) | Tanzania Safari & Zanzibar Tours \| Tailor-Made East Africa Trips \| Goldfinch Adventures | 87 | Code: HOME_SEO, `src/routes/+page.ts:10` | Stacked: 3 parts |
| /safari-styles/safari-from-zanzibar | 1,845 (1,150) | Safari from Zanzibar — Fly to Tanzania's Top Parks \| Goldfinch Adventures | 73 | CMS, brand typed | Brand pushes it over (50) |
| /plan-my-trip | 1,751 (1,019) | Plan My Trip — Build Your Custom Tanzania Journey \| Goldfinch Adventures | 72 | Code: `plan-my-trip/+page.ts:63` + `en.json:1094` | Stacked: label + subtitle + brand |
| /contact | 905 | Contact \| Goldfinch Adventures | 30 | `dictionarySeo` | OK |
| /tours | 853 | Safari & Tour Packages \| Goldfinch Adventures | 45 | `en.json:1478` | OK |
| /tours/1-day-mikumi-safari-from-zanzibar-1 | 561 | 1-Day Mikumi Safari from Zanzibar \| Goldfinch Adventures | 56 | CMS `seo_title` | OK |
| /destinations | 365 | Destinations in Tanzania & East Africa \| Goldfinch Adventures | 61 | Code: `destinations/+page.server.ts:10` | Brand pushes it over. The same English title shows on every language page |
| /1-day-safari-from-zanzibar | 296 | 1 Day Safari from Zanzibar \| Goldfinch Adventures | 49 | CMS (meta_title empty, so the name is used) | OK, and `noindex, nofollow` |
| /3-day-safari-from-zanzibar (and /2-day the same; 170 views) | 225 | 3-Day Tanzania Safari from Zanzibar – Best Routes & Honest Advice \| Goldfinch Adventures | 88 | CMS `safari_packages.meta_title` (65) | The CMS title alone is over 60 (filler tail) |
| /accommodation | 204 | Where to stay — camps, lodges and hotels \| Goldfinch Adventures | 63 | `en.json:1263` | Brand pushes it over; lower case and vague |
| /about, /safari-styles, /safari-packages, /blog, /experiences | 60–237 | About Us / Safari Styles / Safari Packages / Travel Journal / Experiences \| Goldfinch Adventures | 31–38 | Code or locale strings (the /safari-styles and /safari-packages titles are English on every language page) | OK |
| /tours/2-day-tarangire-ngorongoro-midrange-safari-from-zanzibar | 182 | 2-Day Tarangire & Ngorongoro Safari from Zanzibar \| Goldfinch Adventures | 72 | CMS `seo_title` (49) | Brand pushes it over |
| /gallery | 174 | Safari Gallery — Real Moments from Tanzania \| Goldfinch Adventures | 66 | `en.json:944` | Brand pushes it over |
| /tours/3-day-safari-from-zanzibar-nyerere-southern-wilderness | 158 | 3-Day Nyerere Safari from Zanzibar \| Rufiji River & Wildlife \| Goldfinch Adventures | 83 | CMS (60) | Stacked + brand |
| /tours/4-day-safari-from-zanzibar-northern-circuit-active | 156 | 4-Day Safari from Zanzibar: Northern Circuit Active \| Goldfinch Adventures | 74 | CMS (51) | Brand pushes it over |
| /tours/3-day-safari-from-zanzibar-northern-circuit-active | 147 | 3-Day Safari from Zanzibar \| Tarangire, Ngorongoro & Arusha \| Goldfinch Adventures | 82 | CMS (59) | Stacked + brand |
| /tours/3-day-safari-from-zanzibar-manyara-ngorongoro-tarangire | 140 | 3-Day Safari from Zanzibar to Manyara & Ngorongoro \| Goldfinch Adventures | 73 | CMS (50) | Brand pushes it over |
| /4-day-safari-from-zanzibar | 128 | 4-Day Tanzania Safari from Zanzibar – Best Routes & Helpful Tips \| Goldfinch Adventures | 87 | CMS (64) | CMS title alone is over 60 |
| /tours/2-day-safari-from-zanzibar-tarangire-savanna-highlights | 117 | 2 Day Safari from Zanzibar: Tarangire - Savanna Highlights \| Goldfinch Adventures | 81 | CMS (58; the stored value starts with a space) | Stacked + brand |
| Other safari styles | 46–101 | great-migration 89, cultural-experiences 95, family 82, tanzania-honeymoon 81, safari-and-beach 76, chimp 73, luxury 72, nairobi 72, kenya 70, gorilla 66 | — | CMS (all have the brand typed in, except cultural, which is 72 without it) | Stacked, mostly "Name — tagline \| Brand" |
| Top destinations | 22–47 | ngorongoro 53, serengeti 59, tarangire 59, arusha-np 56 are OK. mto-wa-mbu 72, zanzibar 70, northern-serengeti 77, mafia-island 81 | — | CMS `destinations.meta_title`, brand typed | Stacked |
| Journal articles | 22–34 | when-to-travel 72, combine-safari-zanzibar 79, safari-from-zanzibar-explained 79, serengeti-vs-ngorongoro 75, costs 74, lodge-styles 83 | — | CMS `blog_posts.meta_title` (49–60, no brand) + code brand | Stacked; the brand pushes them over |

### The 25 longest titles overall (all languages)
Every one is a tour page. The CMS or translated `seo_title` alone is over 60, and most are stacked.

| Chars | Path |
|---|---|
| 165 | /es/tours/5-day-drive-in-fly-out-safari-from-zanzibar |
| 158 | /fr/tours/5-day-drive-in-fly-out-safari-from-zanzibar |
| 158 | /sw/tours/5-day-drive-in-fly-out-safari-from-zanzibar |
| 157 | /fr/tours/6-day-tanzania-safari-cultural-tour-from-zanzibar |
| 152 | /sw/tours/6-day-tanzania-safari-cultural-tour-from-zanzibar |
| 150 | /fr/tours/6-day-safari-from-zanzibar-with-walking-safari |
| 147 | /it/tours/5-day-drive-in-fly-out-safari-from-zanzibar |
| 145 | /fr/tours/4-day-fly-in-safari-from-zanzibar-to-serengeti-ngorongoro |
| 144 | /es/tours/6-day-safari-from-zanzibar-with-walking-safari |
| 144 | /sw/tours/6-day-safari-from-zanzibar-with-walking-safari |
| 143 | /fr/tours/4-day-safari-cultural-tour-from-zanzibar |
| 139 | /es/tours/6-day-tanzania-safari-cultural-tour-from-zanzibar |
| 139 | /it/tours/6-day-safari-from-zanzibar-with-walking-safari |
| 139 | /it/tours/6-day-tanzania-safari-cultural-tour-from-zanzibar |
| 138 | /es/tours/4-day-fly-in-safari-from-zanzibar-to-serengeti-ngorongoro |
| 135 | /es/tours/4-day-safari-cultural-tour-from-zanzibar |
| 135 | /sw/tours/4-day-fly-in-safari-from-zanzibar-to-serengeti-ngorongoro |
| 135 | /sw/tours/5-day-fly-in-safari-to-serengeti-ngorongoro-tarangire |
| 133 | /es/tours/5-day-fly-in-safari-to-serengeti-ngorongoro-tarangire |
| 133 | /it/tours/4-day-fly-in-safari-from-zanzibar-to-serengeti-ngorongoro |
| 132 | /fr/tours/5-day-fly-in-safari-to-serengeti-ngorongoro-tarangire |
| 132 | /tours/6-day-safari-from-zanzibar-with-walking-safari |
| 132 | /tours/6-day-tanzania-safari-cultural-tour-from-zanzibar |
| 131 | /de/tours/6-day-tanzania-safari-cultural-tour-from-zanzibar |
| 130 | /sw/tours/4-day-fly-in-safari-from-zanzibar-to-serengeti-ngorongoro |

Example of the longest, live (165 chars): "Safari de 5 Días en Tanzania desde Zanzíbar: Serengeti, Cráter del Ngorongoro y Tarangire | Safari con Entrada por Carretera y Salida en Avión | Goldfinch Adventures". The longest English ones are 132 chars, such as "6-Day Tanzania Safari from Zanzibar with Walking Safari Experience | Tarangire, Serengeti /Arusha& Ngorongoro | Goldfinch Adventures".

## 2. Why titles are long (English: 103 over 60)
- **The brand pushes it over:** 67 detail pages plus 3 hub strings (/accommodation, /destinations, /gallery). The page's own words are 38–60 characters, and adding 23 characters of brand takes them past 60.
- **The CMS title alone is over 60:** 31 pages (26 tours, 3 safari packages, 2 safari styles). Dropping the brand cannot fix these; they need a rewrite.
  - Of the 61 live published tours, 56 go over 60 once the brand is added: 26 because the CMS title alone is too long, 30 because of the brand.
  - Across all languages, 246 titles are too long on their own words, mostly translated tour titles: es 55, fr 54, it 44, de 32, sw 30, en 31.
- **Stacked separators:** 79 of the 103 English long titles have two or more parts before the brand, such as "X | Y | Brand" or "X – tagline | Brand". Across all languages it is 396 of 536. The separators are mixed: — – : | and -.
- **Brand typed into the CMS field:** 13 of the 14 safari styles with a meta title, most destinations, and 7 travel styles. `titleWithBrand` (`src/lib/seo.ts:12-15`) then leaves the title alone, so the CMS text decides the length.
- **Hand-written strings in code:**
  - HOME_SEO, `src/routes/+page.ts:10` (en 87; live /de 93; live /fr 105).
  - `plan-my-trip/+page.ts:63` (en 72; de 84; fr 87).
  - `destinations/+page.server.ts:10`, `safari-styles/+page.ts:9` and `safari-packages/+page.ts:7`: English on every language page.
  - `experienceSeoText`, `seo.ts:84`: "{name} | Experiences | Goldfinch Adventures", up to 66.
  - `legal.ts:49`: these titles are short and fine.
  - `en.json:1263`, `:944` and `:1478`.

## 3. Proposed pattern (plain words)
1. **One shape:** `What the page is` + optionally ` – one detail` + ` | Goldfinch Adventures`. Only the brand comes after a pipe. Never "A | B | C | Brand".
2. **Budget:** about 60 characters including the brand. Google cuts by width, about 580 px (`seoPreview.ts:28,33`), not by character count, so a 59-character title with many wide letters can still be cut.
3. **Pages that always keep the full brand:** homepage, About, Contact, legal pages and every listing hub (Tours, Accommodation, Destinations, Safari Styles, Safari Packages, Journal, Experiences, Travel Styles, Compare, Gallery, Plan My Trip). If one is too long, its wording is shortened in code or locale strings; the brand stays.
4. **Detail pages** (tours, packages, safari styles, destinations, articles, lodges, experiences, travel styles, comparisons) follow a brand ladder that fits the brand around the page's own words:
   - The own words plus " | Goldfinch Adventures" fit in 60: keep it, as today.
   - Otherwise, the own words plus " | Goldfinch" fit: use the short form. **This step needs your decision.**
   - Otherwise, if the own words alone are 60 or less: no brand.
   - If the own words alone are over 60: code leaves today's title as it is, full brand included, and the CMS SEO panel flags it for an editorial rewrite. Removing the brand would not fix it. This is a copy job for the client, not code.
5. **Code tidy-ups:**
   - A brand typed at the end of a CMS field is treated as missing, so editors write only the page's own words and the ladder decides.
   - A " | " inside the page's own words is shown as " – ".
   - Both apply to all 6 languages, and the CMS preview (`seoPreview.ts` and `seoContent.ts` already call `titleWithBrand`) stays identical to the live output.
6. **Google:** the site already outputs WebSite JSON-LD with the name "Goldfinch Adventures" and `og:site_name` (`+layout.svelte:299,347`). Google often shows a site name separately above the result, and it can replace a `<title>` with other text, for example when the title is very long or repetitive. Neither is guaranteed, so the brand stays wherever it fits.


| | Short brand | No brand | CMS rewrite needed | Hub strings to reword |
|---|---|---|---|---|
| English (103 long) | 31 | 36 | 31 | 5 |
| All languages (536 long) | 99 | 160 | 246 | 31 |

If you say no to the short form, all of the "short brand" titles go without a brand instead.

## 4. Before and after (characters in brackets)
**Code** means the pattern or a code/locale string changes. **CMS** means the client edits the copy in the CMS.

| # | Page | Before | After | Type |
|---|---|---|---|---|
| 1 | / | Tanzania Safari & Zanzibar Tours \| Tailor-Made East Africa Trips \| Goldfinch Adventures (87) | Tanzania Safari & Zanzibar Tours \| Goldfinch Adventures (55) | Code (HOME_SEO.en). The 5 translations need the same trim |
| 2 | /plan-my-trip | Plan My Trip — Build Your Custom Tanzania Journey \| Goldfinch Adventures (72) | Build Your Custom Tanzania Journey \| Goldfinch Adventures (57) | Code: drop the "Plan My Trip — " prefix. Reuses the existing translations |
| 3 | /accommodation | Where to stay — camps, lodges and hotels \| Goldfinch Adventures (63) | Safari Lodges, Camps & Hotels \| Goldfinch Adventures (52) | Code/locale string (+5 translations; overlaps your item 5) |
| 4 | /destinations | Destinations in Tanzania & East Africa \| Goldfinch Adventures (61) | Tanzania & East Africa Destinations \| Goldfinch Adventures (58) | Code (also needs translating) |
| 5 | /gallery | Safari Gallery — Real Moments from Tanzania \| Goldfinch Adventures (66) | Tanzania Safari Photo Gallery \| Goldfinch Adventures (52) | Code/locale string |
| 6 | /tours, /contact, /about | (45 / 30 / 31) | unchanged | — |
| 7 | /2-day- and /3-day-safari-from-zanzibar | 2-Day Tanzania Safari from Zanzibar – Best Routes & Honest Advice \| Goldfinch Adventures (88) | 2-Day Tanzania Safari from Zanzibar \| Goldfinch Adventures (58) | CMS: delete the filler tail |
| 8 | /4-day-safari-from-zanzibar | …– Best Routes & Helpful Tips \| Goldfinch Adventures (87) | 4-Day Tanzania Safari from Zanzibar \| Goldfinch Adventures (58) | CMS |
| 9 | /safari-styles/private-tanzania-safaris | Private Tanzania Safaris — Serengeti, Ngorongoro & More \| Goldfinch Adventures (78) | Private Tanzania Safaris — Serengeti, Ngorongoro & More (55) | Code. If the client wants the brand, CMS: "Private Tanzania Safaris \| Goldfinch Adventures" (47) |
| 10 | /safari-styles/safari-from-zanzibar | …Fly to Tanzania's Top Parks \| Goldfinch Adventures (73) | Safari from Zanzibar — Fly to Tanzania's Top Parks (50) | Code |
| 11 | /safari-styles/great-migration-safari-tanzania | Great Migration Safaris in Tanzania — Serengeti Migration Planning \| Goldfinch Adventures (89) | Great Migration Safaris in Tanzania \| Goldfinch Adventures (58) | CMS |
| 12 | /safari-styles/tanzania-cultural-experiences | Tanzania Cultural Experiences \| Maasai, Hadzabe, Coffee & Village Visits \| Goldfinch Adventures (95) | Tanzania Cultural Experiences – Maasai & Hadzabe \| Goldfinch (60) | CMS, then code adds the short brand. Alternative: "Tanzania Cultural Experiences \| Goldfinch Adventures" (52) |
| 13 | /safari-styles/family-safari-tanzania | …Private Family Safari Planning \| Goldfinch Adventures (82) | Family Safaris in Tanzania — Private Family Safari Planning (59) | Code |
| 14 | /tours/1-day-mikumi-safari-from-zanzibar-1 | (56) | unchanged | — |
| 15 | /tours/2-day-tarangire-ngorongoro-midrange-… | 2-Day Tarangire & Ngorongoro Safari from Zanzibar \| Goldfinch Adventures (72) | 2-Day Tarangire & Ngorongoro Safari from Zanzibar (49) | Code (the short brand would make it 61) |
| 16 | /tours/3-day-…-nyerere-southern-wilderness | 3-Day Nyerere Safari from Zanzibar \| Rufiji River & Wildlife \| Goldfinch Adventures (83) | 3-Day Nyerere Safari from Zanzibar – Rufiji River & Wildlife (60) | Code |
| 17 | /tours/4-day-…-northern-circuit-active | 4-Day Safari from Zanzibar: Northern Circuit Active \| Goldfinch Adventures (74) | 4-Day Safari from Zanzibar: Northern Circuit Active (51) | Code. CMS note: "Northern Circuit Active" doesn't tell people what the trip is; the client could name the parks (not verified here) |
| 18 | /tours/3-day-…-northern-circuit-active | 3-Day Safari from Zanzibar \| Tarangire, Ngorongoro & Arusha \| Goldfinch Adventures (82) | 3-Day Safari from Zanzibar – Tarangire, Ngorongoro & Arusha (59) | Code |
| 19 | /tours/3-day-…-manyara-ngorongoro-tarangire | …to Manyara & Ngorongoro \| Goldfinch Adventures (73) | 3-Day Safari from Zanzibar to Manyara & Ngorongoro (50) | Code |
| 20 | /tours/2-day-…-tarangire-savanna-highlights | 2 Day Safari from Zanzibar: Tarangire - Savanna Highlights \| Goldfinch Adventures (81) | 2-Day Tarangire Safari from Zanzibar \| Goldfinch Adventures (59) | CMS (code alone would give the old words without the brand, 58) |
| 21 | /tours/1-day-arusha-national-park-… | …from Zanzibar \| Goldfinch Adventures (70) | 1-Day Arusha National Park Safari from Zanzibar \| Goldfinch (59) | Code (short brand) |
| 22 | /tours/1-day-nyerere-national-park-… | 1 Day Nyerere Safari from Zanzibar \| Wild Africa \| Goldfinch Adventures (71) | 1-Day Nyerere Safari from Zanzibar \| Goldfinch Adventures (57) | CMS (code alone: "…– Wild Africa \| Goldfinch", 60) |
| 23 | /tours/1-day-tarangire-national-park-… | 1-Day Tarangire Safari from Zanzibar \| Elephant Encounters \| Goldfinch Adventures (81) | 1-Day Tarangire Safari from Zanzibar \| Goldfinch Adventures (59) | CMS (code alone: "…– Elephant Encounters", 58) |
| 24 | /tours/4-day-…-luxury-safari-from-zanzibar | 4-Day Luxury Safari from Zanzibar \| Tarangire, Serengeti & Ngorongoro \| Goldfinch Adventures (92) | 4-Day Luxury Safari from Zanzibar \| Goldfinch Adventures (56) | CMS |
| 25 | /tours/6-day-safari-from-zanzibar-with-walking-safari | 6-Day Tanzania Safari from Zanzibar with Walking Safari Experience \| Tarangire, Serengeti /Arusha& Ngorongoro \| Goldfinch Adventures (132) | 6-Day Safari from Zanzibar with a Walking Safari \| Goldfinch (60) | CMS (also removes the "/Arusha&" spacing error) |
| 26 | /tours/6-day-tanzania-safari-cultural-tour-… | 6-Day Tanzania Safari & Cultural Tour from Zanzibar – Tarangire,lake manyara, Materuni waterfall & Ngorongoro \| Goldfinch Adventures (132) | 6-Day Safari & Cultural Tour from Zanzibar \| Goldfinch (54) | CMS |
| 27 | /tours/5-day-drive-in-fly-out-… | 5-Day Tanzania Safari from Zanzibar: Serengeti, Ngorongoro Crater & Tarangire \| Drive-In Fly-Out Safari \| Goldfinch Adventures (126) | 5-Day Drive-In, Fly-Out Safari from Zanzibar \| Goldfinch (56) | CMS |
| 28 | /destinations/ngorongoro-crater | (53) | unchanged | — |
| 29 | /destinations/mafia-island | Mafia Island Travel Guide \| Tanzania Marine & Beach Escape \| Goldfinch Adventures (81) | Mafia Island Travel Guide – Tanzania Marine & Beach Escape (58) | Code |
| 30 | /destinations/zanzibar | Zanzibar Travel Guide \| Safari & Beach Holidays \| Goldfinch Adventures (70) | Zanzibar Travel Guide – Safari & Beach Holidays \| Goldfinch (59) | Code |
| 31 | /blog/expert-advice/when-to-travel-to-tanzania | …\| Safari Seasons Guide \| Goldfinch Adventures (72) | When to Travel to Tanzania – Safari Seasons Guide (49) | Code |
| 32 | /blog/expert-advice/safari-lodge-styles-explained | …\| Tanzania Accommodation Guide \| Goldfinch Adventures (83) | Safari Lodge Styles Explained – Tanzania Accommodation Guide (60) | Code |
| 33 | /experiences/safari-from-zanzibar | Safari from Zanzibar (Fly In) \| Experiences \| Goldfinch Adventures (66) | Safari from Zanzibar (Fly In) – Experiences \| Goldfinch (55) | Code (`experienceSeoText` must use the same helper) |

The CMS rewrites use only words already in each record's title, SEO title or description. No new claims were added.

## Decisions that need your input
1. **The pattern itself:** full brand on home, About, Contact, legal pages and hubs; the brand ladder on detail pages; titles over 60 on their own words go to editorial rewrite.
2. **The short form "| Goldfinch":** yes or no. It is used on 31 English titles (99 in all languages). If no, those titles carry no brand.
3. **Brand typed into CMS fields:** should code ignore it (recommended), or should the client delete it by hand in the CMS?
4. **Inner pipes:** may code show " | " inside the CMS words as " – "?
5. **Homepage wording:** "Tanzania Safari & Zanzibar Tours | Goldfinch Adventures" (55) drops "Tailor-Made". Keeping it costs 62 characters ("Tailor-Made Tanzania Safaris & Zanzibar | Goldfinch Adventures").
6. **Share cards (og:title):** should they keep "own words | Goldfinch Adventures"? Share cards are not cut at 60, and today they copy the page title (`+layout.svelte:98`).
7. **Who writes the 31 English CMS rewrites,** and who approves them? Translations should be redone after the English is approved; 215 translated titles are also too long on their own words.
8. **Hub titles hard-coded in English on every language page** (/destinations, /safari-styles, /safari-packages): handle them with your item 5.

## Other things I noticed
These are within 60 characters, so outside this task:
- A double space in "5-Day  Great Migration Luxury Safari".
- Lodge names with typos or odd casing that become titles: "Bougainvillea safar Lodge", "Ngorongoro coffe Lodge", "The castle at ngorongro", "Enkirari wildness camp", "KLM MOUNTAIN RESORT (MARANGU)". Bougainvillea is an organic landing page on /es and /it.
