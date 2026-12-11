import { browser } from '$app/environment';
import { API_URL } from '$lib/config/env';
import { DEFAULT_LOCALE, localeFromPath } from '$lib/i18n';
import type { SessionUser } from '$lib/admin-session';
import type { TeamMember } from '$lib/assignees';
import type { PermissionModule } from '$lib/permission-levels';
import type { EntityTranslations, Language, TranslationRecord } from '$lib/types';
import type { LegalDefaults } from '$lib/legal';
import type { LodgeRateSummary, LodgeRatesBody, LodgeRatesDetail } from '$lib/lodge-rates';
import type { FocusItem, LinkReport, PublicSeo, RunProgress, SearchConnection, SearchDetail, SearchLine, SearchReport, SeoAudit, SeoContentChange, SeoImage, SeoInventory, SeoOverview, SeoSettings } from '$lib/seoTypes';
import type { Activity, AdvisorDonePayload, AdvisorMeta, AdvisorPageContext, AdvisorRecommendation, AiChatResponse, ApiResponse, BlogPost, BlogTopicGroup, Comparison, CurrencyApiState, Destination, FAQ, Lodge, MigrationEntry, PageSeo, Paginated, Review, ReviewSummary, SafariPackage, SafetyTopic, Specialist, Testimonial, Tour, TourCategory, TravelStyle, TripPoint } from '$lib/types';

type QueryValue = string | number | boolean | undefined | null;
type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: BodyInit | Record<string, unknown>;
};

export type ApiFieldError = { path?: Array<string | number>; message?: string; code?: string };
export class ApiRequestError extends Error {
  status: number;
  errors: ApiFieldError[];
  constructor(message: string, status: number, errors: unknown[] = []) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.errors = errors.filter((item): item is ApiFieldError => Boolean(item && typeof item === 'object'));
  }
}

/**
 * The dictionary key a form shows when a submit fails. Server and browser
 * messages are English (and sometimes technical), so a visitor on /de would
 * read "Too many submissions…" in a German form: forms show the translated
 * text for the kind of failure instead, and keep error.message for logs.
 */
export const submitErrorKey = (error: unknown, fallback = 'form.err_generic'): string => {
  if (error instanceof ApiRequestError) {
    // 429: rate limited. 428: the repeat-submission check wants a captcha.
    return error.status === 429 || error.status === 428 ? 'form.err_too_many' : fallback;
  }
  // fetch() rejects with a TypeError when the connection drops.
  return error instanceof TypeError ? 'form.err_network' : fallback;
};

const authToken = () => {
  if (!browser) return null;
  return localStorage.getItem('admin_token');
};

const queryString = (params: Record<string, QueryValue> = {}) => {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }

  const value = search.toString();
  return value ? `?${value}` : '';
};

// Client-only, short-lived cache for ANONYMOUS GETs so repeat / back-forward
// navigation renders instantly from memory instead of re-fetching the DB. It
// never caches authenticated (admin) requests, and any write clears it, so a
// visitor never sees stale content beyond the TTL and admin stays always-fresh.
type CacheEntry = { at: number; result: unknown };
const getCache = new Map<string, CacheEntry>();
const GET_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * The language of the page making the request, for content reads.
 *
 * Server loads pass ?locale= themselves; calls made in the browser did not, so
 * anything a page fetched after load — the homepage's tour cards, related
 * tours, lists below the fold — came back in English on /fr/ and /de/ pages.
 * Every GET from a language-prefixed page now carries it. Admin pages have no
 * prefix, so the CMS keeps reading and editing the source language.
 */
const withPageLocale = (path: string): string => {
  if (!browser || /[?&]locale=/.test(path)) return path;
  const pageLocale = localeFromPath(window.location.pathname);
  return pageLocale === DEFAULT_LOCALE ? path : `${path}${path.includes('?') ? '&' : '?'}locale=${pageLocale}`;
};

// ── CMS sign-in ─────────────────────────────────────────────────────────────
export type AdminSession = { token: string; user: { name: string; email: string; role: string }; expiresIn: string };
/** A CMS role and what it can do. `key` is what accounts store; `name` is what people see. */
export type AdminRole = {
  key: string;
  name: string;
  description: string | null;
  is_system: boolean;
  sort_order: number;
  permissions: string[];
  user_count: number;
};
/** An invitation to the CMS. Its link is never in here: it is shown once, when the invitation is made or renewed. */
export type AdminInvite = {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  role_name: string;
  note: string | null;
  state: 'pending' | 'accepted' | 'revoked' | 'expired';
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
  invited_by_name: string | null;
};
export type InviteLink = { invite: AdminInvite; link: string; emailed: boolean };
export type InviteView = { email: string; full_name: string | null; role_name: string; expires_at: string };
/** The password was right and one more step is due: a code from the app, or setting the app up first. */
export type TwoFactorChallenge = { two_factor: 'code' | 'setup'; challenge: string; expires_in: number };
export type TwoFactorStatus = {
  enabled: boolean;
  enabled_at: string | null;
  recovery_codes_left: number;
  recovery_codes_total: number;
  /** Every account must use it. */
  required: boolean;
  /** False on a development server, where a setup would not work on the live CMS. */
  can_enrol: boolean;
};
/** What the setup screen shows: the QR code as a picture, and the same key for typing in by hand. */
export type TwoFactorSetup = { secret: string; otpauth_url: string; qr_data_url: string };

export const apiRequest = async <T>(requestPath: string, options: RequestOptions = {}) => {
  const token = authToken();
  const method = (options.method ?? 'GET').toUpperCase();
  const path = method === 'GET' ? withPageLocale(requestPath) : requestPath;
  // A saved plan is personal and opened once by its link: never kept in memory.
  const cacheable = browser && !token && method === 'GET' && path !== '/currencies' && !path.startsWith('/plan-drafts/');

  if (cacheable) {
    const hit = getCache.get(path);
    if (hit && Date.now() - hit.at < GET_TTL) return hit.result as ApiResponse<T>;
  }

  const headers = new Headers(options.headers);
  const isFormData = options.body instanceof FormData;

  if (!isFormData) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const requestBody: BodyInit | undefined = isFormData
    ? (options.body as BodyInit)
    : options.body
      ? JSON.stringify(options.body)
      : undefined;

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    body: requestBody,
    credentials: 'include' // carry the AI advisor session cookie (§6)
  });

  const result = (await response.json().catch(() => ({
    success: false,
    message: 'Unexpected API response.',
    data: null
  }))) as ApiResponse<T>;

  if (!response.ok || !result.success) {
    throw new ApiRequestError(result.message || 'API request failed.', response.status, result.errors ?? []);
  }

  if (cacheable) getCache.set(path, { at: Date.now(), result });
  // A write may have changed listings — drop the anonymous cache so the next read is fresh.
  if (browser && method !== 'GET') getCache.clear();

  return result;
};

