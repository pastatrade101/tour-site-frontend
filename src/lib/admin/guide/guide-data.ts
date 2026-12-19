/**
 * What the CMS guided tours say, and which tours a person has finished.
 *
 * A page tour is built from the page itself (see guide-run.ts): its header
 * (title + the page's own description), its main action, its search bar and
 * its list. This file only adds what the page cannot say for itself: an intro
 * for pages without the shared header, extra highlighted parts, and tips.
 * Everything here must be true of the CMS as built — no invented features.
 */
import { activeNavigation, navigationLinks } from '$lib/admin-navigation';

export type GuideStep = {
  /** CSS selector of the part to highlight; the first visible match is used. */
  selector: string;
  title: string;
  text: string;
};

export type PageGuide = {
  /** Shown when the page has no shared header to read a title from. */
  title?: string;
  /** Opening text for pages without the shared header's description. */
  intro?: string;
  /** Extra parts of the page to highlight, after the header. */
  steps?: GuideStep[];
  /** Replaces the default text for the header's main button. */
  actionText?: string;
  /** "Good to know" points shown last. */
  tips?: string[];
};

export const WELCOME_KEY = 'welcome';
export const TOUR_EDITOR_KEY = 'tour-editor';

/** The steps of the CMS basics tour; missing or hidden parts are skipped. */
export const WELCOME_STEPS: Array<GuideStep | { selector: ''; title: string; text: string }> = [
  {
    selector: '',
    title: 'Welcome to your CMS',
    text: 'A short tour of where everything lives. Stop whenever you like, and replay it any time from the <b>Guide</b> button.'
  },
  {
    selector: '[data-guide="menu"]',
    title: 'The menu',
    text: 'Every part of the website you manage, grouped by job. You only see the pages your role can open.'
  },
  {
    // Phones: the menu is tucked away behind this button.
    selector: '[data-guide="menu-button"]',
    title: 'The menu',
    text: 'Tap here to open the menu: every part of the website you manage, grouped by job. You only see the pages your role can open.'
  },
  {
    selector: '[data-guide="menu-search"]',
    title: 'Find any page fast',
    text: 'Type a word such as <i>rates</i>, <i>blog</i> or <i>redirect</i> to jump straight to it.'
  },
  {
    selector: '[data-guide="group-tour-management"]',
    title: 'Tour management',
    text: 'Your tours and everything they are built from: destinations, lodges, activities, dates, prices and hotel rates.'
  },
  {
    selector: '[data-guide="group-booking-management"]',
    title: 'Booking management',
    text: 'Booking requests, quotations, payments and messages from the contact form.'
  },
  {
    selector: '[data-guide="group-content-management"]',
    title: 'Content',
    text: 'The blog, gallery, media library, reviews, FAQs and the homepage sections visitors see.'
  },
  {
    selector: '[data-guide="group-seo"]',
    title: 'SEO',
    text: 'How the site appears on Google: page titles, redirects for moved pages, and broken links visitors hit.'
  },
  {
    selector: '[data-guide="group-administration"]',
    title: 'Administration',
    text: 'Users and roles, branding colours, website settings, integrations, live chat and the audit log.'
  },
  {
    selector: '[data-guide="page-title"]',
    title: 'Where you are',
    text: 'The name of the page you have open.'
  },
  {
    selector: '[data-guide="guide-button"]',
    title: 'Help on every page',
    text: 'Press <b>Guide</b> on any page for a tour of what it does, or to explore pages you have not seen yet.'
  },
  {
    selector: '[data-guide="profile"]',
    title: 'Your account',
    text: 'Your email and role, two-step sign-in, and Logout.'
  },
  {
    selector: '',
    title: 'You are all set',
    text: 'Open any page and press <b>Guide</b> to see what it does. A gold dot on the button means that page has a tour you have not taken.'
  }
];

