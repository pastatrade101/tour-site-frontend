import { api, type AdminSession, type TwoFactorChallenge } from '$lib/api/client';
import { TWO_STEP_LATER_KEY } from '$lib/twoFactorStatus';

/** What signing in to the CMS leaves in the browser, for the sign-in page and the invitation page. */
export const clearStoredAuth = () => {
  for (const key of ['admin_token', 'admin_user', 'admin_permissions']) localStorage.removeItem(key);
};

export const storeSession = (session: AdminSession) => {
  clearStoredAuth();
  localStorage.setItem('admin_token', session.token);
  localStorage.setItem('admin_user', JSON.stringify(session.user));
  // A new sign-in: the reminder to turn two-step sign-in on may be shown again.
  localStorage.removeItem(TWO_STEP_LATER_KEY);
};

/**
 * A sign-in that began on the invitation page and goes on at the sign-in page,
 * where two-step sign-in is set up. Kept in memory only, and handed over once.
 */
type StartedSignIn = { email: string; due: TwoFactorChallenge };
let started: StartedSignIn | null = null;
export const startedSignIn = {
  leave: (next: StartedSignIn) => {
    started = next;
  },
  take: () => {
    const next = started;
    started = null;
    return next;
  }
};

export type LoginSlide = { image_url: string; title?: string; subtitle?: string };

export const defaultSlides: LoginSlide[] = [
  {
    image_url: 'https://images.unsplash.com/photo-1516426122078-c23e76319801',
    title: 'Plan East Africa with confidence',
    subtitle: 'Honest safari, Kilimanjaro and beach advice from local experts.'
  }
];

/** The pictures beside the form, managed in Admin → Homepage → "login_slider" (extra_data.slides). */
export const loadLoginSlides = async (): Promise<LoginSlide[]> => {
  try {
    const res = await api.homepage.get();
    const sections = (res.data ?? []) as unknown as Array<Record<string, unknown>>;
    const extra = (sections.find((s) => s.section_key === 'login_slider')?.extra_data ?? {}) as Record<string, unknown>;
    const slides = (Array.isArray(extra.slides) ? (extra.slides as Array<Record<string, unknown>>) : [])
      .filter((s) => typeof s.image_url === 'string' && s.image_url.trim())
      .map((s) => ({ image_url: String(s.image_url), title: s.title ? String(s.title) : '', subtitle: s.subtitle ? String(s.subtitle) : '' }));
    return slides.length ? slides : defaultSlides;
  } catch {
    return defaultSlides;
  }
};
