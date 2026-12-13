# 1 Day Safari from Zanzibar: is it active, accurate and distinct? (read-only check)

I changed nothing: no file edits, no database writes, no POST requests, no deploy. Every SQL query ran with `default_transaction_read_only=on`. I sent about 10 GET requests to the live site, roughly 1 per second.

**Short answer:** it is **active** (paid ads go to it and it has produced 5 enquiries) and **distinct** (a hub page comparing three day trips, not a copy). It is **not accurate enough to index yet**. **Verdict: needs client input.** It is worth marketing once the client confirms the points in section 5 and the content fixes are made. Until then keep noindex.

---

## 1. The page and its translations

**The record** (`safari_packages` id `cfdd7230…`):
- Status published, `indexable=false`, `tour_id` null.
- `meta_title`, `seo_title` and `meta_description` are all NULL.
- Created 2026-10-16 04:41. The audit log shows it was published at 07:33 with indexable left off, and last edited at 07:38.
- 7 blocks: facts, prose, routes, inclusions, advisor, faq, enquiry.
- The routes block names 3 tours:
  - Option 1: `1-day-mikumi-safari-from-zanzibar-1`
  - Option 2: `1-day-tarangire-national-park-safari-from-zanzibar`
  - Option 3: `1-day-nyerere-national-park-safari-from-zanzibar`

**The live page** (`/1-day-safari-from-zanzibar`):
- Returns 200 with `<meta name="robots" content="noindex, nofollow">`.
- The title falls back to the package name: `1 Day Safari from Zanzibar | Goldfinch Adventures`. The description falls back to the hero subtitle, cut off with "…" (`[slug]/+page.ts:167-173`).
- Canonical points to itself.
- `/de/` is also noindex. Its title is `1-Tages-Safari ab Sansibar | Goldfinch Adventures`.

**Translations:** all 5 exist (sw, de, fr, es, it), saved and published 2026-10-16 between 07:17 and 07:18.
- Each has 57 of 57 filled fields, the same keys as the English.
- I compared German against English field by field. For fr, es, it and sw I checked structure and length and spot-checked a few fields; I did not proofread them fully.
- The CMS will mark all 5 as "outdated": the stored hash `4d62fa08…` differs from the current English hash `511d992c…`. The audit log shows why. The only English edit after translation (07:38) removed an empty paragraph (a zero-width space) from FAQ 6. No wording changed, so the translations still match the content.
- The translations faithfully copy the English mistakes: the FAQ 5 mismatch, "3 Options" and "all three parks".
- Their `meta_title` and `meta_description` are empty strings. The translation overlay skips empty values (`translations.ts:1131`), so once an English meta title is set, all 5 languages will show the English one until they are translated. That matters most for `/de/`, which gets all the traffic.

## 2. Accuracy against the site's own data

Prices shown on the page come from the linked tours' group rates (`tour_group_prices`), per person:

| Tour | 2 people | 6 people | 1 person / 7+ |
|---|---|---|---|
| Mikumi | $704 | $640 | on request |
| Tarangire | $895 | $685 | on request |
| Nyerere | $750 | $695 | on request |

The prices table is consistent. These are the problems:

| Claim on the page | What the site's data says | Status |
|---|---|---|
| Facts "ROUTES: 3 Options"; FAQ title and FAQ 4 "Across all three parks" | A 4th tour is published and in the sitemap: `1-day-arusha-national-park-safari-from-zanzibar` ($685, updated 2026-10-20, after this page). A draft blog says "four parks we fly to and back in one day". | Out of date: client should decide on adding it as Option 4 |
| Mikumi price (Option 1) | Group rates and `price_from` give $640. The tour's own price option says "Standard private rate" $604, and its meta description says "Prices start from USD 604". | Contradiction inside the linked tour |
| "your safari starts directly from the airstrip (Mikumi/Nyerere)" | Nyerere tour: "After landing, you head straight into…" (supported). Mikumi tour only says the guide meets you on the mainland "before setting off toward Mikumi"; the draft blog gives "Drive after landing: short". | Mikumi part not supported |
| Tarangire bullet: "Short transfers" | The Tarangire tour has a flight to Arusha, then "travel by safari jeep toward Tarangire" with no time given. The draft blog says "about 2 hours each way". | Contradicted by the site's own draft |
| Nyerere: "seasonal boat safari" | The tour says boat "where flight and activity schedules allow". Its highlight "Cruise the Rufiji River at dawn" does not fit an early-morning flight in. No boat line in its inclusions or activities. "Seasonal" appears nowhere. | Unsupported: needs confirmation |
| Nyerere: "UNESCO World Heritage Site" | 0 tour or destination rows mention UNESCO or World Heritage. | Unsupported by site data (not judged true or false) |
| Advisor: "whether you prefer a private or shared safari can influence the overall price" | All three tours are private ("This private safari", "Private 4×4 safari vehicle"). No shared option exists in the data. | Unsupported |
| Inclusions list (taxes/VAT, drinks, tips "USD 25 pp/day") | Copied almost word for word from the Nyerere tour. The Tarangire tour lists no taxes/VAT and only "Drinking water". Mikumi lists "soft drinks and beer". | Mostly fine; make consistent |
| FAQ 5: "Is a 1-day safari suitable for families or children?" | The answer is a packing list ("A small day bag is enough…") and repeats FAQ 1's topic. Same in all 5 languages. | **Wrong answer under that question.** Once indexed, `[slug]/+page.svelte:110` would put it in the FAQPage structured data. |
| Copy quality | "anearly" (FAQ 1), "Tarangire Nationalpark", a double space in the FAQ title, typographic ligatures (ﬀ/ﬃ) in "giraﬀes", "buﬀalo", "oﬀers", "eﬃcient", "aﬀect" (the text never contains the plain word "giraffes"), empty zero-width-space paragraphs, a trailing space in the hero title. | Fix before indexing |

Problems in the linked tours themselves:
- Mikumi: every inclusion and exclusion line appears twice, and it includes "listed accommodation" on a trip with no overnight stay.
- Nyerere: meals field says "Lucnch".
- Tarangire: day title "Frrom zanzibar".
- A draft duplicate `1-day-mikumi-national-park-safari-from-zanzibar` (price 0) lists Nyerere inclusions.
- The rate note on the page says prices are "based on shared double/twin accommodation", which does not apply to a day trip.

## 3. Distinctness

