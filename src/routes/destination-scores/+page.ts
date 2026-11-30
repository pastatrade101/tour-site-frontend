import type { PageLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { cachedJson } from '$lib/cache';
import { DESTINATION_SCORES, getDestinationScores, type DestinationScores } from '$lib/data/destination-scores';
import { localeFromPath, withLocale } from '$lib/i18n';
import { dictionarySeo } from '$lib/seo';
import type { Destination } from '$lib/types';

type Row = { slug: string; name: string; image: string; scores: DestinationScores; record?: Record<string, unknown> };

// Build scores from the destination's own fields; fall back to static config.
const scoresFor = (d: Destination): DestinationScores | undefined => {
  const has =
    d.score_wildlife != null || d.score_luxury != null || d.score_family != null ||
    d.score_photography != null || d.score_adventure != null;
  if (has) {
    return {
      wildlife: Number(d.score_wildlife ?? 0),
      luxury: Number(d.score_luxury ?? 0),
      family: Number(d.score_family ?? 0),
      photography: Number(d.score_photography ?? 0),
      adventure: Number(d.score_adventure ?? 0),
      budgetFromUsd: d.score_budget_from != null ? Number(d.score_budget_from) : undefined
    };
  }
  return getDestinationScores(d.slug);
};

// The card's picture reads only these fields; the rest of each destination
// record stays out of the page so the HTML does not carry it.
const IMAGE_FIELDS = ['main_image_url', 'image_url', 'banner_image_url'];
const imageRecord = (d: Destination): Record<string, unknown> => {
  const source = d as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const field of IMAGE_FIELDS) {
    if (source[field] != null) out[field] = source[field];
    if (source[`${field}_variants`] != null) out[`${field}_variants`] = source[`${field}_variants`];
  }
  return out;
};

/**
 * The scores are worked out here rather than after the page mounted, so the
 * ratings are in the server-rendered HTML and the browser does not repeat the
 * request. Same rules as before: a destination's own scores, else the built-in
 * ones; with nothing scored, the built-in table.
 */
export const load: PageLoad = async ({ fetch, url }) => {
  const locale = localeFromPath(url.pathname);
  let rows: Row[] = [];
  try {
    const body = await cachedJson<{ data?: { items?: Destination[] } }>(withLocale(`${API_URL}/destinations?status=published&limit=100`, locale), fetch);
    rows = (body.data?.items ?? [])
      .map((d) => ({ d, scores: scoresFor(d) }))
      .filter((x): x is { d: Destination; scores: DestinationScores } => Boolean(x.d.slug && x.scores))
      .map(({ d, scores }) => ({ slug: d.slug, name: d.name, image: d.main_image_url || d.image_url || d.banner_image_url || '', scores, record: imageRecord(d) }));
  } catch {
    rows = [];
  }
  if (!rows.length) {
    rows = Object.entries(DESTINATION_SCORES).map(([slug, scores]) => ({
      slug,
      name: slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      image: '',
      scores
    }));
  }
  // "Destination Scores | Goldfinch Adventures" and the sentence under the heading.
  return { rows, seo: dictionarySeo(locale, 'ui.destination_scores', 'ui.our_honest_110_ratings_across') };
};
