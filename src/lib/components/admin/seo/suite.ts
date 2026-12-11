/**
 * Every page of the site with its score, loaded once and shared by the SEO
 * screens. Scores come from the same engine the editors use and are worked
 * out here in the browser, so they are never out of date with the content.
 */
import { get, writable } from 'svelte/store';
import { api, ApiRequestError } from '$lib/api/client';
import { SEO_TYPES, keywordConflicts, scoreSeoPage, seoPageOf, type SeoPage, type SeoType } from '$lib/seoContent';
import type { ScoreResult } from '$lib/seoScore';
import type { SeoContentChange } from '$lib/seoTypes';
import { titleWidth } from './portal';

export type SeoEntry = { key: string; page: SeoPage; keywords: string[]; isPillar: boolean; result: ScoreResult };
export type SuiteState = { status: 'idle' | 'loading' | 'ready' | 'error'; error: string; origin: string; ready: boolean; entries: SeoEntry[] };

export const suite = writable<SuiteState>({ status: 'idle', error: '', origin: '', ready: true, entries: [] });
export const keyOf = (type: string, id: string) => `${type}:${id}`;

const message = (cause: unknown) =>
  cause instanceof ApiRequestError && cause.status === 404 ? 'The server does not have the SEO suite yet.' : cause instanceof Error ? cause.message : 'The pages could not be loaded.';

let running: Promise<void> | null = null;
export const loadSuite = (fresh = false): Promise<void> => {
  if (running) return running;
  if (!fresh && get(suite).status === 'ready') return Promise.resolve();
  suite.update((state) => ({ ...state, status: state.entries.length ? state.status : 'loading', error: '' }));
  running = (async () => {
    try {
      const { data } = await api.seo.inventory(fresh);
      const focus = new Map(data.focus.map((row) => [keyOf(row.entity_type, row.entity_id), row]));
      const draft = SEO_TYPES.flatMap((type) => (data.collections[type] ?? []).map((row) => {
        const page = seoPageOf(type, row);
        const own = focus.get(keyOf(type, page.id));
        return { key: keyOf(type, page.id), page, keywords: own?.keywords ?? [], isPillar: own?.is_pillar ?? false };
      }));
      const labels = draft.map((item) => ({ type: item.page.type, id: item.page.id, label: item.page.name, keywords: item.keywords }));
      const siteHost = new URL(data.origin).hostname;
      const currentYear = new Date().getFullYear();
      const entries = draft.map((item) => ({
        ...item,
        result: scoreSeoPage(item.page, item.keywords, {
          siteHost, currentYear, titlePx: titleWidth(item.page.title),
          keywordAlsoOn: item.keywords.length ? keywordConflicts({ type: item.page.type, id: item.page.id, keyword: item.keywords[0] }, labels) : []
        })
      }));
      suite.set({ status: 'ready', error: '', origin: data.origin, ready: data.ready, entries });
    } catch (cause) {
      suite.update((state) => ({ ...state, status: 'error', error: message(cause) }));
    } finally {
      running = null;
    }
  })();
  return running;
};

/** Saves changes in portions the server accepts, then reloads the scores. */
export const saveContent = async (items: SeoContentChange[]): Promise<{ saved: number; failed: Array<{ type: string; id: string; message: string }> }> => {
  const total = { saved: 0, failed: [] as Array<{ type: string; id: string; message: string }> };
  for (let start = 0; start < items.length; start += 200) {
    const { data } = await api.seo.saveContent(items.slice(start, start + 200));
    total.saved += data.saved;
    total.failed.push(...data.failed);
  }
  await loadSuite(true);
  return total;
};

export const numbers = (value: number | null | undefined, digits = 0) =>
  value === null || value === undefined ? '–' : value.toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const dayMonth = (value: string | null | undefined) =>
  value ? new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)) : '–';
export const errorText = (cause: unknown, fallback: string) => (cause instanceof Error && cause.message ? cause.message : fallback);
export const typeLabel = (type: SeoType, specs: Record<SeoType, { label: string }>) => specs[type].label;