// ── Plan My Trip: "Email me this plan to finish later" ──────────────────────
// A saved plan is not an enquiry: no booking row, no lead, no conversion. The
// link token only ever travels in the email, never in a response.
export type PlanDraftRow = { label: string; value: string };
export type PlanDraftData = { v: 1; trip: Record<string, unknown>; contact?: Record<string, unknown> };
export type PlanDraftSaveBody = {
  email: string;
  full_name?: string | null;
  locale: string;
  follow_up_consent: boolean;
  draft: PlanDraftData;
  /** The visitor's own answers, in their language, for their email. */
  traveller_recap?: PlanDraftRow[];
  /** The same answers in English, for the team (only alerted with consent). */
  staff_summary?: PlanDraftRow[];
  page_url?: string;
  hp_company?: string;
};
export type PlanDraftResumed = {
  draft: PlanDraftData;
  email: string;
  full_name: string | null;
  locale: string;
  expires_at: string;
};

// ── Goldfinch AI Travel Advisor — SSE streaming (§3.5) ───────────────────────
export type AdvisorStreamBody = {
  conversationId?: string;
  message: string;
  lead?: Record<string, unknown>;
  page_context?: AdvisorPageContext;
  shortlist?: string[];
  turnstile_token?: string;
  idempotency_key?: string;
};

export type AdvisorStreamHandlers = {
  onMeta?: (meta: AdvisorMeta) => void;
  onRecommendations?: (recs: AdvisorRecommendation[]) => void;
  onDelta?: (text: string) => void;
  onDone?: (payload: AdvisorDonePayload) => void;
  onError?: (message: string) => void;
};

/**
 * Stream a chat reply over SSE. Falls back to a friendly error via onError if
 * the endpoint is unavailable (budget/rate/AI failure) — never throws to the UI.
 */
export const streamAdvisorChat = async (body: AdvisorStreamBody, handlers: AdvisorStreamHandlers): Promise<void> => {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      credentials: 'include',
      body: JSON.stringify(body)
    });
  } catch {
    handlers.onError?.('I could not reach the planning engine. Please try again, or continue on WhatsApp.');
    return;
  }

  if (!response.ok || !response.body) {
    let message = 'The assistant is unavailable right now.';
    try {
      const data = (await response.json()) as { message?: string };
      if (data?.message) message = data.message;
    } catch {
      // keep default
    }
    handlers.onError?.(message);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const dispatch = (rawEvent: string) => {
    let event = 'message';
    const dataLines: string[] = [];
    for (const line of rawEvent.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return;
    let payload: unknown;
    try {
      payload = JSON.parse(dataLines.join('\n'));
    } catch {
      return;
    }
    if (event === 'meta') handlers.onMeta?.(payload as AdvisorMeta);
    else if (event === 'recommendations') handlers.onRecommendations?.(payload as AdvisorRecommendation[]);
    else if (event === 'delta') handlers.onDelta?.((payload as { text: string }).text ?? '');
    else if (event === 'done') handlers.onDone?.(payload as AdvisorDonePayload);
  };

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';
    for (const block of blocks) if (block.trim()) dispatch(block);
  }
  if (buffer.trim()) dispatch(buffer);
};

