# Experiences vs Safari Styles: duplicate content report

Date: 2026-11-30. Scope: the 14 trip themes (tour categories), each published at `/experiences/{slug}` and `/safari-styles/{slug}`, in 6 languages (84 pairs).

## What was found

Both pages of a pair are built from the same `/categories/{slug}` record.

- **The pages themselves are different.** The Experiences page is a short theme page (158–357 words) with a list of trips. The Safari Styles page is the full guide (1,274–1,981 words) with the planner form, overview, planning guide and FAQs. They have different main headings. On average only about 10 % of their wording overlaps (5-word shingle Jaccard 6–15 %).
- **Their search snippet was the same.** Both pages took the title and description from the same CMS fields (`meta_title`, `meta_description`). In English, 13 of 14 pairs had the same title and all 14 had the same description. Search engines then see two pages competing for one snippet and usually show only one of them, not always the one you would choose.

So the duplication was in the metadata, not in the pages.

## Options weighed

| Option | Effect | Verdict |
|---|---|---|
| Merge each pair into one page and redirect the other | Removes the duplicate, but changes addresses, menus and internal links | Not done: the brief rules out address and navigation changes |
| Canonical from one page to the other | Asks Google to show only one page | Not done: the pages are about 90 % different, so Google treats such a canonical as a hint it often ignores, and the short page would leave search |
| `noindex` one side | Removes one page from search | Not done: removes a real page and its links from search |
| **Give each page its own title and description** | Two distinct snippets; nothing visible changes | **Done** |

## What changed (metadata only, no visible change)

- **Safari Styles page:** unchanged. It keeps the CMS search title and description, because it is the full guide for the theme.
- **Experiences page:**
  - **Title:** its own heading and its section, as its breadcrumb reads: `{name} | Experiences | Goldfinch Adventures`. The section name is translated, for example "Erlebnisse" in German.
  - **Description:** its own visible intro (`description`, then `short_description`). If that text is the same as the guide's description, the description lists the trips the page shows instead.
- Code: `experienceSeoText` / `safariStyleSeoText` in `src/lib/seo.ts`, used by both routes; tests in `src/lib/seo.test.ts`.
- Checked against live data for all 84 pairs (14 themes × 6 languages): 0 pairs share a title or description, and 0 Experiences pages are left without a description. Visible page text is unchanged.

## Per pair (English)

"Before" is the snippet both pages shared. Words and overlap are measured on the pages as rendered.

| Theme | Before: title / description | Words: Experiences / Safari Styles | Wording overlap | Experiences title now | Safari Styles title (unchanged) |
|---|---|---|---|---|---|
| Private Tanzania Safaris | same / same | 336 / 1,901 | 10 % | Private Tanzania Safaris \| Experiences \| Goldfinch Adventures | Private Tanzania Safaris — Serengeti, Ngorongoro & More \| Goldfinch Adventures |
| Safari from Zanzibar (Fly In) | same / same | 357 / 1,981 | 11 % | Safari from Zanzibar (Fly In) \| Experiences \| Goldfinch Adventures | Safari from Zanzibar — Fly to Tanzania's Top Parks \| Goldfinch Adventures |
| Safari & Beach Holidays | same / same | 319 / 1,873 | 12 % | Safari & Beach Holidays \| Experiences \| Goldfinch Adventures | Tanzania & Zanzibar Holidays — Safari and Beach Trips \| Goldfinch Adventures |
| Great Migration Safaris | same / same | 306 / 1,892 | 10 % | Great Migration Safaris \| Experiences \| Goldfinch Adventures | Great Migration Safaris in Tanzania — Serengeti Migration Planning \| Goldfinch Adventures |
| Family Safaris in Tanzania | same / same | 164 / 1,621 | 6 % | Family Safaris in Tanzania \| Experiences \| Goldfinch Adventures | Family Safaris in Tanzania — Private Family Safari Planning \| Goldfinch Adventures |
| Tanzania Honeymoon Safaris | same / same | 158 / 1,642 | 6 % | Tanzania Honeymoon Safaris \| Experiences \| Goldfinch Adventures | Tanzania Honeymoon Safaris — Private, Romantic Itineraries \| Goldfinch Adventures |
| Luxury Tanzania Safaris | same / same | 304 / 1,525 | 15 % | Luxury Tanzania Safaris \| Experiences \| Goldfinch Adventures | Luxury Tanzania Safaris — Private Safari Planning \| Goldfinch Adventures |
| Safari from Nairobi | same / same | 176 / 1,347 | 10 % | Safari from Nairobi \| Experiences \| Goldfinch Adventures | Safari from Nairobi — Day Trips & Multi-Day Tours \| Goldfinch Adventures |
| Chimp Trekking Tours | same / same | 160 / 1,329 | 9 % | Chimp Trekking Tours \| Experiences \| Goldfinch Adventures | Chimpanzee Trekking Tours — Mahale, Gombe & Kibale \| Goldfinch Adventures |
| Cultural Experiences | different / same | 177 / 1,334 | 10 % | Cultural Experiences \| Experiences \| Goldfinch Adventures | Tanzania Cultural Experiences \| Maasai, Hadzabe, Coffee & Village Visits \| Goldfinch Adventures |
| Beach Holidays | same / same | 173 / 1,336 | 10 % | Beach Holidays \| Experiences \| Goldfinch Adventures | Zanzibar Beach Holidays After Safari \| Goldfinch Adventures |
| Gorilla Trekking Tours | same / same | 166 / 1,329 | 9 % | Gorilla Trekking Tours \| Experiences \| Goldfinch Adventures | Gorilla Trekking Tours — Bwindi & Volcanoes \| Goldfinch Adventures |
| Kenya & Tanzania Tours | same / same | 161 / 1,718 | 6 % | Kenya & Tanzania Tours \| Experiences \| Goldfinch Adventures | Kenya & Tanzania Tours — Combined Safari Routes \| Goldfinch Adventures |
| Honeymoon Safaris | same / same | 308 / 1,274 | 6 % | Honeymoon Safaris \| Experiences \| Goldfinch Adventures | Honeymoon Safaris \| Goldfinch Adventures |

## Recommendations for the content team (not changed: content is theirs)

1. **Honeymoon Safaris (`honeymoon-safaris`).** Its Safari Styles page has the generic heading "Tanzania Safari Planned With Local Expertise" and the intro "Explore tanzania safari with local planning support." Neither mentions honeymoons. It also has no search title. To fix it: Admin › Categories › Honeymoon Safaris, then the landing editor's hero, then the SEO title.
2. **Two honeymoon themes.** "Honeymoon Safaris" and "Tanzania Honeymoon Safaris" are separate themes with very similar names, so they target the same searches. Decide whether both are needed. Merging them would change addresses, so it needs your approval and a redirect.
3. **Beach themes.** "Beach Holidays" (Zanzibar after safari) and "Safari & Beach Holidays" are close in meaning. Their titles are already distinct. Keep the intros clearly different.
4. **Generic headings.** Six more Safari Styles pages use the default heading "{name} Planned With Local Expertise": Luxury Tanzania Safaris, Safari from Nairobi, Chimp Trekking Tours, Cultural Experiences, Beach Holidays and Gorilla Trekking Tours. A specific heading, like the one on Private Tanzania Safaris, would help both visitors and search.
