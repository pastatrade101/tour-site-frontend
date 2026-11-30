# Content preservation report

Date: 2026-11-30. The brief's preservation policy overrides every other instruction: no rewritten content, no new or removed sections, no redesign, no URL or navigation change, no edited database records, and no change to booking or enquiry flows. This report shows how that was checked, with the measured results.

## Method

1. **Before snapshot.** Taken before any change. For 31 public pages, a headless Chromium (1280×900, reduced motion) saved the page's visible text (`innerText`) and an above-the-fold screenshot.
   - Pages: home, tours (+ a tour), destinations (+ one), accommodation (+ one), safari-styles (+ one), experiences (+ one), travel-styles (+ one), blog (+ an article), expert-advice, compare (+ one), destination-scores, about, contact, safety, a package page, departures, gallery, trip-finder, plan-my-trip, safari-packages, privacy, `/de/tours` and `/de/experiences/chimp-trekking-tours`.
2. **After snapshot.** Same pages, same settings, against the changed code. It was re-run after the last code change of this round.
3. **Text diff.** Line-by-line comparison of the visible text of every page.
4. **Pixel diff.** Canvas comparison of every screenshot.
5. **Head check.** The audit script read each page's head.

## Results

| Check | Result |
|---|---|
| Visible text, 31 pages | **0 pages differ**: identical text and identical character counts |
| Above-the-fold screenshots, 31 pages | **0 % pixel difference on all 31** |
| `/tours` pagination bar (screenshot vs live) | Identical. The page numbers are now `<a>` elements with the same classes. |
| Database records edited | None. All reads were GETs; no SQL was run. |
| URLs / slugs / navigation / redirects | Unchanged |
| Booking / enquiry / contact forms | Not touched. No POST was sent anywhere. |

## What did change, and why it is not a content change

- **The document head.** These pages had only the generic title "Goldfinch Adventures" and now carry their own label:

  | Page | Before | After |
  |---|---|---|
  | `/experiences` | Goldfinch Adventures | Experiences \| Goldfinch Adventures |
  | `/travel-styles` | Goldfinch Adventures | Travel Styles \| Goldfinch Adventures |
  | `/travel-styles/adventure-active` | Goldfinch Adventures | Adventure & Active Tanzania Safaris & Holidays \| Goldfinch Adventures |
  | `/compare` | Goldfinch Adventures | Compare \| Goldfinch Adventures |
  | `/compare/dry-season-vs-green-season` | Goldfinch Adventures | Dry Season vs Green Season \| Goldfinch Adventures |
  | `/destination-scores` | Goldfinch Adventures | Destination Scores \| Goldfinch Adventures |
  | `/departures` | Goldfinch Adventures | Scheduled Departures \| Goldfinch Adventures |
  | `/trip-finder` | Goldfinch Adventures | Trip Finder \| Goldfinch Adventures |

  - Every new title is a string the site already had: the menu or eyebrow label in the page's language, or the record's own name or SEO title.
  - Every other title in the sample is unchanged, word for word.
  - Pages that had two description tags now have one, with the same text the page itself set.
- **Structured data (JSON-LD, not visible).**
  - Offers now say "from" (`AggregateOffer` / `lowPrice`) instead of a fixed price with "in stock". That matches what the page says.
  - Added the tour itinerary day titles and the stay facts (name, description, image, destination), all copied from the page.
  - Added the organisation logo and contact facts from Settings. Empty facts are left out; nothing is invented.
- **Status codes.** Addresses that do not exist now answer 404 instead of an empty 200 page. A busy API answers 503 instead of 404 on stay and journal pages. Visitors see the existing error screen.
- **Rendering location.** Seven page types now render their content on the server instead of in the browser. The text and markup are the same, as the 0-diff results show. Visitors no longer see the loading placeholder before the content appears.
- **Pagination markup.** On `/tours` the page numbers became links. The look and click behaviour are unchanged.

## Business-fact safeguards

- **Prices.** No price was changed. Structured data gives the "from" price as a starting price (`lowPrice`) and no longer claims availability.
- **Properties.** Stay pages describe the property and its destination. No `brand`, `owner` or `offers` is added, so nothing suggests Goldfinch owns or sells the lodge.
- **Contact facts.** Only values set in Settings are used. `support_email` / `support_phone` hold placeholders and are excluded.
- **Reviews and ratings.** Unchanged. The rating markup still appears only when approved reviews exist.