**Against the 2-, 3- and 4-day siblings:** same template (the same 7 blocks, the same "Choose a N-day Safari from Zanzibar Route that Fits your Style" heading, the same enquiry title "Get Your Tanzania Safari Quote from Zanzibar"), but its own copy.
- Text overlap with place names and numbers masked out (the checker's method): **2.7% / 3.5% / 3.2%** against the 4-, 2- and 3-day pages. Without masking: 2.5–3.1%.
- Its FAQs are its own. The siblings share almost identical FAQs with each other ("How long are game drives—and why is there often a midday break?", "Is the safari private or shared…").
- Its advisor note is its own: "A Great Day Safari Starts with Choosing the Right Park". All three siblings use "The Trip Is Won or Lost in the Planning Details".
- Unlike the siblings, it has no PRICE fact (theirs: "from $1271", "from $$1,586" with a typo on the 3-day, "from $1,898").

**Against the 1-day tour pages:** 0.0–0.5% shared 5-word phrases. It works as a comparison hub that routes to the tours, not as a copy of one. Shared phrases are short, e.g. "Best for: classic highlights in one day", which also appears in the Tarangire tour.

**What `packageDifferentiation.ts` reports**, from running the real module locally with tsx against live rows, set up the same way as the admin page (rivals are published and indexable, `+page.svelte:249-251`; `itinerary_day_count=0` because no tour is linked):
- Verdict **"strong"**, no acknowledgement needed, no similar pages listed (nothing reaches the 0.40 report level, `:67`; the clone level is 0.72, `:65`).
- Missing only `itinerary_detail` (`:243`). The 2/3/4-day pages get the same result.
- 1,224 words across 7 blocks.
- Blind spots:
  - "Talks about timing" passes only because "best time" (`:86-91`) matches "at the best time of day"; the page has no months or seasons.
  - "Gives money detail" passes on words (price, budget, park fees, usd); the only figure in the package's own text is "USD 25" for tips.
  - The checker reads package blocks only, not the linked tours' rate tables.

**Possible competition:** a **draft** blog post `blog_posts.slug = 1-day-safari-from-zanzibar` (created 2026-12-08), "1-Day Safari from Zanzibar: Nyerere, Tarangire or Arusha National Park?", meta title "1-Day Safari from Zanzibar | Goldfinch", covers the same search. Its $895 and $750 two-person prices do match `tour_group_prices`. If both go live, give them different roles (package for booking, blog as the guide that links to the package) and clearly different titles. A second draft, `tarangire-day-trip`, links to the blog, not to the package.

## 4. Links, sitemap and analytics

- **Internal links:**
  - Linked from `/safari-packages` (the server-rendered HTML has `href="/1-day-safari-from-zanzibar"`); that listing does not filter on indexable (`routes/safari-packages/+page.ts:15`).
  - Not linked from the footer (it filters `indexable===true`, `Footer.svelte:77-79`), the homepage, the 2-day page, other packages, safari styles or published blog posts.
  - A regex search of every public table found no links in content, navigation or settings.
  - No reference in frontend or backend code.
- **Sitemap:** absent. 1,044 entries; the 2/3/4-day pages are present in all 6 languages. The sitemap controller keeps only `indexable=true` (`sitemap.controller.ts:32`). All 4 published 1-day tours are in it.
- **Analytics** (first-party `analytics_events` / `analytics_sessions`):

| Path | Page views | Sessions | Other activity |
|---|---|---|---|
| `/de/` | 283 | 230 | 107 form opens, **5 `request_trip_submitted`** |
| English | 9 | 4 | — |
| `/fr/` | 3 | — | — |
| `/es/` | 1 | — | — |

- German views ran 2026-10-18 to 2026-11-14.
- About **200 sessions landed with `utm_source=google`, `utm_medium=cpc`**: it was used as a Google Ads landing page.
- Weekly views: 73, 119, 87, then 8, 2, 2 after about 9 November. The last paid session was 2026-11-12. Whether the campaign is still running cannot be checked from here.
- **Leads:** 5 `booking_requests` (all German, 2026-10-25 to 2026-11-03) carry this package's slug. Route choices: Mikumi ×2, Tarangire ×1, Nyerere ×1, "Not sure yet" ×1. All are "pending", like all 63 enquiries since 15 October. No personal data was read or printed.

## 5. Verdict and proposal

**Market it: needs client input.** It is a real, distinct hub that already brings in enquiries. The client must confirm before indexing:
1. All three options are still sold, and whether to add Arusha National Park as Option 4. That would change the facts, the FAQ title and FAQs 3 and 4.
2. The Mikumi price: $604 or $640.
3. Whether the Mikumi flight lands inside or near the park.
4. Tarangire transfer time (replace "Short transfers").
5. Nyerere boat safari: included, optional or seasonal.
6. The UNESCO wording.
7. Whether a shared option exists; if not, drop "private or shared".

Content fixes:
- Replace FAQ 5 with a real packing question, or retitle it.
- Fix the typos and ligatures.
- Optionally add a PRICE fact like the siblings.
- Then update all 5 translations, including the new meta fields.

**How the siblings' titles look today:**
- 2-day: "2-Day Tanzania Safari from Zanzibar – Best Routes & Honest Advice" (65 characters)
- 3-day: "3-Day Tanzania Safari from Zanzibar – Best Routes & Honest Advice" (65)
- 4-day: "4-Day Tanzania Safari from Zanzibar – Best Routes & Helpful Tips" (64)

`titleWithBrand` (`seo.ts:12-15`) adds " | Goldfinch Adventures", so they render at about 88 characters. A `meta_title` therefore has to be **37 characters or fewer** to stay within 60 with the brand.

**Proposed English meta title:**
- `meta_title` = **`1-Day Tanzania Safari from Zanzibar`** (35). It renders as **"1-Day Tanzania Safari from Zanzibar | Goldfinch Adventures" (58)**, which matches the H1 and the siblings' wording.
- Alternative without the brand, only if the brand policy allows it through a page_seo override (`+layout.svelte:97` uses the override title as written): "1-Day Safari from Zanzibar: Mikumi, Tarangire or Nyerere" (56). It goes out of date if Arusha is added.

**Proposed meta description** (146 characters; every claim is backed by all three tours' inclusions and itineraries):
> Fly from Zanzibar for a 1-day safari in Mikumi, Tarangire or Nyerere. Domestic flights, park fees and a private guide included. Back the same day.

Sibling-style alternative (149):
> Compare 1-day safaris from Zanzibar to Mikumi, Tarangire or Nyerere. Domestic flights, park fees and private guide included. Request your free quote!

**Enable indexing only after the client confirms** it should be marketed and the fixes above are live. Turning it on adds the page to the sitemap and footer and emits FAQPage structured data, which would currently include the broken FAQ 5. Until then, leave `indexable=false`.

## What I could not check

- **Search Console:** no stored data; the page is noindex, so little organic traffic is expected.
- **Backlinks:** no data source available.
- **Google Ads:** no access to the account, so I cannot see whether the campaign is still running.
- **Translations:** fr, es, it and sw were not proofread in full.