export const api = {
  health: () => apiRequest('/health'),
  currencies: {
    get: () => apiRequest<CurrencyApiState>('/currencies')
  },
  auth: {
    // A correct password answers with a session, or with the step that is due first.
    login: (body: { email: string; password: string }) =>
      apiRequest<AdminSession | TwoFactorChallenge>('/auth/login', {
        method: 'POST',
        body
      }),
    logout: () => apiRequest('/auth/logout', { method: 'POST' }),
    // Pages wait for this answer, so it gives up rather than leave someone on a loading screen.
    me: () => apiRequest<SessionUser>('/auth/me', { signal: AbortSignal.timeout?.(15_000) }),
    // Invitations, before there is a session. The token goes in the body, so it is in no access log.
    viewInvite: (token: string) => apiRequest<InviteView>('/auth/invites/view', { method: 'POST', body: { token } }),
    acceptInvite: (body: { token: string; full_name: string; password: string; phone: string | null }) =>
      apiRequest<AdminSession | TwoFactorChallenge | { sign_in: true }>('/auth/invites/accept', { method: 'POST', body }),
    // Two-step sign-in (a code from an authenticator app).
    verifyTwoFactor: (body: { challenge: string; code: string }) =>
      apiRequest<AdminSession & { recovery_codes_left?: number }>('/auth/2fa/verify', { method: 'POST', body }),
    twoFactor: () => apiRequest<TwoFactorStatus>('/auth/2fa'),
    twoFactorSetup: (body: { challenge?: string; password?: string }) =>
      apiRequest<TwoFactorSetup>('/auth/2fa/setup', { method: 'POST', body }),
    twoFactorEnable: (body: { challenge?: string; code: string }) =>
      apiRequest<{ recovery_codes: string[] } & Partial<AdminSession>>('/auth/2fa/enable', { method: 'POST', body }),
    twoFactorDisable: (body: { password: string; code: string }) =>
      apiRequest<{ required: boolean }>('/auth/2fa/disable', { method: 'POST', body }),
    twoFactorRecoveryCodes: (body: { code: string }) =>
      apiRequest<{ recovery_codes: string[] }>('/auth/2fa/recovery-codes', { method: 'POST', body }),
    twoFactorPolicy: (required: boolean) => apiRequest<{ required: boolean }>('/auth/2fa/policy', { method: 'PUT', body: { required } })
  },
  users: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Record<string, unknown>>>(`/users${queryString(params)}`),
    // Names only, for choosing who a booking or message is assigned to.
    names: () => apiRequest<TeamMember[]>('/users/names'),
    get: (id: string) => apiRequest<Record<string, unknown>>(`/users/${id}`),
    create: (body: Record<string, unknown>) => apiRequest('/users', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/users/${id}`, { method: 'PUT', body }),
    updateStatus: (id: string, body: Record<string, unknown>) => apiRequest(`/users/${id}/status`, { method: 'PUT', body }),
    updatePassword: (id: string, body: Record<string, unknown>) => apiRequest(`/users/${id}/password`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/users/${id}`, { method: 'DELETE' }),
    // Which accounts have two-step sign-in on: id → when it was turned on.
    twoFactor: () => apiRequest<Record<string, string>>('/users/two-factor'),
    resetTwoFactor: (id: string) => apiRequest(`/users/${id}/two-factor`, { method: 'DELETE' }),
    invites: () => apiRequest<AdminInvite[]>('/users/invites'),
    invite: (body: { email: string; full_name: string | null; role: string; note: string | null; send_email: boolean; origin: string }) =>
      apiRequest<InviteLink>('/users/invites', { method: 'POST', body }),
    renewInvite: (id: string, body: { send_email: boolean; origin: string }) =>
      apiRequest<InviteLink>(`/users/invites/${id}/renew`, { method: 'POST', body }),
    revokeInvite: (id: string) => apiRequest(`/users/invites/${id}`, { method: 'DELETE' })
  },
  roles: {
    list: () => apiRequest<AdminRole[]>('/roles'),
    // custom_roles is false until the roles and invitations migration has been run.
    modules: () => apiRequest<{ modules: PermissionModule[]; custom_roles: boolean }>('/roles/modules'),
    create: (body: { name: string; description: string | null; permissions: string[] }) => apiRequest<AdminRole>('/roles', { method: 'POST', body }),
    update: (key: string, body: { name?: string; description?: string | null; permissions?: string[]; permissions_before?: string[] }) =>
      apiRequest<AdminRole>(`/roles/${key}`, { method: 'PUT', body }),
    remove: (key: string) => apiRequest(`/roles/${key}`, { method: 'DELETE' })
  },
  tours: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Tour>>(`/tours${queryString(params)}`),
    get: (slug: string, params?: Record<string, QueryValue>) => apiRequest<Tour>(`/tours/${slug}${queryString(params)}`),
    create: (body: Record<string, unknown>) => apiRequest<Tour>('/tours', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest<Tour>(`/tours/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/tours/${id}`, { method: 'DELETE' }),
    bulkRemove: (ids: string[]) =>
      apiRequest<{ deleted: number; ids: string[] }>('/tours/bulk-delete', { method: 'POST', body: { ids } }),
    importCsv: (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      return apiRequest<{
        summary: { total: number; created: number; updated: number; failed: number };
        results: Array<{
          line: number;
          status: 'ok' | 'error';
          action?: 'created' | 'updated';
          title?: string;
          slug?: string;
          days?: number;
          inclusions?: number;
          exclusions?: number;
          price_options?: number;
          warnings?: string[];
          error?: string;
        }>;
      }>('/itinerary-import', { method: 'POST', body: formData });
    }
  },
  departures: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>[]>(`/departures${queryString(params)}`)
  },
  itineraries: {
    list: (params?: Record<string, QueryValue>) =>
      apiRequest<Paginated<Record<string, unknown>>>(`/itineraries${queryString(params)}`),
    byTour: (tourId: string) => apiRequest<Record<string, unknown>[]>(`/tours/${tourId}/itineraries`),
    get: (id: string) => apiRequest<Record<string, unknown>>(`/itineraries/${id}`),
    create: (body: Record<string, unknown>) => apiRequest<Record<string, unknown>>('/itineraries', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>(`/itineraries/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/itineraries/${id}`, { method: 'DELETE' })
  },
  availableDates: {
    list: (params?: Record<string, QueryValue>) =>
      apiRequest<Paginated<Record<string, unknown>>>(`/available-dates${queryString(params)}`),
    byTour: (tourId: string) => apiRequest<Record<string, unknown>[]>(`/tours/${tourId}/available-dates`),
    get: (id: string) => apiRequest<Record<string, unknown>>(`/available-dates/${id}`),
    create: (body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>('/available-dates', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>(`/available-dates/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/available-dates/${id}`, { method: 'DELETE' })
  },
  pricingOptions: {
    list: (params?: Record<string, QueryValue>) =>
      apiRequest<Paginated<Record<string, unknown>>>(`/pricing-options${queryString(params)}`),
    byTour: (tourId: string) => apiRequest<Record<string, unknown>[]>(`/tours/${tourId}/pricing-options`),
    seasons: (tourId: string) => apiRequest<Record<string, unknown>[]>(`/pricing-options/seasons/${tourId}`),
    saveSeasons: (tourId: string, body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>[]>(`/pricing-options/seasons/${tourId}`, { method: 'PUT', body }),
    get: (id: string) => apiRequest<Record<string, unknown>>(`/pricing-options/${id}`),
    create: (body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>('/pricing-options', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>(`/pricing-options/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/pricing-options/${id}`, { method: 'DELETE' })
  },
  tourInclusions: {
    list: (params?: Record<string, QueryValue>) =>
      apiRequest<Paginated<Record<string, unknown>>>(`/tour-inclusions${queryString(params)}`),
    byTour: (tourId: string) => apiRequest<Record<string, unknown>[]>(`/tours/${tourId}/inclusions`),
    create: (body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>('/tour-inclusions', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>(`/tour-inclusions/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/tour-inclusions/${id}`, { method: 'DELETE' })
  },
  tourExclusions: {
    list: (params?: Record<string, QueryValue>) =>
      apiRequest<Paginated<Record<string, unknown>>>(`/tour-exclusions${queryString(params)}`),
    byTour: (tourId: string) => apiRequest<Record<string, unknown>[]>(`/tours/${tourId}/exclusions`),
    create: (body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>('/tour-exclusions', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>(`/tour-exclusions/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/tour-exclusions/${id}`, { method: 'DELETE' })
  },
  tourImages: {
    list: (params?: Record<string, QueryValue>) =>
      apiRequest<Paginated<Record<string, unknown>>>(`/tour-images${queryString(params)}`),
    byTour: (tourId: string) => apiRequest<Record<string, unknown>[]>(`/tours/${tourId}/images`),
    create: (body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>('/tour-images', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>(`/tour-images/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/tour-images/${id}`, { method: 'DELETE' })
  },
  destinations: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Destination>>(`/destinations${queryString(params)}`),
    get: (slug: string, params?: Record<string, QueryValue>) => apiRequest<Destination>(`/destinations/${slug}${queryString(params)}`),
    create: (body: Record<string, unknown>) => apiRequest<Destination>('/destinations', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest<Destination>(`/destinations/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/destinations/${id}`, { method: 'DELETE' })
  },
  lodges: {
    accommodationMeta: () => apiRequest<{ experiences: Record<string, unknown>[]; suppliers: Record<string, unknown>[] }>('/lodges/meta/accommodation'),
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Lodge>>(`/lodges${queryString(params)}`),
    get: (slug: string) => apiRequest<Lodge>(`/lodges/${slug}`),
    gallery: (id: string) => apiRequest<{ images: Record<string, unknown>[] }>(`/lodges/${id}/gallery`),
    bulkRemove: (ids: string[]) =>
      apiRequest<{ deleted: number; ids: string[] }>('/lodges/bulk-delete', { method: 'POST', body: { ids } }),
    bulkStatus: (ids: string[], status: string) =>
      apiRequest<{ updated: number; ids: string[] }>('/lodges/bulk-status', { method: 'POST', body: { ids, status } }),
    create: (body: Record<string, unknown>) => apiRequest<Lodge>('/lodges', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest<Lodge>(`/lodges/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/lodges/${id}`, { method: 'DELETE' }),
    // Gallery and amenities are saved as whole sets, so one call each covers
    // upload, reorder, cover, edit and delete without a half-saved state.
    media: (id: string) =>
      apiRequest<{ images: Record<string, unknown>[]; amenity_ids: string[]; amenities: Record<string, unknown>[] }>(
        `/lodges/${id}/media`
      ),
    details: (id: string) => apiRequest<Record<string, unknown>>(`/lodges/${id}/details`),
    saveDetails: (id: string, details: Record<string, unknown>) =>
      apiRequest<{ id: string }>(`/lodges/${id}/details`, { method: 'PUT', body: details }),
    saveImages: (id: string, images: Record<string, unknown>[]) =>
      apiRequest<{ count: number }>(`/lodges/${id}/images`, { method: 'PUT', body: { images } }),
    saveAmenities: (id: string, amenityIds: string[]) =>
      apiRequest<{ count: number }>(`/lodges/${id}/amenities`, { method: 'PUT', body: { amenity_ids: amenityIds } })
  },
  activities: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Activity>>(`/activities${queryString(params)}`),
    get: (slug: string) => apiRequest<Activity>(`/activities/${slug}`),
    create: (body: Record<string, unknown>) => apiRequest<Activity>('/activities', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest<Activity>(`/activities/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/activities/${id}`, { method: 'DELETE' })
  },
  tripPoints: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<TripPoint>>(`/trip-points${queryString(params)}`),
    get: (slug: string) => apiRequest<TripPoint>(`/trip-points/${slug}`),
    create: (body: Record<string, unknown>) => apiRequest<TripPoint>('/trip-points', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest<TripPoint>(`/trip-points/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/trip-points/${id}`, { method: 'DELETE' })
  },
  safetyTopics: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<SafetyTopic>>(`/safety-topics${queryString(params)}`),
    get: (slug: string) => apiRequest<SafetyTopic>(`/safety-topics/${slug}`),
    create: (body: Record<string, unknown>) => apiRequest<SafetyTopic>('/safety-topics', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest<SafetyTopic>(`/safety-topics/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/safety-topics/${id}`, { method: 'DELETE' })
  },
  travelStyles: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<TravelStyle>>(`/travel-styles${queryString(params)}`),
    get: (slug: string) => apiRequest<TravelStyle>(`/travel-styles/${slug}`),
    create: (body: Record<string, unknown>) => apiRequest<TravelStyle>('/travel-styles', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest<TravelStyle>(`/travel-styles/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/travel-styles/${id}`, { method: 'DELETE' })
  },
  safariPackages: {
    list: (params?: Record<string, QueryValue>) =>
      apiRequest<Paginated<SafariPackage>>(`/safari-packages${queryString(params)}`),
    /**
     * The FULL record, with the linked tour and its days. The edit form must
     * load through this and never from `list` — the list projection omits
     * `sections`, and a form seeded from it would save the page back empty.
     */
    get: (slug: string) => apiRequest<SafariPackage>(`/safari-packages/${slug}`),
    create: (body: Record<string, unknown>) => apiRequest<SafariPackage>('/safari-packages', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiRequest<SafariPackage>(`/safari-packages/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/safari-packages/${id}`, { method: 'DELETE' })
  },
  comparisons: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Comparison>>(`/comparisons${queryString(params)}`),
    get: (slug: string) => apiRequest<Comparison>(`/comparisons/${slug}`),
    create: (body: Record<string, unknown>) => apiRequest<Comparison>('/comparisons', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest<Comparison>(`/comparisons/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/comparisons/${id}`, { method: 'DELETE' })
  },
  quotations: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>[]>(`/quotations${queryString(params)}`),
    get: (id: string) => apiRequest<Record<string, unknown>>(`/quotations/${id}`),
    create: (body: Record<string, unknown>) => apiRequest<Record<string, unknown>>('/quotations', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest<Record<string, unknown>>(`/quotations/${id}`, { method: 'PUT', body }),
    send: (id: string, body: Record<string, unknown> = {}) => apiRequest<Record<string, unknown>>(`/quotations/${id}/send`, { method: 'POST', body }),
    /** Produce the next version. Archives the current one first. */
    revise: (id: string, body: Record<string, unknown> = {}) =>
      apiRequest<Record<string, unknown>>(`/quotations/${id}/revise`, { method: 'POST', body }),
    // A reason is required by the API, not optional here: forcing a status puts
    // words in the traveller's mouth, and the record has to say who did it.
    setStatus: (id: string, status: string, reason: string) =>
      apiRequest<Record<string, unknown>>(`/quotations/${id}/status`, { method: 'PATCH', body: { status, reason } }),
    thread: (id: string) =>
      apiRequest<{ revision: number; comments: Record<string, unknown>[]; revisions: Record<string, unknown>[] }>(
        `/quotations/${id}/thread`
      ),
    comment: (id: string, body: string) =>
      apiRequest<Record<string, unknown>>(`/quotations/${id}/comments`, { method: 'POST', body: { body } }),
    resolveComment: (id: string, commentId: string) =>
      apiRequest<Record<string, unknown>>(`/quotations/${id}/comments/${commentId}/resolve`, { method: 'PATCH' }),
    remove: (id: string) => apiRequest(`/quotations/${id}`, { method: 'DELETE' })
  },
  whatsapp: {
    status: () => apiRequest<Record<string, unknown>>('/whatsapp/status'),
    /** Approved templates only — the registry decides, so a new one needs no deploy. */
    templates: () => apiRequest<Record<string, unknown>[]>('/whatsapp/templates'),
    conversations: (params?: Record<string, QueryValue>) =>
      apiRequest<Record<string, unknown>[]>(`/whatsapp/conversations${queryString(params)}`),
    conversation: (id: string) => apiRequest<Record<string, unknown>>(`/whatsapp/conversations/${id}`),
    send: (body: Record<string, unknown>) => apiRequest<Record<string, unknown>>('/whatsapp/send', { method: 'POST', body }),
    markRead: (id: string) => apiRequest(`/whatsapp/conversations/${id}/read`, { method: 'POST', body: {} }),
    updateState: (id: string, body: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>(`/whatsapp/conversations/${id}`, { method: 'PATCH', body }),
    addNote: (id: string, body: string) =>
      apiRequest<Record<string, unknown>>(`/whatsapp/conversations/${id}/notes`, { method: 'POST', body: { body } }),
    agents: () => apiRequest<Array<{ id: string; full_name: string; email: string }>>('/whatsapp/agents'),

    /**
     * Which WhatsApp account this site sends from. The access token is never in
     * any of these responses — the server holds it sealed and only ever sends
     * back what a human needs to recognise the connection.
     */
    connection: () => apiRequest<Record<string, any>>('/whatsapp/connection'),
    connect: (body: { code: string; waba_id: string; phone_number_id: string }) =>
      apiRequest<Record<string, any>>('/whatsapp/connect', { method: 'POST', body }),
    connectManual: (body: { waba_id: string; phone_number_id: string; access_token: string }) =>
      apiRequest<Record<string, any>>('/whatsapp/connect/manual', { method: 'POST', body }),
    disconnect: () => apiRequest<Record<string, any>>('/whatsapp/disconnect', { method: 'POST', body: {} }),
    testConnection: () => apiRequest<Record<string, any>>('/whatsapp/connection/test', { method: 'POST', body: {} })
  },
  translations: {
    languages: (params?: Record<string, QueryValue>) => apiRequest<Language[]>(`/translations/languages${queryString(params)}`),
    updateLanguage: (code: string, body: Record<string, unknown>) =>
      apiRequest<Language>(`/translations/languages/${code}`, { method: 'PATCH', body }),
    forEntity: (entityType: string, entityId: string) =>
      apiRequest<EntityTranslations>(`/translations/${entityType}/${entityId}`),
    save: (entityType: string, entityId: string, code: string, body: Record<string, unknown>) =>
      apiRequest<TranslationRecord>(`/translations/${entityType}/${entityId}/${code}`, { method: 'PUT', body }),
    copyFromDefault: (entityType: string, entityId: string, code: string) =>
      apiRequest<TranslationRecord>(`/translations/${entityType}/${entityId}/${code}/copy-from-default`, { method: 'POST', body: {} }),
    aiTranslate: (entityType: string, entityId: string, code: string, body: Record<string, unknown> = {}) =>
      apiRequest<TranslationRecord | null>(`/translations/${entityType}/${entityId}/${code}/ai`, { method: 'POST', body })
  },
  categories: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<TourCategory>>(`/categories${queryString(params)}`),
    get: (slug: string) => apiRequest<TourCategory>(`/categories/${slug}`),
    create: (body: Record<string, unknown>) => apiRequest('/categories', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/categories/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/categories/${id}`, { method: 'DELETE' })
  },
  bookings: {
    create: (body: Record<string, unknown>) => apiRequest<Record<string, unknown>>('/bookings', { method: 'POST', body }),
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Record<string, unknown>>>(`/bookings${queryString(params)}`),
    get: (id: string) => apiRequest<Record<string, unknown>>(`/bookings/${id}`),
    getByCode: (code: string) => apiRequest<Record<string, unknown>>(`/bookings/code/${code}`),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/bookings/${id}`, { method: 'PUT', body }),
    updateStatus: (id: string, body: Record<string, unknown>) =>
      apiRequest(`/bookings/${id}/status`, { method: 'PUT', body }),
    assign: (id: string, body: Record<string, unknown>) => apiRequest(`/bookings/${id}/assign`, { method: 'PUT', body }),
    updateNotes: (id: string, body: Record<string, unknown>) => apiRequest(`/bookings/${id}/notes`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/bookings/${id}`, { method: 'DELETE' }),

    /** What is owed, what has been asked for, and asking for more. */
    payment: {
      position: (bookingId: string) =>
        apiRequest<{
          currency: string;
          total: number | null;
          paid: number;
          outstanding: number | null;
          suggested_deposit: number | null;
          terms: string | null;
          requests: Record<string, unknown>[];
        }>(`/bookings/${bookingId}/payment-position`),
      request: (bookingId: string, body: Record<string, unknown>) =>
        apiRequest<Record<string, unknown>>(`/bookings/${bookingId}/payment-requests`, { method: 'POST', body }),
      cancelRequest: (bookingId: string, requestId: string) =>
        apiRequest<Record<string, unknown>>(`/bookings/${bookingId}/payment-requests/${requestId}/cancel`, {
          method: 'PATCH'
        })
    },

    /** Changes agreed after the quotation was accepted and frozen. */
    amendments: {
      list: (bookingId: string) =>
        apiRequest<{
          amendments: Record<string, unknown>[];
          currency: string;
          original_amount: number | null;
          applied_delta: number;
          revised_amount: number | null;
          open_count: number;
        }>(`/bookings/${bookingId}/amendments`),
      create: (bookingId: string, body: Record<string, unknown>) =>
        apiRequest<Record<string, unknown>>(`/bookings/${bookingId}/amendments`, { method: 'POST', body }),
      update: (bookingId: string, amendmentId: string, body: Record<string, unknown>) =>
        apiRequest<Record<string, unknown>>(`/bookings/${bookingId}/amendments/${amendmentId}`, { method: 'PATCH', body }),
      remove: (bookingId: string, amendmentId: string) =>
        apiRequest(`/bookings/${bookingId}/amendments/${amendmentId}`, { method: 'DELETE' })
    }
  },
  planDrafts: {
    // Public. Emails the visitor a link that reopens Plan My Trip with their answers.
    save: (body: PlanDraftSaveBody) => apiRequest<{ expires_at: string }>('/plan-drafts', { method: 'POST', body }),
    // Public. The token comes from that link; an unknown or expired one is a 404.
    get: (token: string) => apiRequest<PlanDraftResumed>(`/plan-drafts/${encodeURIComponent(token)}`)
  },
  trip: {
    // Public magic-link portal (cookie session; apiRequest already sends credentials).
    session: (token: string) => apiRequest<Record<string, unknown>>('/trip/session', { method: 'POST', body: { token } }),
    me: () => apiRequest<Record<string, unknown>>('/trip/me'),
    message: (message: string) => apiRequest('/trip/message', { method: 'POST', body: { message } }),
    logout: () => apiRequest('/trip/logout', { method: 'POST' }),
    requestAccess: (email: string) => apiRequest('/trip/request-access', { method: 'POST', body: { email } }),
    // Admin: generate a secure link to share. send_email=true also emails it to the traveller.
    adminCreateLink: (booking_id: string, send_email = false) =>
      apiRequest<{ url: string; expiresAt: string; emailed?: boolean }>('/trip/admin/links', { method: 'POST', body: { booking_id, send_email } })
  },
  analytics: {
    overview: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>>(`/analytics/overview${queryString(params)}`),
    leads: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>>(`/analytics/leads${queryString(params)}`),
    funnel: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>>(`/analytics/funnel${queryString(params)}`),
    // Plan My Trip, itinerary form and WhatsApp — counts, funnels, sources and tracking health.
    mainLeads: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>>(`/analytics/main-leads${queryString(params)}`),
    timeseries: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>>(`/analytics/timeseries${queryString(params)}`),
    traffic: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>>(`/analytics/traffic${queryString(params)}`),
    clarity: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>>(`/analytics/clarity${queryString(params)}`),
    intelligence: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>>(`/analytics/website-intelligence${queryString(params)}`),
    sessions: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>>(`/analytics/sessions${queryString(params)}`),
    integrations: () => apiRequest<Record<string, unknown>>('/analytics/integrations')
  },
  imports: {
    entities: () =>
      apiRequest<{
        entities: Array<{ key: string; label: string; description: string; keys: string[]; headers: string[]; example: string[] }>;
      }>('/import/entities'),
    run: (entity: string, file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      return apiRequest<{
        summary: { total: number; created: number; updated: number; failed: number };
        results: Array<{ line: number; status: 'ok' | 'error'; action?: 'created' | 'updated'; title?: string; slug?: string; warnings?: string[]; error?: string }>;
      }>(`/import/${entity}`, { method: 'POST', body: formData });
    },
    resetInfo: () => apiRequest<{ tables: string[] }>('/import/reset'),
    reset: (confirm: string) =>
      apiRequest<{ total: number; results: Array<{ table: string; deleted: number; error?: string }> }>('/import/reset', {
        method: 'POST',
        body: { confirm }
      })
  },
  payments: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Record<string, unknown>>>(`/payments${queryString(params)}`),
    create: (body: Record<string, unknown>) => apiRequest('/payments', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/payments/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/payments/${id}`, { method: 'DELETE' })
  },
  blog: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<BlogPost>>(`/blog${queryString(params)}`),
    get: (slug: string) => apiRequest<BlogPost>(`/blog/${slug}`),
    create: (body: Record<string, unknown>) => apiRequest<BlogPost>('/blog', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest<BlogPost>(`/blog/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/blog/${id}`, { method: 'DELETE' })
  },
  blogCategories: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Record<string, unknown>>>(`/blog-categories${queryString(params)}`),
    get: (slug: string) => apiRequest<Record<string, unknown>>(`/blog-categories/${slug}`),
    create: (body: Record<string, unknown>) => apiRequest('/blog-categories', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/blog-categories/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/blog-categories/${id}`, { method: 'DELETE' })
  },
  blogTopicGroups: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<BlogTopicGroup>>(`/blog-topic-groups${queryString(params)}`),
    create: (body: Record<string, unknown>) => apiRequest<BlogTopicGroup>('/blog-topic-groups', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest<BlogTopicGroup>(`/blog-topic-groups/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/blog-topic-groups/${id}`, { method: 'DELETE' })
  },
  gallery: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Record<string, unknown>>>(`/gallery${queryString(params)}`),
    get: (id: string) => apiRequest<Record<string, unknown>>(`/gallery/${id}`),
    create: (body: Record<string, unknown>) => apiRequest('/gallery', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/gallery/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/gallery/${id}`, { method: 'DELETE' })
  },
  media: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Record<string, unknown>>>(`/media${queryString(params)}`),
    create: (body: Record<string, unknown>) => apiRequest('/media', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/media/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/media/${id}`, { method: 'DELETE' })
  },
  testimonials: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Testimonial>>(`/testimonials${queryString(params)}`),
    get: (id: string) => apiRequest<Record<string, unknown>>(`/testimonials/${id}`),
    create: (body: Record<string, unknown>) => apiRequest('/testimonials', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/testimonials/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/testimonials/${id}`, { method: 'DELETE' })
  },
  specialists: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Specialist>>(`/specialists${queryString(params)}`),
    get: (id: string) => apiRequest<Specialist>(`/specialists/${id}`),
    create: (body: Record<string, unknown>) => apiRequest('/specialists', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/specialists/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/specialists/${id}`, { method: 'DELETE' })
  },
  faqs: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<FAQ>>(`/faqs${queryString(params)}`),
    get: (id: string) => apiRequest<Record<string, unknown>>(`/faqs/${id}`),
    create: (body: Record<string, unknown>) => apiRequest('/faqs', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/faqs/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/faqs/${id}`, { method: 'DELETE' })
  },
  reviews: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Review>>(`/reviews${queryString(params)}`),
    summary: (params?: Record<string, QueryValue>) => apiRequest<ReviewSummary>(`/reviews/summary${queryString(params)}`),
    get: (id: string) => apiRequest<Review>(`/reviews/${id}`),
    create: (body: Record<string, unknown>) => apiRequest('/reviews', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/reviews/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/reviews/${id}`, { method: 'DELETE' })
  },
  migrationCalendar: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<MigrationEntry>>(`/migration-calendar${queryString(params)}`),
    get: (id: string) => apiRequest<MigrationEntry>(`/migration-calendar/${id}`),
    create: (body: Record<string, unknown>) => apiRequest('/migration-calendar', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/migration-calendar/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/migration-calendar/${id}`, { method: 'DELETE' })
  },
  redirects: {
    // Public resolver used by hooks.server.ts to turn a 404 into a 301/302.
    resolve: (path: string) => apiRequest<{ match: boolean; to_path?: string; status_code?: number }>(`/redirects/resolve${queryString({ path })}`),
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Record<string, unknown>>>(`/redirects${queryString(params)}`),
    get: (id: string) => apiRequest<Record<string, unknown>>(`/redirects/${id}`),
    create: (body: Record<string, unknown>) => apiRequest('/redirects', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/redirects/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/redirects/${id}`, { method: 'DELETE' })
  },
  errors: {
    // Public ingest — a broken URL / 404 reported from the browser (aggregated server-side).
    report: (body: { url: string; error_type?: string; referrer?: string | null; error_message?: string | null }) =>
      apiRequest('/errors', { method: 'POST', body }),
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Record<string, unknown>>>(`/errors${queryString(params)}`),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/errors/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/errors/${id}`, { method: 'DELETE' })
  },
  pageSeo: {
    // Public resolver used by the site to fetch a path's SEO override (or match:false).
    resolve: (path: string) => apiRequest<{ match: boolean; seo?: Record<string, unknown> }>(`/page-seo/resolve${queryString({ path })}`),
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<PageSeo>>(`/page-seo${queryString(params)}`),
    get: (id: string) => apiRequest<PageSeo>(`/page-seo/${id}`),
    create: (body: Record<string, unknown>) => apiRequest('/page-seo', { method: 'POST', body }),
    update: (id: string, body: Record<string, unknown>) => apiRequest(`/page-seo/${id}`, { method: 'PUT', body }),
    remove: (id: string) => apiRequest(`/page-seo/${id}`, { method: 'DELETE' })
  },
  seo: {
    /** Public: link rules and extra structured data the website applies while drawing a page. */
    public: () => apiRequest<PublicSeo>('/public/seo'),
    overview: (days = 30) => apiRequest<SeoOverview>(`/seo/overview${queryString({ days })}`),
    inventory: (fresh = false) => apiRequest<SeoInventory>(`/seo/inventory${queryString({ fresh: fresh || undefined })}`),
    focus: () => apiRequest<{ ready: boolean; items: FocusItem[] }>('/seo/focus'),
    saveFocus: (type: string, id: string, body: { keywords: string[]; is_pillar: boolean }) => apiRequest(`/seo/focus/${type}/${id}`, { method: 'PUT', body }),
    saveContent: (items: SeoContentChange[]) => apiRequest<{ saved: number; failed: Array<{ type: string; id: string; message: string }> }>('/seo/content', { method: 'PUT', body: { items } }),
    links: () => apiRequest<LinkReport>('/seo/links'),
    linkProgress: () => apiRequest<RunProgress>('/seo/links/progress'),
    checkLinks: (urls?: string[]) => apiRequest<RunProgress>('/seo/links/check', { method: 'POST', body: urls ? { urls } : {} }),
    ignoreLink: (id: string, is_ignored: boolean) => apiRequest(`/seo/links/${id}`, { method: 'PUT', body: { is_ignored } }),
    audits: (kind: string) => apiRequest<{ items: SeoAudit[]; run: RunProgress }>(`/seo/audits${queryString({ kind })}`),
    auditProgress: () => apiRequest<RunProgress>('/seo/audits/progress'),
    runSiteAudit: () => apiRequest<RunProgress>('/seo/audits/site', { method: 'POST', body: {} }),
    runCompetitor: (url: string) => apiRequest<SeoAudit>('/seo/audits/competitor', { method: 'POST', body: { url } }),
    runSpeed: (path: string, device: 'mobile' | 'desktop') => apiRequest<SeoAudit>('/seo/audits/speed', { method: 'POST', body: { path, device } }),
    importSchema: (url: string) => apiRequest<{ url: string; reason: string | null; items: Array<Record<string, unknown>> }>('/seo/schema/import', { method: 'POST', body: { url } }),
    searchConnection: (fresh = false) => apiRequest<SearchConnection>(`/seo/search/connection${queryString({ fresh: fresh || undefined })}`),
    searchReport: (days: number, country?: string) => apiRequest<SearchReport>(`/seo/search/report${queryString({ days, country })}`),
    searchDetail: (params: { days: number; keyword?: string; path?: string }) => apiRequest<SearchDetail>(`/seo/search/detail${queryString(params)}`),
    tracked: (days: number) => apiRequest<Array<{ keyword: string; data: SearchLine | null }>>(`/seo/search/tracked${queryString({ days })}`),
    checkIndex: (paths: string[]) => apiRequest<SeoAudit>('/seo/search/index', { method: 'POST', body: { paths } }),
    images: () => apiRequest<SeoImage[]>('/seo/images'),
    saveImages: (items: Array<{ source: string; id: string; alt: string }>) => apiRequest<{ saved: number; failed: number }>('/seo/images', { method: 'PUT', body: { items } }),
    settings: () => apiRequest<{ settings: SeoSettings; indexnow_file: string | null }>('/seo/settings'),
    saveSettings: (settings: SeoSettings) => apiRequest<{ settings: SeoSettings; indexnow_file: string | null }>('/seo/settings', { method: 'PUT', body: settings as unknown as Record<string, unknown> }),
    sendReport: () => apiRequest<{ sent: number; total: number }>('/seo/report', { method: 'POST', body: {} }),
    indexNow: (paths: string[]) => apiRequest<{ submitted: number }>('/seo/indexnow', { method: 'POST', body: { paths } })
  },
  homepage: {
    get: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>[]>(`/homepage${queryString(params)}`),
    update: (sections: Record<string, unknown>[]) => apiRequest('/homepage', { method: 'PUT', body: { sections } }),
    createSection: (body: Record<string, unknown>) => apiRequest('/homepage/sections', { method: 'POST', body }),
    updateSection: (id: string, body: Record<string, unknown>) => apiRequest(`/homepage/sections/${id}`, { method: 'PUT', body }),
    removeSection: (id: string) => apiRequest(`/homepage/sections/${id}`, { method: 'DELETE' })
  },
  contact: {
    create: (body: Record<string, unknown>) => apiRequest('/contact', { method: 'POST', body }),
    messages: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Record<string, unknown>>>(`/contact/messages${queryString(params)}`),
    message: (id: string) => apiRequest<Record<string, unknown>>(`/contact/messages/${id}`),
    updateMessageStatus: (id: string, body: Record<string, unknown>) => apiRequest(`/contact/messages/${id}/status`, { method: 'PUT', body }),
    assignMessage: (id: string, body: Record<string, unknown>) => apiRequest(`/contact/messages/${id}/assign`, { method: 'PUT', body }),
    updateNotes: (id: string, body: Record<string, unknown>) => apiRequest(`/contact/messages/${id}/notes`, { method: 'PUT', body }),
    removeMessage: (id: string) => apiRequest(`/contact/messages/${id}`, { method: 'DELETE' })
  },
  upload: {
    image: (file: File, folder = 'uploads', metadata: { alt_text?: string; caption?: string } = {}) => {
      const formData = new FormData();
      formData.set('image', file);
      formData.set('folder', folder);
      if (metadata.alt_text !== undefined) formData.set('alt_text', metadata.alt_text);
      if (metadata.caption !== undefined) formData.set('caption', metadata.caption);
      return apiRequest<{ url: string; path: string }>('/upload/image', { method: 'POST', body: formData });
    },
    lottie: (file: File, folder = 'lottie') => {
      const formData = new FormData();
      formData.set('lottie', file);
      formData.set('folder', folder);
      return apiRequest<{ url: string; path: string }>('/upload/lottie', { method: 'POST', body: formData });
    }
  },
  dashboard: {
    stats: () => apiRequest<Record<string, unknown>>('/dashboard/stats')
  },
  settings: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Record<string, unknown>[]>(`/settings${queryString(params)}`),
    get: (key: string) => apiRequest<Record<string, unknown>>(`/settings/${key}`),
    byGroup: (group: string) => apiRequest<Record<string, unknown>[]>(`/settings/group/${group}`),
    create: (body: Record<string, unknown>) => apiRequest('/settings', { method: 'POST', body }),
    update: (key: string, body: Record<string, unknown>) => apiRequest(`/settings/${key}`, { method: 'PUT', body }),
    remove: (key: string) => apiRequest(`/settings/${key}`, { method: 'DELETE' }),
    public: () => apiRequest<Record<string, unknown>>('/public/settings'),
    /** Built-in wording and fixed id of each legal page (Settings → legal sections). */
    legalDefaults: () => apiRequest<LegalDefaults>('/settings/legal-defaults')
  },
  exchangeRates: {
    status: () => apiRequest<CurrencyApiState & Record<string, unknown>>('/internal/exchange-rates'),
    refresh: () => apiRequest<CurrencyApiState & Record<string, unknown>>('/internal/exchange-rates/refresh', { method: 'POST' })
  },
  // What lodges and camps charge us (CMS → Hotel Rates). Staff only.
  lodgeRates: {
    list: () => apiRequest<LodgeRateSummary[]>('/lodge-rates'),
    get: (lodgeId: string) => apiRequest<LodgeRatesDetail>(`/lodge-rates/${lodgeId}`),
    save: (lodgeId: string, body: LodgeRatesBody) => apiRequest<LodgeRatesDetail>(`/lodge-rates/${lodgeId}`, { method: 'PUT', body })
  },
  branding: {
    get: () => apiRequest<Record<string, unknown>>('/branding'),
    update: (body: Record<string, unknown>) => apiRequest<Record<string, unknown>>('/branding', { method: 'PUT', body })
  },
  auditLogs: {
    list: (params?: Record<string, QueryValue>) => apiRequest<Paginated<Record<string, unknown>>>(`/audit-logs${queryString(params)}`),
    get: (id: string) => apiRequest<Record<string, unknown>>(`/audit-logs/${id}`),
    facets: () => apiRequest<{ entityTypes: string[]; actors: Array<{ id: string; name: string }> }>('/audit-logs/facets')
  },
  aiTravelAdvisor: {
    chat: (body: {
      conversationId?: string;
      message: string;
      lead?: Record<string, unknown>;
      page_context?: AdvisorPageContext;
      shortlist?: string[];
      turnstile_token?: string;
      idempotency_key?: string;
    }) => apiRequest<AiChatResponse>('/ai/chat', { method: 'POST', body }),
    createBookingRequest: (conversationId: string, body: { confirmed_by_user: true; idempotency_key: string }) =>
      apiRequest<{ booking_request_id?: string; status?: string; error?: string; missing?: string[] }>(
        `/ai/conversations/${conversationId}/create-booking-request`,
        { method: 'POST', body }
      ),
    conversations: (params?: Record<string, QueryValue>) =>
      apiRequest<Paginated<Record<string, unknown>>>(`/ai/conversations${queryString(params)}`),
    conversation: (id: string) => apiRequest<Record<string, unknown>>(`/ai/conversations/${id}`),
    handoff: (id: string, body: Record<string, unknown> = {}) =>
      apiRequest(`/ai/conversations/${id}/handoff`, { method: 'POST', body }),
    tourMatches: (conversationId: string) =>
      apiRequest<Array<Record<string, unknown>>>(`/ai/tour-matches/${conversationId}`),
    updateStatus: (id: string, body: { status?: string; lead_status?: string }) =>
      apiRequest<Record<string, unknown>>(`/ai/conversations/${id}/status`, { method: 'PUT', body }),
    adminCreateBooking: (id: string, body: { idempotency_key?: string } = {}) =>
      apiRequest<{ booking_request_id?: string; status?: string; error?: string; missing?: string[] }>(
        `/ai/conversations/${id}/create-booking`,
        { method: 'POST', body }
      ),
    usage: () => apiRequest<Record<string, unknown>>('/ai/usage'),
    evals: () => apiRequest<Array<Record<string, unknown>>>('/ai/evals'),
    runEvals: () => apiRequest<{ total: number; passed: number; failed: number }>('/ai/evals/run', { method: 'POST' }),
    purgeRetention: () => apiRequest<{ purged: number; cutoff: string; retentionDays: number }>('/ai/retention/purge', { method: 'POST' }),
    refreshEmbeddings: () => apiRequest<{ started: boolean; alreadyRunning: boolean }>('/ai/embeddings/refresh', { method: 'POST' }),
    assist: (body: { task: string; text?: string; language?: string; context?: Record<string, unknown> }) =>
      apiRequest<{ task: string; text?: string; items?: string[]; seo_title?: string; meta_description?: string; itinerary?: Array<Record<string, unknown>> }>(
        '/ai/assist',
        { method: 'POST', body }
      )
  },
  hubspot: {
    syncLead: (body: Record<string, unknown>) => apiRequest('/hubspot/sync-lead', { method: 'POST', body }),
    syncBooking: (body: Record<string, unknown>) => apiRequest('/hubspot/sync-booking', { method: 'POST', body })
  }
};
