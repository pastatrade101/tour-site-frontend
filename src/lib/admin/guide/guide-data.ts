/**
 * What the CMS guided tours say, and which tours a person has finished.
 *
 * Tours are built from the screen itself (see guide-run.ts): the page header,
 * its buttons, the filters, the first row of a list, and any pop-up form that
 * is open (its title, required fields, Status options and save button). This
 * file adds what the screen cannot say for itself, module by module.
 *
 * Everything here must be true of the CMS as built. Each note was checked
 * against the page, its own on-screen help text, or the backend it calls.
 */
import { activeNavigation, navigationLinks } from '$lib/admin-navigation';

/** A part of the screen to point at. The first visible match is used. */
export type Spot = {
  /** A CSS selector. */
  selector?: string;
  /** A heading (h1–h4) whose text starts with this; the card around it is highlighted. */
  heading?: string;
  /** A field whose label starts with this. */
  label?: string;
  /** A button or link whose text, title or aria-label starts with this. */
  button?: string;
  /** Highlight the card around the match rather than the match itself. */
  card?: boolean;
  /** Defaults to the matched text. */
  title?: string;
  text: string;
  /** Show it after the filters rather than straight after the header. */
  late?: boolean;
};

export type FormGuide = {
  /** What this form is for, shown on its first step. */
  intro?: string;
  /** Field label (start of it) → what to put there. Shown in the form's own order. */
  fields?: Record<string, string>;
  /** Other parts of the form to point at. */
  steps?: Spot[];
  tips?: string[];
};

export type PageGuide = {
  /** Shown when the page has no shared header to read a title from. */
  title?: string;
  /** Opening text, added after the page's own description. */
  intro?: string;
  /** Parts of the page to point at, after the header. */
  steps?: Spot[];
  /** Replaces the default text for the header's main button. */
  actionText?: string;
  /** Text for the header's second button, if it has one. */
  secondaryText?: string;
  /** Row button label (start of it) → what it does. Adds to ROW_ACTIONS. */
  rows?: Record<string, string>;
  /** False when the page has no list to explain (cards with Open links are not rows). */
  list?: false;
  /** The pop-up form this page opens. */
  form?: FormGuide;
  /** "Good to know" points shown last. */
  tips?: string[];
};

export const WELCOME_KEY = 'welcome';
export const TOUR_EDITOR_KEY = 'tour-editor';
export const BLOG_EDITOR_KEY = 'blog-editor';
export const FORM_SUFFIX = '#form';

/** Row buttons found across the CMS. A module's own `rows` wins. */
export const ROW_ACTIONS: Record<string, string> = {
  Edit: 'opens it to change any detail.',
  Delete: 'removes it. It always asks you to confirm first.',
  View: 'opens all of its details.',
  Open: 'opens all of its details.',
  'Toggle active': 'switches it on or off without deleting it.'
};

/** Fields found in many forms. A module's own `fields` wins. */
export const FIELD_NOTES: Record<string, string> = {
  Slug: 'The last part of the page address, such as <i>serengeti-migration</i>: lowercase words joined by dashes. If the page is already live, changing it changes its address.',
  'URL slug': 'The last part of the page address: lowercase words joined by dashes.',
  'Sort order': 'Decides the order in lists: lower numbers show first.',
  'Display order': 'Decides the order in lists: lower numbers show first.',
  'SEO title': 'The title Google shows for this page. Keep it to about 60 characters.',
  'Meta title': 'The title Google shows for this page. Keep it to about 60 characters.',
  'Meta description': 'The short text Google shows under the title. About 150 characters reads best.',
  'SEO description': 'The short text Google shows under the title. About 150 characters reads best.'
};

