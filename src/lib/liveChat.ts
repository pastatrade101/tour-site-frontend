import { browser } from '$app/environment';
import { stripLocale } from '$lib/i18n';

/**
 * Live chat (tawk.to), set up in CMS → Live chat and read from the public
 * setting `live_chat`.
 *
 * The setting holds only the two ids from the tawk.to code; the script
 * address is built here and always points at embed.tawk.to. The widget's look
 * (colours, bubble, position, greeting) comes from the tawk.to dashboard —
 * tawk.to's JavaScript API can show, hide and switch widgets, not restyle them.
 *
 * One widget shows at a time: on each page the first active widget whose
 * pages and devices match is shown, and the chat hides where none matches.
 * Where the bubble sits (under or above the WhatsApp button, clear of bottom
 * bars) is the site's own setting, applied below.
 * The script loads once, after the page has finished loading, so it never
 * slows the first paint.
 */
export type LiveChatWidget = {
  id: string;
  name: string;
  provider: 'tawk';
  property_id: string;
  widget_id: string;
  active: boolean;
  pages: 'all' | 'only' | 'except';
  paths: string[];
  devices: 'all' | 'desktop' | 'mobile';
  /** Same corner as the WhatsApp button: chat in the corner with WhatsApp above it, or the other way round. */
  placement: 'under_whatsapp' | 'above_whatsapp';
  /** Extra space below the chat bubble, in px (0–160). */
  lift: number;
};

export type LiveChatConfig = { widgets: LiveChatWidget[] };

export const LIVE_CHAT_KEY = 'live_chat';
export const MAX_CHAT_WIDGETS = 10;
export const MAX_CHAT_LIFT = 160;

const PROPERTY_ID = /^[a-f0-9]{24}$/i;
const WIDGET_ID = /^[a-z0-9]{3,32}$/i;

/** Site sections offered as quick picks in the CMS. Each covers its sub-pages. */
export const CHAT_PAGE_PRESETS: { label: string; path: string }[] = [
  { label: 'Homepage', path: '/' },
  { label: 'Safaris & tours (and each tour)', path: '/tours' },
  { label: 'Safari packages', path: '/safari-packages' },
  { label: 'Safari styles', path: '/safari-styles' },
  { label: 'Destinations', path: '/destinations' },
  { label: 'Experiences', path: '/experiences' },
  { label: 'Accommodation', path: '/accommodation' },
  { label: 'Travel journal', path: '/blog' },
  { label: 'Plan my trip', path: '/plan-my-trip' },
  { label: 'Contact', path: '/contact' },
  { label: 'About', path: '/about' },
  { label: 'Departures', path: '/departures' },
  { label: 'Trip finder', path: '/trip-finder' },
  { label: 'Compare', path: '/compare' }
];

/**
 * Reads the ids from what the team pastes: the whole tawk.to script, its
 * embed address, or the "direct chat link" (tawk.to/chat/…).
 */
export const readTawkCode = (text: string): { property_id: string; widget_id: string } | null => {
  const match = String(text ?? '').match(/(?:embed\.tawk\.to|tawk\.to\/chat)\/([a-f0-9]{24})\/([a-z0-9]{3,32})\b/i);
  return match ? { property_id: match[1].toLowerCase(), widget_id: match[2] } : null;
};

export const validWidgetIds = (widget: Pick<LiveChatWidget, 'property_id' | 'widget_id'>) =>
  PROPERTY_ID.test(widget.property_id) && WIDGET_ID.test(widget.widget_id);

/** The setting as stored, with anything unusable left out. */
export const liveChatConfig = (settings: Record<string, unknown>): LiveChatConfig => {
  const raw = settings[LIVE_CHAT_KEY] as { widgets?: unknown } | null | undefined;
  const list = raw && typeof raw === 'object' && Array.isArray(raw.widgets) ? raw.widgets : [];
  const widgets = list
    .filter((w): w is LiveChatWidget => Boolean(w) && typeof w === 'object' && validWidgetIds(w as LiveChatWidget))
    .map((w) => ({
      ...w,
      paths: Array.isArray(w.paths) ? w.paths.filter((p) => typeof p === 'string') : [],
      placement: w.placement === 'above_whatsapp' ? ('above_whatsapp' as const) : ('under_whatsapp' as const),
      lift: Math.min(MAX_CHAT_LIFT, Math.max(0, Math.round(Number(w.lift) || 0)))
    }));
  return { widgets };
};

