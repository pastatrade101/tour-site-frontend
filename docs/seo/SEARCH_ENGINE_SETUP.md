# Search engine setup

The steps below need the site owner's accounts. Nothing in this repo signs in anywhere, and none of it is done automatically.

## 1. Google Search Console

1. Go to <https://search.google.com/search-console> and add a property.
   - The **Domain** property (`goldfinch-adventures.com`) covers `www`, the apex, http and https in one place, but it is verified with a DNS TXT record. That is a DNS change, so do it in the domain's DNS panel.
   - Without touching DNS, use a **URL-prefix** property (`https://goldfinch-adventures.com/`) with the **HTML tag** method.
2. For the HTML tag method, copy only the `content` value from the tag Google gives you.
   - Example tag: `<meta name="google-site-verification" content="AbC123…">`. Copy `AbC123…`.
   - Set it on the frontend server as `PUBLIC_GOOGLE_SITE_VERIFICATION=AbC123…`, then rebuild/restart the frontend container.
   - The tag appears on public pages only, and only if the value is a plain token (letters, digits, `-`, `_`).
3. Click **Verify**, then open **Sitemaps** and submit `https://goldfinch-adventures.com/sitemap.xml`.
4. Check after a few days:
   - **Pages** (indexing): watch "Crawled – currently not indexed", "Soft 404", "Not found (404)" and "Server error (5xx)".
     - The soft 404s should fall as Google recrawls the old empty pages and gets a real 404.
     - A rise in 5xx means the API was busy (see FUTURE_RECOMMENDATIONS.md, item 1).
   - **Core Web Vitals**: field data from real Chrome users, mobile and desktop.
   - **Enhancements**: Breadcrumbs, FAQ and the other structured-data reports. Fix anything marked invalid.

## 2. Bing Webmaster Tools (also feeds DuckDuckGo, Yahoo and Copilot)

**Status (2026-11-30): done.** goldfinch-adventures.com is verified with the `BingSiteAuth.xml` file (keep it; Bing rechecks it) and the sitemap is submitted. The steps below are kept for reference.


1. Go to <https://www.bing.com/webmasters>. The quickest route is **Import from Google Search Console** once step 1 is done.
2. Or verify with the **HTML meta tag** method: copy the `content` value of `msvalidate.01` into `PUBLIC_BING_SITE_VERIFICATION`, then rebuild/restart.
3. Submit the same sitemap.

## 3. Requesting a recrawl after changes

- Search Console → **URL Inspection** → **Request indexing**. Use it for a handful of key pages, such as `/`, `/tours`, `/experiences` and one tour. Google limits how many you can request per day.
- The sitemap has no `lastmod` dates on purpose: the CMS has no reliable "content changed" date for every page. Engines recrawl on their own schedule.
- **IndexNow** (Bing, Yandex and others) is not set up. It needs a key file on the site and a backend hook that pings on publish. It is listed in FUTURE_RECOMMENDATIONS.md.

## 4. AI assistants and AI crawlers

- robots.txt allows all crawlers, including GPTBot, Google-Extended and ClaudeBot. That is the current policy and it was not changed.
  - To opt out of AI training while staying in search, add `User-agent: GPTBot` / `Disallow: /`, and the same for `Google-Extended`, to robots.txt.
  - Blocking `Google-Extended` does not affect Google Search.
  - That is a business decision for the owner.
- `/llms.txt` is a plain-text guide for AI assistants, already live and linked from robots.txt.
- Pages that used to render in the browser now send their full text in the HTML, so assistants that do not run JavaScript can read them.

## 5. Checking the site yourself

From `frontend/`:

```bash
npm run seo:audit -- --origin http://localhost:4318
```

```bash
npm run seo:audit
```

The second command audits production. It runs a gentle 60-URL sample: one request at a time, a 4 s pause, and it stops at the first 429/503.

Reports are written to `frontend/seo-reports/seo-audit.md` and `seo-audit.json`. They measure the HTML only and say nothing about rankings.

Don't run `--all` against production at busy times. A full crawl renders about 1,000 pages, and every render calls the API.