/** The steps of the CMS basics tour; missing or hidden parts are skipped. */
export const WELCOME_STEPS: Spot[] = [
  {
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
  { selector: '[data-guide="page-title"]', title: 'Where you are', text: 'The name of the page you have open.' },
  {
    selector: '[data-guide="guide-button"]',
    title: 'Help on every page',
    text: 'Press <b>Guide</b> on any page for a tour of what it does, or to explore pages you have not seen yet. Open forms have their own tour too.'
  },
  { selector: '[data-guide="profile"]', title: 'Your account', text: 'Your email and role, two-step sign-in, and Logout.' },
  {
    title: 'You are all set',
    text: 'Open any page and press <b>Guide</b> to see what it does. A gold dot on the button means that page has a tour you have not taken.'
  }
];

const publishedTip = 'Only items set to Published appear on the website.';
const pickTour = (what: string): Spot => ({
  label: 'Search tours',
  card: true,
  title: 'Pick a tour first',
  text: `${what} belong to a tour. Search for it and select it here; its records then appear beside it.`
});

export const PAGE_GUIDES: Record<string, PageGuide> = {
  // ─────────────────────────────────────────────────────────── Dashboard
  '/admin': {
    title: 'Dashboard',
    list: false,
    intro: 'Your daily summary: what needs you today, money received, enquiries and how deals stand.',
    steps: [
      { selector: '[data-guide="dash-band"]', title: 'Today at a glance', text: 'The headline says how many things need you today. Beside it: money received and money still outstanding.' },
      { selector: '[data-guide="dash-work"]', title: 'Where the work is', text: 'Everything waiting on a person, longest-waiting first. Click a card to open it.' },
      { heading: 'Money received', text: 'Payments recorded in this period.' },
      { heading: 'Where deals stand', text: 'Of the quotations that got an answer, how many were accepted. Undecided ones are left out: a quote sent yesterday is not a refusal.' },
      { selector: '[data-guide="dash-latest"]', title: 'Latest activity', text: 'The newest enquiries and unread messages. <b>All</b> opens the full list.' }
    ]
  },
  '/admin/analytics': {
    title: 'Analytics',
    intro: 'Website traffic and lead performance in one place.',
    steps: [
      { heading: 'Visitor → Booked', text: 'The path from a visit to a booking. Tap a step to see where people drop off and how to improve it.' },
      { heading: 'Leads by day', text: 'Enquiries per day for the period you picked.' },
      { heading: 'Lead source', text: 'Where your enquiries came from.' },
      { heading: 'Most requested destinations', text: 'The places travellers ask about most.' }
    ]
  },
  '/admin/attribution': {
    steps: [
      { label: 'Range', text: 'Pick the period to look at.' },
      { heading: 'By source', text: 'Results grouped by where visitors came from.' },
      { heading: 'Recent sessions', text: 'The latest visits, one row each.' }
    ]
  },

  // ───────────────────────────────────────────────────── Tour management
  '/admin/tours': {
    secondaryText: 'Add or update many tours at once from one spreadsheet, each row a full itinerary. Tours already here (same slug) are updated; new ones are created.',
    steps: [{ selector: 'main thead input[type="checkbox"]', title: 'Select several', text: 'Tick tours to act on several at once, such as deleting them together.', late: true }],
    rows: { Edit: 'opens the tour editor.' },
    tips: [
      'A tour is edited in tabs: Basics, Trip details, Highlights, Media, SEO and Translations.',
      'A new tour stays a draft until you set its status to Published (Basics tab) and save.',
      'Day-by-day plans, departure dates, season prices and inclusions each have their own page under Tour Management.'
    ]
  },
  [TOUR_EDITOR_KEY]: {
    title: 'Tour editor',
    steps: [
      {
        selector: '[data-guide="tour-tabs"]',
        title: 'Everything in tabs',
        text: 'Basics, Trip details, Highlights, Media and SEO. Translations appears once the tour has been saved. A red dot marks a tab with something stopping the save.'
      },
      { heading: 'Tour information', text: 'The name, status, category and descriptions travellers read first.' },
      { label: 'Status', text: 'Draft, Published or Archived. Only published tours show on the website.' },
      { label: 'Destinations', text: 'Select every destination this tour visits. The first one selected is its main destination.' },
      { heading: 'Ways travellers can customize this tour', text: 'Options travellers can ask for when they enquire about this tour.' },
      { label: 'Main image', text: 'Choose images from the Media Library or paste a link.' },
      { label: 'SEO title', text: 'What Google and link previews show for this tour. Left empty, the tour’s own text is used.' }
    ],
    actionText: 'Saves the whole tour, whichever tab you are on. If something required is missing it turns red, and its tab gets a red dot.'
  },
  '/admin/categories': {
    form: {
      intro: 'A tour category, such as a safari style, with its own landing page.',
      fields: {
        'Category image': 'The main photo for cards, headers and the Tours menu: from the Media Library, an upload or a link.',
        'SEO title': 'The SEO fields are optional. Left empty, they use the category name, short description and image.'
      },
      tips: ['The form has tabs: Basics, Landing page, Travel, Media, SEO and Translations.', 'Featured marks a category for the homepage and promotional sections.']
    }
  },
  '/admin/destinations': {
    form: {
      intro: 'A place your tours visit, with its own page on the website.',
      fields: {
        'Safety overview': 'Shown as a “Health & safety” section on this destination’s page and summed up on the safety hub. Leave the safety fields blank to hide them.',
        'Wildlife (0–10)': 'Honest 0–10 scores shown on the destination scores page. Leave blank to hide.',
        'Main image': 'Used for destination cards and lists.',
        'Banner image': 'The large photo at the top of the destination page.',
        'Open Graph image': 'Shown when the destination is shared online.'
      }
    }
  },
  '/admin/lodges': {
    steps: [{ selector: 'main thead input[type="checkbox"]', title: 'Select several', text: 'Tick lodges to change the status of several at once.', late: true }],
    rows: { Rates: 'opens what this property charges you, on the Hotel Rates page.' },
    form: {
      intro: 'A lodge or camp, set up in steps: Basics, Travel Profile, Location, Rooms, Rates, Amenities & Experiences, Gallery, Supplier, Related Tours, SEO and Translations.',
      tips: ['Click a step name to jump to it. Save once and its translations become available.', 'Only ticked amenities appear on the public page.']
    },
    tips: ['Link a lodge to a tour day in Itineraries (Available accommodation) so the tour shows where travellers stay.']
  },
  '/admin/specialists': {
    form: {
      intro: 'A travel specialist or guide, shown when visitors compare guides and specialists.',
      fields: { 'Years of experience': 'Optional. Leave a field empty if it does not apply.' }
    }
  },
  '/admin/activities': {
    form: {
      intro: 'A thing to do on safari.',
      fields: {
        'Why we recommend it': 'Your honest take for travellers.',
        'Hero image': 'The large photo at the top.',
        'Card image': 'The photo on cards in lists.'
      }
    }
  },
  '/admin/trip-points': {
    form: {
      intro: 'An airport, town or gateway where trips start or end, and how travellers get there.',
      fields: { 'Airport code (IATA)': 'The three-letter code, such as JRO for Kilimanjaro.' }
    }
  },
  '/admin/itineraries': {
    steps: [pickTour('Day-by-day plans')],
    form: {
      intro: 'One day of the selected tour.',
      fields: { 'Available accommodation': 'Where travellers sleep that night. The list comes from Lodges & Camps.' }
    }
  },
  '/admin/available-dates': {
    steps: [pickTour('Departure dates')],
    form: { intro: 'A departure of the selected tour: its dates, places, price and status.' }
  },
  '/admin/pricing-options': {
    steps: [
      { label: 'Tour', title: 'Pick a tour', text: 'Prices belong to a tour. Choose one to see its seasons.' },
      { button: 'Standard', title: 'Add a season', text: 'Add a Standard season, a Peak season or a custom one. Each season has its own dates, currency and group prices.' },
      { label: 'Pricing basis', text: 'Per person or per group.' },
      { button: '+ Add custom group size', title: 'Group sizes', text: 'Add a price for another group size. An empty price is fine for “On request” or “Not available”.' },
      { button: 'Save season pricing', text: 'Saves every season of this tour at once.' }
    ]
  },
  '/admin/exchange-rates': {
    title: 'Exchange Rates',
    intro: 'The rates used to show prices in other currencies. They refresh automatically from Open Exchange Rates; choose the currencies in Settings → Currencies.',
    steps: [{ heading: 'Current rates', text: 'Every rate is against 1 USD, from the latest saved snapshot.' }]
  },
  '/admin/lodge-rates': {
    steps: [
      { label: 'Lodge or camp', title: 'Pick a lodge or camp', text: 'Rates belong to a property. Add lodges and camps first, then enter their rates here.' },
      { heading: 'Room types', text: 'The rooms this property sells.' },
      { heading: 'Seasons', text: 'Date ranges with their own prices.' },
      { heading: 'Room prices per night', text: 'What each room costs per night in each season.' },
      { heading: 'Child rates', text: 'Prices for children by age. Without child rates, a stay with children here needs review.' },
      { heading: 'Try a stay', text: 'Check what a stay would cost, with dates, meal plan and guests.' }
    ]
  },
  '/admin/tour-details': {
    steps: [pickTour('Inclusions, exclusions and tour photos')],
    form: { intro: 'An inclusion, exclusion or photo of the selected tour.', fields: { 'Alt text': 'Describes the photo for screen readers and search.' } },
    tips: ['On the Tour Images tab, one image per tour can be featured: it becomes the tour’s card photo.']
  },
  '/admin/import': {
    steps: [{ button: 'Download template', text: 'A spreadsheet in the right format. Fill it in and upload it here.' }],
    tips: ['“Reset all content” permanently deletes tours, itineraries, categories, destinations, lodges, journal posts, FAQs and testimonials. Use it only to start again from scratch.']
  },
  '/admin/tours/import': {
    steps: [{ button: 'Download template', text: 'A working example spreadsheet. Each row is one full itinerary.' }],
    tips: ['Itineraries already here (same slug) are updated; new ones are created.']
  },

  // ─────────────────────────────────────────────────── Booking management
  '/admin/bookings': {
    rows: {
      View: 'opens the request, with its payment requests and any agreed changes.',
      'Create quotation': 'starts a quotation from this request.'
    },
    form: {
      intro: 'A booking request: who is travelling, when, and for which tour.',
      fields: { 'Internal admin notes': 'For your team only.', 'Assigned to': 'The person handling this request.' }
    },
    tips: [
      'Payment is requested once a booking is confirmed. Until then the price is still being agreed on the quotation.',
      'Changes agreed after a quotation is accepted are recorded as amendments on the booking.'
    ]
  },
  '/admin/quotations': {
    rows: {
      'Copy quotation link': 'copies the traveller’s private link to it.',
      "Open the traveller's quotation": 'opens the page the traveller sees.',
      'Edit quotation': 'opens it to change it.',
      'History and traveller requests': 'shows changes the traveller asked for from their link, and its history.',
      'Send to traveller': 'sends it to the traveller.',
      'Resend to traveller': 'sends it to them again.',
      'Delete quotation': 'removes it, after asking you to confirm.'
    },
    form: {
      intro: 'An offer for a traveller: lines, total, deposit, what is included, and how long the price holds.',
      fields: {
        'Valid until': 'After this date the quotation cannot be sent. Give it a new date first.',
        'Deposit to confirm': 'Pre-filled from Settings → Booking (Default deposit %). Change it for this quotation if needed.'
      },
      tips: ['With no line items, the traveller sees the total on its own.']
    }
  },
  '/admin/payments': {
    actionText: 'Record money that has already arrived. Nothing here charges anyone; the booking’s payment status follows from it.'
  },
  '/admin/messages': {
    rows: { View: 'opens the message. A new message is marked Read when you open it.' },
    tips: ['In an open message, <b>Reply via Email</b> starts a reply in your email app and marks the message Replied.']
  },

  // ───────────────────────────────────────────────────────────── Content
  '/admin/blog': {
    rows: { Edit: 'opens the article editor.' },
    tips: [publishedTip]
  },
  [BLOG_EDITOR_KEY]: {
    title: 'Article editor',
    steps: [
      { heading: 'Title, slug, excerpt & body', text: 'The article itself: its title, address, short summary and text.' },
      { heading: 'Post thumbnail', text: 'The main photo, with a description of it (alt text) and an optional credit.' },
      { heading: 'Status & details', text: 'The status, the category and topic it is listed under, the author and the date. Only published articles show on the website.' },
      { heading: 'SEO & Open Graph', text: 'How the article looks in search results and when shared.' },
      { heading: 'Related articles', text: 'Up to three, shown at the end in the order picked. With none picked, the newest articles from the same category are shown.' },
      { button: 'Preview', text: 'See the article as visitors will, before publishing.' }
    ]
  },
  '/admin/blog/categories': {
    form: {
      intro: 'A Travel Journal category, with its own page.',
      steps: [{ heading: 'Topics', text: 'Headings that group “All Articles” on the category page, in this order. Pick an article’s topic in the article form.' }]
    }
  },
  '/admin/gallery': {
    secondaryText: 'Add many photos at once, linked to the same destination or tour and numbered from a starting sort order.',
    form: {
      intro: 'One photo or video in the gallery: pick it, write its words, link it, and choose whether it goes live now.',
      fields: {
        'Alt text': 'Shown in gallery overlays, and helps search and screen readers.',
        'Linked destination': 'Linking helps the photo show on the right destination and tour pages.'
      }
    }
  },
  '/admin/media': {
    actionText: 'Upload one or many images at once. The alt text and caption you write apply to all of them.',
    rows: { Copy: 'copies the image link.' },
    tips: ['Upload once, reuse anywhere: every image picker in the CMS can choose from this library.']
  },
  '/admin/testimonials': {
    form: { intro: 'A review from one of your own travellers.' },
    tips: [publishedTip]
  },
  '/admin/reviews': {
    form: {
      intro: 'A review from a review platform.',
      fields: { 'Review card image': 'Optional. Shown large at the top of the review card.' }
    },
    tips: ['Only approved reviews appear on the website.']
  },
  '/admin/migration-calendar': { form: { intro: 'Where the herds are in one month of the year.' } },
  '/admin/faqs': { form: { intro: 'A question and its answer, shown on the page it is attached to.' } },
  '/admin/safety': { form: { intro: 'A topic in the Safety Guide.' }, tips: [publishedTip] },
  '/admin/travel-styles': {
    form: {
      intro: 'A way of travelling, such as honeymoon or family.',
      fields: { 'Persona key': 'Optional. Published styles with a persona key appear as travel-type filters on the Tours page. Keep it the same once set.' }
    }
  },
  '/admin/safari-packages': {
    steps: [{ label: 'Filter by status', text: 'Show only drafts, published pages, and so on.' }],
    tips: ['A package is edited in tabs: Page details, Page content, Search settings and Preview, plus Translations once it is saved.', 'Page content is built from sections, one per band of the page.']
  },
  '/admin/comparisons': { form: { intro: 'A side-by-side comparison page, such as one park against another.' } },
  '/admin/homepage': {
    tips: ['Each card is one section of the homepage. Move a section up or down to change the order, and Edit it to change its words and images.']
  },

  // ───────────────────────────────────────────────────────────────── SEO
  '/admin/seo': {
    title: 'SEO Suite',
    intro: 'How the site does on Google: visits, keywords and positions from Google Search, visits from AI assistants, and what to improve first.',
    steps: [
      { heading: 'Google Search', text: 'Real visits, keywords and positions from Google.' },
      { heading: 'Visits from AI assistants', text: 'Visitors sent by AI assistants. Some assistants hide where a visitor came from.' },
      { heading: 'Improve these first', text: 'The changes most likely to help, highest first.' }
    ],
    tips: ['Editors such as tours and blog posts also have their own SEO tab or panel.']
  },
  '/admin/seo/analyzer': { title: 'Speed and page checks', intro: 'Measured by Google PageSpeed, up to a minute per test. Results move a little each time.' },
  '/admin/seo/links': {
    title: 'Internal links',
    steps: [{ heading: 'Link a phrase wherever it appears', text: 'The website links the first use of each phrase in page text. Headings, existing links and the page itself are left alone.' }]
  },
  '/admin/seo/schema': {
    title: 'Structured data',
    intro: 'Tours, stays, destinations and articles already carry their own. Templates add more, such as a video or an event, to the pages you choose.'
  },
  '/admin/page-seo': {
    form: { intro: 'The title, description and share image for one page address.', fields: { Path: 'The page address after the domain, such as /about.' } }
  },
  '/admin/redirects': {
    form: {
      intro: 'Sends visitors from an old address to a new one.',
      fields: { 'Ends (optional)': 'A redirect that ends is always temporary. Browsers remember a permanent one and keep using it.' }
    },
    tips: ['You can check what the live site returns for any address, exactly as the server does for a missing page.']
  },
  '/admin/error-logs': {
    rows: {
      'Create redirect': 'sends everyone who hits this broken address to a working page, and marks it resolved.',
      Resolve: 'marks it as dealt with.',
      Reopen: 'puts it back on the list.'
    }
  },

  // ─────────────────────────────────────────────────────────── AI system
  '/admin/ai-conversations': { rows: { Open: 'opens the full chat, what we know about the traveller, and the tours recommended.' } },
  '/admin/ai-conversations/:id': {
    title: 'Conversation',
    steps: [
      { heading: 'Transcript', text: 'The whole chat with the traveller.' },
      { heading: 'Lead context', text: 'What we know about the traveller, and where the lead stands.' },
      { heading: 'Recommended tours', text: 'The tours suggested in the chat.' },
      { button: 'Create booking', text: 'Starts a booking request from this lead.' }
    ]
  },
  '/admin/whatsapp': { title: 'WhatsApp Inbox', intro: 'Read, reply to and manage traveller conversations on WhatsApp in one place.' },

  // ──────────────────────────────────────────────────────── Administration
  '/admin/users': {
    secondaryText: 'Invite someone by email. They choose their own password from a link that works once and lasts 7 days.',
    rows: {
      'Change password': 'sets a new password for them.',
      'Reset two-step sign-in': 'turns it off when they have lost their phone. They sign in with their password and set it up again.',
      Deactivate: 'stops them signing in, without deleting them.',
      Activate: 'lets them sign in again.'
    },
    tips: ['Everyone signs in with their own account. Their role decides what they can open and change.']
  },
  '/admin/roles': {
    tips: ['Each role is a job in the office: for every part of the CMS choose None, View or Edit.', '“Set all” changes a whole group at once.']
  },
  '/admin/branding': {
    actionText: 'Saves your changes. New colours apply across the whole website and the CMS.',
    steps: [
      { heading: 'Name & messaging', text: 'The site name, company name, tagline and the AI advisor’s name.' },
      { heading: 'Brand colors', text: 'Changes preview live across the CMS. Save to put them on the website.' },
      { heading: 'Brand assets', text: 'The logo and the small icon shown in browser tabs.' }
    ]
  },
  '/admin/settings': {
    steps: [
      { selector: '[data-guide="settings-tabs"]', title: 'Settings by topic', text: 'Brand, contact, social, SEO, booking, currencies, WhatsApp, floating buttons and more. Pick a tab to see its settings.' },
      { selector: '[data-guide="settings-save"]', title: 'Save or discard', text: 'Nothing changes on the website until you press <b>Save Changes</b>. <b>Discard</b> puts back what was saved.' }
    ],
    tips: ['<b>Floating buttons</b>: show or hide the WhatsApp button and the back-to-top arrow.', 'Secret keys (Anthropic, HubSpot) are never stored here. They are kept safely on the server.']
  },
  '/admin/settings/integrations': {
    title: 'Integrations',
    intro: 'Whether each outside service is connected. Their secret keys stay on the server and are never shown here.'
  },
  '/admin/live-chat': {
    tips: [
      'Paste the website code from Chatwoot (Inboxes → Website) or tawk.to. Only its id is kept; the website builds the chat script itself.',
      'For each widget choose the pages, the devices, and whether the bubble sits under or above the WhatsApp button.',
      'Keep both a Chatwoot and a tawk.to widget: the "Chat service" switch chooses which one shows on the website. The other waits on standby.',
      'When two widgets of the chosen service match the same page, the higher one in the list shows.'
    ]
  },
  '/admin/audit-logs': { title: 'Audit Logs', intro: 'Who changed what across content, users, settings, media and bookings, with the before and after.' },
  '/admin/security': {
    tips: [
      'Use an authenticator app on your phone, such as Google Authenticator.',
      'Keep your recovery codes somewhere safe. They let you in if you lose your phone, and are shown only once.'
    ]
  }
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Which tour belongs to a CMS address. Sub-pages keep their own key. */
export const pageKey = (path: string): string => {
  const clean = path.replace(/\/+$/, '') || '/admin';
  if (/^\/admin\/tours\/(new|[^/]+\/edit)$/.test(clean)) return TOUR_EDITOR_KEY;
  if (/^\/admin\/blog\/(new|[^/]+\/edit)$/.test(clean)) return BLOG_EDITOR_KEY;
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
  if (key.endsWith(FORM_SUFFIX)) return `${tourName(key.slice(0, -FORM_SUFFIX.length))} · form`;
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