/**
 * "/" is the homepage only; any other path covers itself and the pages under
 * it. Both sides are compared without a language prefix, so a rule copied from
 * /de/tours/x also matches /tours/x and /sw/tours/x.
 */
export const chatPathMatches = (path: string, rule: string): boolean => {
  const tidy = (value: string) => {
    const bare = stripLocale(value.toLowerCase());
    return bare.length > 1 ? bare.replace(/\/+$/, '') : bare;
  };
  const clean = tidy(path);
  const target = tidy(rule);
  if (target === '/') return clean === '/';
  return clean === target || clean.startsWith(`${target}/`);
};

/** The widget for this page and screen, or null when the chat should be hidden. */
export const widgetForPage = (config: LiveChatConfig, path: string, mobile: boolean): LiveChatWidget | null =>
  config.widgets.find((w) => {
    if (w.active === false) return false;
    if (w.devices === 'desktop' && mobile) return false;
    if (w.devices === 'mobile' && !mobile) return false;
    const listed = w.paths.some((rule) => chatPathMatches(path, rule));
    if (w.pages === 'only') return listed;
    if (w.pages === 'except') return !listed;
    return true;
  }) ?? null;

// --- Browser side -----------------------------------------------------------

type TawkApi = {
  onLoad?: () => void;
  onChatMaximized?: () => void;
  onChatMinimized?: () => void;
  onChatHidden?: () => void;
  showWidget?: () => void;
  hideWidget?: () => void;
  isChatMaximized?: () => boolean;
  switchWidget?: (ids: { propertyId: string; widgetId: string }, done?: (error?: unknown) => void) => void;
};

const SCRIPT_ID = 'tawk-src';
const keyOf = (w: Pick<LiveChatWidget, 'property_id' | 'widget_id'>) => `${w.property_id}/${w.widget_id}`;

let wanted: LiveChatWidget | null = null;
let state: 'idle' | 'waiting' | 'loading' | 'ready' = 'idle';
let loadedKey = '';
let switching = false;
let switchToken = 0;
const failed = new Set<string>();
/** How long tawk.to gets to finish a widget switch before it counts as failed. */
const SWITCH_TIMEOUT_MS = 8000;

const tawk = (): TawkApi => {
  const w = window as unknown as { Tawk_API?: TawkApi };
  w.Tawk_API = w.Tawk_API || {};
  return w.Tawk_API;
};

// --- Placement ----------------------------------------------------------------
//
// tawk.to pins its bubble with inline `!important` styles, and its documented
// API cannot move it. The site raises it with the CSS `translate` property
// (which tawk.to leaves alone) through --chat-lift, see LiveChat.svelte. If
// tawk.to ever changes its markup the bubble simply stays where tawk.to puts it.
//
// Each layout pass measures the real bubble, then:
//  - keeps it above any bar pinned to the foot of the screen (tour booking
//    bar, package bar, compare tray) that it would otherwise cover;
//  - stacks it with the site's own buttons in the same corner: under the
//    WhatsApp button (WhatsApp moves up) or above it (Back to top moves up).

/** Bars pinned to the bottom of the screen that the bubble must clear. */
const BOTTOM_BARS = ['.tour-mobile-cta', '.package-dock', '.compare-dock'];
const GAP = 12;

const px = (name: string) => parseFloat(document.documentElement.style.getPropertyValue(name)) || 0;
const setPx = (name: string, value: number) => {
  const root = document.documentElement.style;
  if (value > 0) root.setProperty(name, `${Math.round(value)}px`);
  else root.removeProperty(name);
};
const shown = (el: Element | null): el is HTMLElement => {
  if (!el) return false;
  const style = getComputedStyle(el);
  const box = el.getBoundingClientRect();
  return style.display !== 'none' && style.visibility !== 'hidden' && box.width > 0 && box.height > 0;
};
const bubbleFrame = () =>
  document.querySelector<HTMLIFrameElement>('#min-widget > iframe') ??
  [...document.querySelectorAll<HTMLIFrameElement>('iframe[title="chat widget" i]')].find((f) => f.getBoundingClientRect().width < 120) ??
  null;

