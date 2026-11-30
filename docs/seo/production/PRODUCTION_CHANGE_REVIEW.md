# Production change record: SEO round (2026-11-30)

Deployed on 2026-11-30 after the owner said "deploy". Server: root@157.173.97.32.

## What changed

| # | Change | Where |
|---|---|---|
| 1 | Caddy: `http://www` → one 301 to the apex (path and query kept); `X-Goldfinch-Internal-Key` / `X-Goldfinch-Client-Ip` stripped from every incoming request; gzip/zstd for anonymous GETs to public API JSON only (never with `Authorization`) | `/etc/caddy/Caddyfile` (= `Caddyfile.proposed`) |
| 2 | Code: frontend `32f389e`, backend `412cc69` | `/root/app/services/goldfinch-{frontend,backend}` |
| 3 | `INTERNAL_API_KEY` (64 hex, generated on the server, never printed) in both `.env` files; `ADDRESS_HEADER=X-Forwarded-For`, `XFF_DEPTH=1` in the frontend `.env` | `goldfinch-backend/.env`, `goldfinch-frontend/.env` |
| 4 | Backend published on loopback only: `127.0.0.1:5000:5000` (was `5000:5000`, open to the internet) | `goldfinch-backend/compose.yaml` |

The frontend was already published on `127.0.0.1:3000`, which is what makes `ADDRESS_HEADER` safe: only Caddy can reach it.

## Verified after deploy

- Both containers healthy; `docker ps` shows `127.0.0.1:5000` and `127.0.0.1:3000` only. Port 5000 is unreachable from outside.
- `http://www.goldfinch-adventures.com/tours?x=1` → one 301 → `https://goldfinch-adventures.com/tours?x=1` → 200.
- `/api/tours?limit=100`: 260,558 B plain, 28,054 B gzip. With `Authorization`: not compressed. HTML stays brotli from the app (no double encoding).
- 22 key pages: 200, exactly one meta description each. Unknown tour/destination/experience/compare addresses (incl. `/it/tours/x`): 404.
- The key appears in no page, API response, response header or container log. A forged key sent through Caddy is stripped (normal 200).
- Backend access log shows real visitor addresses on server-rendering calls, so the internal allowance and per-visitor limits are active.
- Throttled `npm run seo:audit` on production (58 of 1,044 sitemap URLs, one at a time): 58 OK, 58 indexable, robots.txt references the sitemap, median response 2.3 s. Its only flag (3 × `title-duplicate`) is the German and Spanish versions of the same stay sharing the lodge's name; each has its own canonical and hreflang, so this is expected and not an issue.
- Re-check of items raised by an external audit tool (which was reading pre-release copies): `/expert-advice` serves its 6 guide links with no loading text; `/destinations` and `/compare` have their own titles and descriptions; JSON-LD parses on all sampled pages and the tour `lowPrice` matches the visible "Starting from" price.
- Open, minor: `/tours?page=2` and later pages carry canonical `/tours`. Google's guidance is a self-referencing canonical per page. Not changed; fix offered to the owner.

## Rollback (each step independent)

Backups: `/root/backups/seo-20261130/` (Caddyfile, compose.yaml, backend.env, frontend.env). Images: `goldfinch-backend:pre-seo-20261130`, `goldfinch-frontend:pre-seo-20261130`.

1. **Caddy:** `cp /root/backups/seo-20261130/Caddyfile /etc/caddy/Caddyfile && caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy`
2. **Internal key only:** remove the `INTERNAL_API_KEY`, `ADDRESS_HEADER` and `XFF_DEPTH` lines from both `.env` files (or restore `backend.env` / `frontend.env` from the backup), then `cd /root/app/services/goldfinch-backend && docker compose up -d`. Without the key everything works as before, sharing the public limit.
3. **Port binding:** restore `compose.yaml` from the backup, then `docker compose up -d`.
4. **Code:** `docker tag goldfinch-frontend:pre-seo-20261130 goldfinch-frontend:latest` (same for backend), then `docker compose up -d --no-build`. For a lasting rollback also `git reset --hard 1151714` (frontend) / `dfeda62` (backend) in the server checkouts.

## Known residual risk (accepted, documented)

- The internal allowance (6,000 calls/min) is one shared ceiling. A coordinated pool of roughly a dozen or more addresses, each held to 120 pages/min, could still empty it with made-up URLs (each costs ~3 uncached lookups). This is far harder than before, when one client could empty the shared 3,000 per 15 minutes. Follow-up: cache the redirect and page-SEO rule tables in the frontend and match paths locally, and add a per-visitor slice at the backend.
- `SSR_API_CACHE_TTL_MS` (5 s): a CMS save can take up to 5 s to show on a page.

## Follow-up deploy (2026-11-30, frontend `e9c6f47`)

Deployed after the owner said "deploy". Frontend container only; no server configuration changed.

- **Changes:** `/tours?page=N` names itself as canonical (filtered lists keep `/tours`). Experiences pages have their own title and description, so no Experiences / Safari Styles pair shares a search snippet (see `../DUPLICATE_CONTENT_REPORT.md`).
- **Verified live:**
  - `/tours?page=2` → canonical `/tours?page=2`; `?page=999` → `?page=6`; `?page=2&category=x` → `/tours`.
  - `/experiences/private-tanzania-safaris` → "Private Tanzania Safaris | Experiences | Goldfinch Adventures"; the Safari Styles page is unchanged; the German version reads "… | Erlebnisse | …".
  - One description per page.
  - Unknown tour: 404.
  - Both containers healthy on 127.0.0.1 only.
  - No errors in the frontend log.
  - Before the deploy, 10 pages were compared locally against live: identical visible text.
- **Rollback:** `docker tag goldfinch-frontend:pre-seo2-20261130 goldfinch-frontend:latest && cd /root/app/services/goldfinch-backend && docker compose up -d --no-build frontend`. For a lasting rollback, also `git reset --hard 32f389e` in `/root/app/services/goldfinch-frontend`.