export const PAGE_GUIDES: Record<string, PageGuide> = {
  '/admin': {
    title: 'Dashboard',
    intro: 'Your daily summary: what needs you today, money received, enquiries and how deals stand.',
    steps: [
      {
        selector: '[data-guide="dash-band"]',
        title: 'Today at a glance',
        text: 'The headline says how many things need you today. Beside it: money received and money still outstanding.'
      },
      {
        selector: '[data-guide="dash-work"]',
        title: 'Where the work is',
        text: 'Everything waiting on a person, longest-waiting first. Click a card to open it.'
      },
      {
        selector: '[data-guide="dash-latest"]',
        title: 'Latest activity',
        text: 'The newest enquiries and unread messages. <b>All</b> opens the full list.'
      }
    ]
  },
  '/admin/analytics': {
    title: 'Analytics',
    intro: 'Website traffic and lead performance in one place.'
  },
  '/admin/tours': {
    tips: [
      'Open a tour to edit it in tabs: Basics, Trip details, Highlights, Media, SEO and Translations.',
      'A new tour stays a draft until you set its status to Published (Basics tab) and save.'
    ]
  },
  [TOUR_EDITOR_KEY]: {
    title: 'Tour editor',
    steps: [
      {
        selector: '[data-guide="tour-tabs"]',
        title: 'Everything in tabs',
        text: 'Basics, Trip details, Highlights, Media and SEO. Translations appears once the tour has been saved. A red dot marks a tab with something stopping the save.'
      }
    ],
    actionText: 'Saves the whole tour, whichever tab you are on. If something required is missing it turns red, and its tab gets a red dot.',
    tips: ['The status (Draft, Published, Archived) is in the Basics tab. Only published tours show on the website.']
  },
  '/admin/lodges': {
    tips: ['Link a lodge to a tour day in the itinerary so the tour shows where travellers stay.']
  },
  '/admin/quotations': {
    tips: [
      'The deposit is pre-filled from Settings → Booking (Default deposit %). You can change it on each quotation.',
      'Follow each offer from draft through to accepted.'
    ]
  },
  '/admin/media': {
    actionText: 'Upload images here. Once uploaded, they can be reused across the CMS.',
    tips: ['Switch between grid and list view with the buttons beside the search.']
  },
  '/admin/branding': {
    actionText: 'Saves your changes. New colours apply across the whole website and the CMS.'
  },
  '/admin/settings': {
    steps: [
      {
        selector: '[data-guide="settings-tabs"]',
        title: 'Settings by topic',
        text: 'Brand, contact, social, SEO, booking, currencies, WhatsApp, floating buttons and more. Pick a tab to see its settings.'
      },
      {
        selector: '[data-guide="settings-save"]',
        title: 'Save or discard',
        text: 'Nothing changes on the website until you press <b>Save Changes</b>. <b>Discard</b> puts back what was saved.'
      }
    ],
    tips: [
      '<b>Floating buttons</b>: show or hide the WhatsApp button and the back-to-top arrow.',
      'Secret keys (Anthropic, HubSpot) are never stored here. They are kept safely on the server.'
    ]
  },
  '/admin/live-chat': {
    tips: [
      'Paste the tawk.to embed code. Only its ids are kept, never the script.',
      'For each widget, choose the pages, the devices, and whether the bubble sits under or above the WhatsApp button.'
    ]
  },
  '/admin/users': {
    tips: ['Everyone signs in with their own account. Their role decides what they can open and change.']
  },
  '/admin/security': {
    tips: [
      'Use an authenticator app on your phone, such as Google Authenticator.',
      'Keep your recovery codes somewhere safe. They let you in if you lose your phone.'
    ]
  },
  '/admin/seo': {
    title: 'SEO Suite',
    intro: 'How the site does on Google: visits, keywords and positions from Google Search, visits from AI assistants, and what to improve first.',
    tips: ['Editors such as tours and blog posts also have their own SEO tab or panel.']
  },
  '/admin/exchange-rates': {
    title: 'Exchange Rates',
    intro: 'The rates used to show prices in other currencies. They refresh automatically from Open Exchange Rates; choose the currencies in Settings → Currencies.'
  },
  '/admin/audit-logs': {
    title: 'Audit Logs',
    intro: 'Who changed what across content, users, settings, media and bookings, with the before and after.'
  },
  '/admin/whatsapp': {
    title: 'WhatsApp Inbox',
    intro: 'Read, reply to and manage traveller conversations on WhatsApp in one place.'
  }
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Which tour belongs to a CMS address. Sub-pages keep their own key. */
export const pageKey = (path: string): string => {
  const clean = path.replace(/\/+$/, '') || '/admin';
  if (/^\/admin\/tours\/(new|[^/]+)$/.test(clean) && !clean.endsWith('/import')) return TOUR_EDITOR_KEY;
  const nav = activeNavigation(clean);
  if (nav && nav.href === clean) return nav.href;
  return clean
    .split('/')
    .map((part) => (UUID.test(part) ? ':id' : part))
    .join('/');
};

/** The name of a tour for the guide panel. */
export const tourName = (key: string): string => {
  if (key === WELCOME_KEY) return 'CMS basics';
  return PAGE_GUIDES[key]?.title ?? navigationLinks.find((link) => link.href === key)?.label ?? 'This page';
};

// ---------------------------------------------------------------- progress

const storageKey = (user: string) => `gf_cms_guide:${user || 'anyone'}`;
const PENDING_KEY = 'gf_cms_guide_pending';

export const readDone = (user: string): Set<string> => {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(user)) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : []);
  } catch {
    return new Set();
  }
};

export const markDone = (user: string, key: string): Set<string> => {
  const done = readDone(user);
  done.add(key);
  try {
    localStorage.setItem(storageKey(user), JSON.stringify([...done]));
  } catch {
    // Private mode: progress lasts for this page view only.
  }
  return done;
};

export const resetDone = (user: string): Set<string> => {
  try {
    localStorage.removeItem(storageKey(user));
  } catch {
    // Nothing stored.
  }
  return new Set();
};

/** A tour to start once the next page has opened (set before navigating). */
export const setPending = (key: string) => {
  try {
    sessionStorage.setItem(PENDING_KEY, key);
  } catch {
    // The person can press Guide on the new page instead.
  }
};

export const takePending = (): string | null => {
  try {
    const key = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    return key;
  } catch {
    return null;
  }
};