const CHAT_VARS = ['--chat-lift', '--chat-right-space', '--chat-left-space', '--chat-stack-space', '--chat-right-x'];
const clearLayout = () => {
  for (const name of CHAT_VARS) setPx(name, 0);
  delete document.documentElement.dataset.chatOpen;
};
/** Like setPx, but the value may be negative (a sideways nudge). */
const setSignedPx = (name: string, value: number) => {
  const root = document.documentElement.style;
  if (Math.abs(value) >= 1) root.setProperty(name, `${Math.round(value)}px`);
  else root.removeProperty(name);
};

const layout = () => {
  const target = wanted;
  const frame = bubbleFrame();
  if (!target || state !== 'ready' || !shown(frame)) return clearLayout();

  const vh = window.innerHeight;
  const box = frame.getBoundingClientRect();
  const naturalBottom = vh - box.bottom - px('--chat-lift'); // where tawk.to puts it
  const height = box.height;
  const right = (box.left + box.right) / 2 > window.innerWidth / 2;

  // While the chat window is open the site's buttons in its corner step aside
  // (LiveChat.svelte) and everything keeps its place: the hidden buttons cannot
  // be measured, and nothing should move under an open conversation.
  if (chatIsOpen(tawk())) {
    if (right) document.documentElement.dataset.chatOpen = '';
    return;
  }
  delete document.documentElement.dataset.chatOpen;

  // Lowest the bubble may sit: tawk.to's own spot, or just above a bottom bar it overlaps.
  let floor = naturalBottom;
  for (const bar of document.querySelectorAll(BOTTOM_BARS.join(','))) {
    if (!shown(bar)) continue;
    const b = bar.getBoundingClientRect();
    if (b.top >= vh || b.bottom <= 0 || b.right <= box.left || b.left >= box.right) continue;
    floor = Math.max(floor, vh - b.top + GAP);
  }

  // The site's own button nearest the bubble's corner, measured without our shift.
  const vw = window.innerWidth;
  const nudge = px('--chat-right-x');
  const fabIn = (selector: string, shift: number) => {
    const el = document.querySelector(selector);
    if (!shown(el)) return null;
    const r = (el.querySelector('[data-fab-face]') ?? el).getBoundingClientRect();
    // Centre measured from the right edge, without the sideways nudge below.
    return { bottom: vh - r.bottom - shift, height: r.height, centre: vw - (r.left + r.right) / 2 - (right ? nudge : 0) };
  };
  const whatsapp = right ? fabIn('.whatsapp-fab', px('--chat-right-space')) : null;
  const backToTop = right ? fabIn('.back-to-top-fab', px('--chat-right-space') + px('--chat-stack-space')) : null;
  const shortlist = right ? null : fabIn('.shortlist-fab', px('--chat-left-space'));

  let bottom: number;
  let sideSpace = 0;
  let stackSpace = 0;
  if (target.placement === 'above_whatsapp' && whatsapp) {
    bottom = Math.max(floor, whatsapp.bottom + whatsapp.height + GAP) + target.lift;
    // Back to top normally sits on WhatsApp; it moves above the bubble instead.
    stackSpace = bottom + height - (whatsapp.bottom + whatsapp.height);
  } else {
    bottom = floor + target.lift;
    const below = right ? (whatsapp ?? backToTop) : shortlist;
    if (below) sideSpace = Math.max(0, bottom + height + GAP - below.bottom);
  }

  // One straight column: the site's buttons centre on the bubble.
  const column = whatsapp ?? backToTop;
  setSignedPx('--chat-right-x', right && column ? vw - (box.left + box.right) / 2 - column.centre : 0);
  setPx('--chat-lift', bottom - naturalBottom);
  setPx(right ? '--chat-right-space' : '--chat-left-space', sideSpace);
  setPx(right ? '--chat-left-space' : '--chat-right-space', 0);
  setPx('--chat-stack-space', stackSpace);
};

