/** Shapes the SEO suite's endpoints return (backend/src/controllers/seo.controller.ts). */
import type { SeoType } from '$lib/seoContent';

export type FocusItem = { type: SeoType; id: string; label: string; path: string; live: boolean; keywords: string[]; is_pillar: boolean };
export type SeoInventory = { origin: string; ready: boolean; collections: Record<SeoType, Array<Record<string, unknown>>>; focus: Array<{ entity_type: SeoType; entity_id: string; keywords: string[]; is_pillar: boolean }> };
export type SeoContentChange = { type: SeoType; id: string; title?: string; description?: string; keywords?: string[]; is_pillar?: boolean };

export type RunProgress = { running: boolean; done: number; total: number; error: string | null; finishedAt: string | null };
export type LinkRow = {
  id: string | null; url: string; internal: boolean; pages: Array<{ type: SeoType; id: string; name: string; path: string }>;
  result: 'ok' | 'redirect' | 'broken' | 'unknown' | null; status_code: number | null; final_url: string | null; detail: string | null;
  is_ignored: boolean; first_broken_at: string | null; checked_at: string | null;
};
export type LinkReport = { ready: boolean; origin: string; links: LinkRow[]; run: RunProgress };

export type AuditTest = { id: string; group: 'basic' | 'advanced' | 'performance' | 'security'; status: 'pass' | 'warn' | 'fail' | 'skip'; label: string; detail: string; fix: string; weight: number };
export type AuditPage = { title: string; description: string; h1: string[]; h2: string[]; words: number; images: number; imagesWithoutAlt: number; internalLinks: number; externalLinks: number; schemaTypes: string[]; hreflang: string[] };
export type SitePageRow = { path: string; status: number | null; problem: string | null; title: string; description: string; h1: number; words: number; noindex: boolean; score: number | null; issues: string[] };
// `results` differs per kind of check, so each screen reads its own part of it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SeoAudit = { id: string | null; kind: 'site' | 'competitor' | 'speed' | 'index'; target: string; score: number | null; results: any; created_at?: string };

export type SearchConnection = { state: 'connected' | 'no_credentials' | 'api_off' | 'no_access' | 'error'; site: string | null; account: string | null; detail?: string };
export type SearchLine = { key: string; clicks: number; impressions: number; ctr: number; position: number; clicksBefore: number; impressionsBefore: number; positionBefore: number | null };
export type SearchTotals = { clicks: number; impressions: number; ctr: number; position: number | null };
export type PositionGroups = { top3: number; top10: number; top50: number; beyond: number };
export type SearchReport = {
  period: { start: string; end: string; previousStart: string; previousEnd: string };
  totals: SearchTotals; totalsBefore: SearchTotals;
  byDay: Array<{ date: string; clicks: number; impressions: number; position: number }>;
  keywords: SearchLine[]; pages: SearchLine[]; countries: Array<{ code: string; clicks: number; impressions: number }>; groups: PositionGroups; groupsBefore: PositionGroups;
};
export type SearchDetail = { period: { start: string; end: string }; history: Array<{ date: string; clicks: number; impressions: number; position: number }>; related: Array<{ key: string; clicks: number; impressions: number; ctr: number; position: number }> };
export type IndexRow = { path: string; verdict: string; coverage: string; indexing: string; robots: string; fetch: string; crawledAs: string; lastCrawl: string | null; googleCanonical: string | null; richResults: string[]; checkedAt: string };

export type SeoImage = { source: string; id: string; url: string; alt: string; caption: string; owner: string };
export type SeoOverview = {
  errors: { available: boolean; total: number; hidden: number; rows: Array<{ id: string; url: string; error_type: string; count: number; referrer: string | null; last_seen_at: string }> };
  assistants: { available: boolean; total: number; assistants: Array<{ label: string; value: number }>; pages: Array<{ label: string; value: number }>; byDay: Array<{ date: string; value: number }> };
  redirects: number | null;
};

export type LinkRule = { id: string; phrase: string; href: string; max_per_page: number; enabled: boolean };
export type SchemaTemplate = { id: string; name: string; data: Record<string, unknown>; types: string[]; paths: string[]; exclude: string[]; enabled: boolean };
export type BusinessLocation = { id: string; name: string; street: string; city: string; country: string; phone: string; email: string; hours: string; latitude: number | null; longitude: number | null };
export type SeoModules = { auto_links: boolean; schema_templates: boolean; local_seo: boolean; video_sitemap: boolean; news_sitemap: boolean; instant_indexing: boolean; weekly_link_check: boolean; email_reports: boolean };
export type SeoSettings = {
  modules: SeoModules; link_rules: LinkRule[]; schema_templates: SchemaTemplate[]; locations: BusinessLocation[]; tracked_keywords: string[];
  report: { recipients: string[]; every_days: 7 | 15 | 30 }; news_name: string;
};
export type PublicSeo = {
  link_rules: Array<Pick<LinkRule, 'phrase' | 'href' | 'max_per_page'>>;
  schema_templates: Array<Pick<SchemaTemplate, 'data' | 'types' | 'paths' | 'exclude'>>;
  locations: BusinessLocation[]; video_sitemap: boolean; news_sitemap: boolean; news_name: string; indexnow_file: string | null;
};