let frameRequest = 0;
const schedule = () => {
  if (frameRequest) return;
  frameRequest = requestAnimationFrame(() => {
    frameRequest = 0;
    try {
      layout();
    } catch {
      /* placement must never break the page */
    }
  });
};

let watching = false;
const watch = () => {
  if (watching) return;
  watching = true;
  // Bars and buttons come and go (compare tray, booking bar, Back to top): re-measure.
  new MutationObserver(() => wanted && schedule()).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class']
  });
  window.addEventListener('resize', schedule, { passive: true });
};

// --- Show / hide / switch -----------------------------------------------------

const chatIsOpen = (api: TawkApi) => {
  try {
    return Boolean(api.isChatMaximized?.());
  } catch {
    return false;
  }
};

const apply = () => {
  if (state !== 'ready' || switching) return;
  const api = tawk();
  const target = wanted;
  const key = target ? keyOf(target) : '';
  // A visitor in the middle of a chat keeps it: hiding or switching waits
  // until they close the window (onChatMinimized runs apply again).
  if ((!target || key !== loadedKey) && chatIsOpen(api)) return schedule();
  try {
    if (!target) {
      api.hideWidget?.();
      return schedule();
    }
    if (key !== loadedKey) {
      // A widget tawk.to would not switch to stays hidden rather than showing the wrong one.
      if (failed.has(key) || !api.switchWidget) {
        api.hideWidget?.();
        return schedule();
      }
      switching = true;
      const token = ++switchToken;
      const finish = (ok: boolean) => {
        if (token !== switchToken || !switching) return; // a late answer to an older switch
        switching = false;
        if (ok) loadedKey = key;
        else failed.add(key);
        apply();
      };
      window.setTimeout(() => finish(false), SWITCH_TIMEOUT_MS);
      try {
        api.switchWidget({ propertyId: target.property_id, widgetId: target.widget_id }, (error) => finish(!error));
      } catch {
        finish(false);
      }
      return;
    }
    api.showWidget?.();
    schedule();
  } catch {
    /* the chat must never break the page */
  }
};

const inject = () => {
  const target = wanted;
  if (document.getElementById(SCRIPT_ID)) return;
  if (!target) {
    state = 'idle'; // left for a page without chat before it loaded
    return;
  }
  state = 'loading';
  loadedKey = keyOf(target);
  const api = tawk();
  (window as unknown as { Tawk_LoadStart?: Date }).Tawk_LoadStart = new Date();
  api.onLoad = () => {
    state = 'ready';
    watch();
    apply();
    // tawk.to draws its bubble a moment after onLoad.
    window.setTimeout(schedule, 400);
  };
  api.onChatMaximized = schedule;
  api.onChatMinimized = () => {
    apply();
    schedule();
  };
  api.onChatHidden = schedule;
  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.async = true;
  script.src = `https://embed.tawk.to/${encodeURIComponent(target.property_id)}/${encodeURIComponent(target.widget_id)}`;
  script.charset = 'UTF-8';
  script.setAttribute('crossorigin', '*');
  script.onerror = () => {
    state = 'idle';
    script.remove();
  };
  const first = document.getElementsByTagName('script')[0];
  (first?.parentNode ?? document.head).insertBefore(script, first ?? null);
};

/** Load once the page has finished loading and the browser is idle. */
const scheduleLoad = () => {
  state = 'waiting';
  const run = () => {
    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
    if (idle) idle(inject, { timeout: 4000 });
    else window.setTimeout(inject, 1500);
  };
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run, { once: true });
};

/** Show the right widget for this page, or hide the chat. Safe to call on every navigation. */
export const syncLiveChat = (widget: LiveChatWidget | null): void => {
  if (!browser) return;
  wanted = widget;
  if (state === 'idle') {
    if (widget) scheduleLoad();
    return;
  }
  if (state === 'ready') apply();
  // 'waiting' / 'loading': onLoad applies whatever is wanted by then.
};
