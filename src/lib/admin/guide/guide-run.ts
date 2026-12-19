/**
 * Runs a CMS guided tour with driver.js. Loaded only when a tour starts, so
 * the CMS does not carry driver.js (or its styles) until someone asks for it.
 *
 * Steps are resolved against the screen as it is now: a part that is missing
 * (no permission, nothing loaded yet, hidden on a phone, another tab) is left
 * out rather than pointed at, so a tour never highlights empty space. What
 * the screen already says (titles, field labels, button names, Status
 * choices, required fields) is read from it, so the tour cannot drift from
 * the page it describes.
 */
import { driver, type DriveStep, type PopoverDOM } from 'driver.js';
import 'driver.js/dist/driver.css';
import './guide.css';
import {
  FIELD_NOTES,
  FORM_SUFFIX,
  PAGE_GUIDES,
  ROW_ACTIONS,
  WELCOME_KEY,
  WELCOME_STEPS,
  tourName,
  type PageGuide,
  type Spot
} from './guide-data';
import { openFormPanel, visible } from './guide-dom';

// ------------------------------------------------------------------ reading the screen

const esc = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
const clean = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ').trim();
const fold = (value: string) => clean(value).toLowerCase();
const text = (el: Element | null | undefined) => clean(el?.textContent);
/** What a button is called: its tooltip or screen-reader name, else its words. */
const nameOf = (el: Element) => clean(el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent);
const startsWith = (value: string, wanted: string) => fold(value).startsWith(fold(wanted));

/** Drawn (it may be scrolled out of view, like the far end of a wide table). */
const drawn = (el: Element): el is HTMLElement => {
  if (!(el instanceof HTMLElement)) return false;
  const box = el.getBoundingClientRect();
  return box.width > 1 && box.height > 1 && getComputedStyle(el).visibility !== 'hidden';
};

const first = (selector: string, root: ParentNode = document): HTMLElement | null => {
  for (const el of root.querySelectorAll(selector)) if (visible(el)) return el;
  return null;
};

/** The card around an element: its nearest bordered, rounded box. */
const cardOf = (el: HTMLElement, stop: Element | null): HTMLElement => {
  let node = el.parentElement;
  for (let i = 0; node && node !== stop && i < 7; i += 1, node = node.parentElement) {
    const cls = typeof node.className === 'string' ? node.className : '';
    if (/\brounded/.test(cls) && /\bborder\b/.test(cls) && visible(node)) return node;
  }
  return el;
};

/** A field's label words: the first line of a <label>, or a picker's title. */
const labelOf = (field: Element) => {
  const own = field.querySelector(':scope > span, :scope > div > span, :scope > p');
  return clean((own ?? field).textContent).replace(/\s*\*$/, '');
};

/**
 * Fields in reading order: <label> wrappers, plus the CMS's titled blocks that
 * are not labels: rich-text boxes (a <span> title) and image pickers (a <p>).
 */
const fieldsIn = (root: ParentNode): { el: HTMLElement; label: string }[] => {
  const found: { el: HTMLElement; label: string }[] = [];
  for (const el of root.querySelectorAll<HTMLElement>('label, div.grid.gap-1\\.5 > span:first-child, div.grid.gap-2 > p:first-child')) {
    const titled = el.tagName !== 'LABEL';
    const wrapper = titled ? el.parentElement : el;
    if (!wrapper || !visible(wrapper)) continue;
    const label = titled ? clean(el.textContent) : labelOf(el);
    if (label && label.length <= 90) found.push({ el: wrapper, label });
  }
  return found;
};

const byLabel = (root: ParentNode, wanted: string): HTMLElement | null => {
  const hit = fieldsIn(root).find((field) => startsWith(field.label, wanted));
  if (hit) return hit.el;
  // A group titled by a plain line of text (e.g. the tour editor's Destinations).
  for (const el of root.querySelectorAll<HTMLElement>('span, p')) {
    if (visible(el) && fold(el.textContent ?? '') === fold(wanted)) return el.parentElement ?? el;
  }
  return null;
};

const byHeading = (root: ParentNode, wanted: string, stop: Element | null) => {
  for (const el of root.querySelectorAll<HTMLElement>('h1, h2, h3, h4')) {
    if (visible(el) && startsWith(text(el), wanted)) return cardOf(el, stop);
  }
  return null;
};

const byButton = (root: ParentNode, wanted: string) => {
  for (const el of root.querySelectorAll<HTMLElement>('button, a')) if (visible(el) && startsWith(nameOf(el), wanted)) return el;
  return null;
};

/** Where a spot is on screen; null when it is not there right now. */
const locate = (spot: Spot, root: ParentNode, stop: Element | null): { el: HTMLElement; matched: string } | null => {
  let el: HTMLElement | null = null;
  let matched = '';
  if (spot.selector) el = first(spot.selector, spot.selector.startsWith('[data-guide=') ? document : root);
  else if (spot.heading) {
    el = byHeading(root, spot.heading, stop);
    matched = spot.heading;
  } else if (spot.label) {
    el = byLabel(root, spot.label);
    matched = spot.label;
  } else if (spot.button) {
    el = byButton(root, spot.button);
    matched = el ? nameOf(el) : '';
  }
  if (el && spot.card) el = cardOf(el, stop);
  return el ? { el, matched } : null;
};

// ------------------------------------------------------------------ building steps

const step = (element: HTMLElement | null, title: string, description: string): DriveStep =>
  element ? { element, popover: { title, description } } : { popover: { title, description } };

const tipsStep = (tips?: string[]) => (tips?.length ? [step(null, 'Good to know', `<ul>${tips.map((tip) => `<li>${tip}</li>`).join('')}</ul>`)] : []);

const spotSteps = (spots: Spot[] | undefined, root: ParentNode, stop: Element | null) =>
  (spots ?? []).flatMap((spot) => {
    if (!spot.selector && !spot.heading && !spot.label && !spot.button) return [step(null, spot.title ?? '', spot.text)];
    const hit = locate(spot, root, stop);
    return hit ? [step(hit.el, spot.title ?? hit.matched, spot.text)] : [];
  });

/** A note from a label → text map, matched on the start of the label. */
const noteFor = (notes: Record<string, string> | undefined, label: string) => {
  if (!notes) return undefined;
  const key = Object.keys(notes).find((wanted) => startsWith(label, wanted));
  return key ? notes[key] : undefined;
};

/** The filter bar: which filters it has, read from their labels. */
const toolbarStep = (): DriveStep[] => {
  const toolbar = first('[data-guide="toolbar"]');
  if (!toolbar || !toolbar.querySelector('input, select')) return [];
  const names = [...new Set(fieldsIn(toolbar).map((field) => field.label).filter(Boolean))];
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  const apply = [...toolbar.querySelectorAll('button')].some((b) => fold(nameOf(b)) === 'apply');
  const what = list ? `Narrow the list by ${esc(list.toLowerCase())}.` : 'Narrow down the list here.';
  return [step(toolbar, 'Search and filter', `${what}${apply ? ' Then press <b>Apply</b>.' : ''}`)];
};

/** The first item of a list and what its buttons do. */
const rowStep = (guide: PageGuide): DriveStep[] => {
  const main = document.querySelector('main');
  if (!main || guide.list === false) return [];
  const opener = [...main.querySelectorAll<HTMLElement>('button, a')].find(
    (el) => drawn(el) && !el.closest('[data-guide="page-header"], [data-guide="toolbar"]') && /^(edit|view|open)\b/i.test(nameOf(el))
  );
  if (!opener) return [];
  const row = opener.closest<HTMLElement>('tr') ?? cardOf(opener, main);
  // The buttons that sit together with the opener (the row's action group).
  let group: HTMLElement = opener.parentElement ?? row;
  while (group !== row && group.parentElement && group.querySelectorAll('button, a').length < 2) group = group.parentElement;
  const names = [...new Set([...group.querySelectorAll<HTMLElement>('button, a')].filter(drawn).map(nameOf))];
  const items = names
    .map((name) => ({ name, note: noteFor(guide.rows, name) ?? noteFor(ROW_ACTIONS, name) }))
    .filter((item): item is { name: string; note: string } => !!item.note && item.name.length <= 40);
  // On a wide table the buttons can sit past the edge of the screen: point at them so they scroll into view.
  const box = group.getBoundingClientRect();
  const target = box.left >= 0 && box.right <= window.innerWidth ? row : group;
  if (!items.length) return [step(target, 'Each item', 'Use the buttons on an item to open or change it.')];
  const list = items.map((item) => `<li><b>${esc(item.name)}</b> ${item.note}</li>`).join('');
  return [step(target, 'Each item', `Every item has its own buttons:<ul>${list}</ul>`)];
};

/** The page tour: header, buttons, page parts, filters, a list row, tips. */
const pageSteps = (key: string): DriveStep[] => {
  const guide = PAGE_GUIDES[key] ?? {};
  const main = document.querySelector('main') ?? document.body;
  const steps: DriveStep[] = [];

  const header = first('[data-guide="page-header"]');
  if (header) {
    const title = text(header.querySelector('h1')) || tourName(key);
    const own = text(header.querySelector('[data-guide="page-description"]'));
    const intro = [own && esc(own), guide.intro].filter(Boolean).join(' ');
    steps.push(step(header, title, intro || 'Here is what this page is for.'));
  } else {
    steps.push(step(null, guide.title ?? tourName(key), guide.intro ?? 'Here is what this page is for.'));
  }

  const early = (guide.steps ?? []).filter((spot) => !spot.late);
  steps.push(...spotSteps(early, main, main));

  const actions = first('[data-guide="page-actions"]');
  const buttons = actions ? [...actions.querySelectorAll<HTMLElement>('button')].filter((b) => visible(b) && text(b)) : [];
  const primary = buttons.at(-1);
  if (primary) {
    const label = text(primary);
    steps.push(step(primary, label, guide.actionText ?? `<b>${esc(label)}</b> opens a form. Nothing changes on the website until you save it.`));
  }
  const secondary = buttons.length > 1 ? buttons.at(-2) : undefined;
  if (secondary && guide.secondaryText) steps.push(step(secondary, text(secondary), guide.secondaryText));

  steps.push(...toolbarStep());
  steps.push(...spotSteps((guide.steps ?? []).filter((spot) => spot.late), main, main));
  steps.push(...rowStep(guide));
  steps.push(...tipsStep(guide.tips));
  return steps;
};

/** The title row of a form: the heading and what sits beside it, nothing taller. */
const titleRow = (panel: HTMLElement): HTMLElement | null => {
  const heading = first('h2, h3', panel);
  if (!heading) return null;
  let row: HTMLElement = heading;
  for (let node = heading.parentElement; node && node !== panel; node = node.parentElement) {
    if (node.getBoundingClientRect().height > 150) break;
    row = node;
  }
  return row;
};

/** A field's Status choices, read from its select. */
const statusNote = (field: HTMLElement) => {
  const select = field.querySelector('select');
  if (!select) return undefined;
  const choices = [...select.options].map((option) => clean(option.textContent)).filter((choice) => choice && !/^all\b/i.test(choice));
  if (!choices.length) return undefined;
  const list = choices.length > 1 ? `${choices.slice(0, -1).join(', ')} or ${choices.at(-1)}` : choices[0];
  const shown = choices.find((choice) => /^(published|approved)$/i.test(choice));
  return `Choose ${esc(list)}.${shown ? ` Only ${esc(shown)} items appear on the website.` : ''}`;
};

const MAX_FIELD_STEPS = 7;

/** The tour of the form open on screen: what it is, what it needs, how to save. */
const formSteps = (pageKey: string): DriveStep[] => {
  const panel = openFormPanel();
  if (!panel) return [];
  const guide = PAGE_GUIDES[pageKey]?.form ?? {};
  const steps: DriveStep[] = [];

  const heading = clean(first('h2, h3', panel)?.textContent);
  const intro = guide.intro ? `${guide.intro} ` : '';
  steps.push(step(titleRow(panel), heading && heading.length <= 70 ? heading : 'This form', `${intro}Fill it in, then save. Nothing changes on the website until you do.`));

  const required = [...panel.querySelectorAll<HTMLElement>('input[required], select[required], textarea[required]')].filter((el) => visible(el));
  const requiredNames = [...new Set(required.map((el) => (el.closest('label') ? labelOf(el.closest('label') as Element) : '')).filter(Boolean))];
  if (required.length && requiredNames.length) {
    const firstField = (required[0].closest('label') as HTMLElement | null) ?? required[0];
    const bold = requiredNames.map((name) => `<b>${esc(name)}</b>`);
    const list = bold.length > 1 ? `${bold.slice(0, -1).join(', ')} and ${bold.at(-1)}` : bold[0];
    steps.push(step(firstField, 'Required', `${list} ${requiredNames.length > 1 ? 'have' : 'has'} to be filled in before it will save.`));
  }

  // Fields worth a word, in the form's own order; the module's own notes first if there are many.
  type Candidate = { el: HTMLElement; label: string; note: string; own: boolean; order: number };
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  let pickerNoted = false;
  fieldsIn(panel).forEach((field, order) => {
    const own = noteFor(guide.fields, field.label);
    let note = own ?? noteFor(FIELD_NOTES, field.label);
    if (!note && fold(field.label) === 'status') note = statusNote(field.el);
    if (!note && !pickerNoted && byButton(field.el, 'Choose from library')) {
      note = 'Pick a photo from the Media Library, upload a new one there, or paste a link.';
      pickerNoted = true;
    }
    if (!note || seen.has(fold(field.label))) return;
    seen.add(fold(field.label));
    candidates.push({ el: field.el, label: field.label, note, own: !!own, order });
  });
  const kept = [...candidates.filter((c) => c.own), ...candidates.filter((c) => !c.own)].slice(0, MAX_FIELD_STEPS).sort((a, b) => a.order - b.order);
  for (const field of kept) steps.push(step(field.el, field.label, field.note));

  steps.push(...spotSteps(guide.steps, panel, panel));

  const save =
    first('button[type="submit"]', panel) ??
    [...panel.querySelectorAll<HTMLElement>('button')].reverse().find((b) => visible(b) && /^(save|create|add|update|send|upload|invite)\b/i.test(text(b))) ??
    null;
  if (save && text(save)) {
    const cancel = [...panel.querySelectorAll('button')].some((b) => fold(text(b)) === 'cancel');
    steps.push(step(save, text(save), `Saves it.${cancel ? ' <b>Cancel</b> closes the form without saving.' : ''}`));
  }

  steps.push(...tipsStep(guide.tips));
  return steps;
};

const welcomeSteps = (): DriveStep[] => spotSteps(WELCOME_STEPS, document, null);

// ------------------------------------------------------------------ running

let active: ReturnType<typeof driver> | null = null;

/** Wait for the page to draw what the tour points at (data loads after the page opens). */
const settle = async (key: string) => {
  if (key.endsWith(FORM_SUFFIX)) return;
  const wanted = key === WELCOME_KEY ? '[data-guide="profile"]' : '[data-guide="page-header"], main section, main form, main h2';
  const until = Date.now() + 4000;
  while (Date.now() < until && !first(wanted)) await new Promise((r) => setTimeout(r, 120));
  if (key === WELCOME_KEY) return;
  // Pages draw their header first and their data after; wait while one still says "Loading …".
  const loading = () => /^Loading\b[^\n]*(\.\.\.|…)\s*$/m.test(document.querySelector<HTMLElement>('main')?.innerText ?? '');
  const dataUntil = Date.now() + 3500;
  while (Date.now() < dataUntil && loading()) await new Promise((r) => setTimeout(r, 120));
  // A list usually arrives a moment after its page; give it a short chance.
  if (first('[data-guide="toolbar"]')) {
    const listUntil = Date.now() + 1500;
    while (Date.now() < listUntil && !first('main table, main article')) await new Promise((r) => setTimeout(r, 120));
  }
};

/**
 * While a tour runs, Esc belongs to the tour. Some CMS forms also close on
 * Esc, which would throw away what was typed; this catches the key first
 * (driver.js still closes the tour on the key's release).
 */
const holdEscape = (event: KeyboardEvent) => {
  if (event.key === 'Escape') event.stopImmediatePropagation();
};

/**
 * Start a tour; false when there was nothing to show. `onFinish(done)` is
 * called when it closes: `done` is true when the person reached the last step.
 */
export const runTour = async (key: string, onFinish: (done: boolean) => void): Promise<boolean> => {
  active?.destroy();
  await settle(key);
  const built = key === WELCOME_KEY ? welcomeSteps() : key.endsWith(FORM_SUFFIX) ? formSteps(key.slice(0, -FORM_SUFFIX.length)) : pageSteps(key);
  // driver.js copies the steps and has not moved its own step number yet when it draws a
  // card, so each step carries its number and onHighlightStarted follows the one shown.
  const steps = built.map((s, index) => ({ ...s, data: { index } }));
  if (!steps.length) return false;

  const name = tourName(key);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let reachedEnd = steps.length === 1;
  let current = 0;
  let shownPct = 0;
  let closing = false;

  const tour = driver({
    steps,
    animate: !reduceMotion,
    // A slower, eased glide between steps so the highlight travels rather than jumps.
    duration: 560,
    smoothScroll: !reduceMotion,
    allowClose: true,
    overlayColor: '#0c1510',
    overlayOpacity: 0.58,
    stagePadding: 6,
    stageRadius: 12,
    popoverOffset: 14,
    popoverClass: 'gf-tour',
    showProgress: true,
    progressText: '{{current}} of {{total}}',
    nextBtnText: 'Next',
    prevBtnText: 'Back',
    doneBtnText: 'Finish',
    closeBtnLabel: 'Close the tour',
    overlayClickBehavior: 'none',
    disableActiveInteraction: true,
    onHighlightStarted: (_element, shown) => {
      const index = shown.data?.index;
      if (typeof index === 'number') current = index;
    },
    onPopoverRender: (popover: PopoverDOM) => {
      const index = current;
      if (index === steps.length - 1) {
        reachedEnd = true;
        popover.nextButton.classList.add('gf-tour-finish');
      }
      // A thin gold bar that grows from where it was to where you are, and the tour's name.
      const pct = Math.round(((index + 1) / steps.length) * 100);
      const bar = document.createElement('div');
      bar.className = 'gf-tour-bar';
      const fill = document.createElement('span');
      fill.style.width = `${shownPct}%`;
      bar.append(fill);
      requestAnimationFrame(() => requestAnimationFrame(() => (fill.style.width = `${pct}%`)));
      shownPct = pct;
      const eyebrow = document.createElement('p');
      eyebrow.className = 'gf-tour-eyebrow';
      eyebrow.textContent = name;
      popover.wrapper.prepend(bar);
      popover.title.before(eyebrow);
    },
    // Fade out instead of vanishing: Finish, the close button and Esc all come here first.
    onDestroyStarted: () => {
      if (closing) return;
      closing = true;
      document.body.classList.add('gf-tour-closing');
      window.setTimeout(() => tour.destroy(), reduceMotion ? 0 : 260);
    },
    onDestroyed: () => {
      document.body.classList.remove('gf-tour-closing');
      window.removeEventListener('keydown', holdEscape, true);
      if (active === tour) active = null;
      onFinish(reachedEnd);
    }
  });
  active = tour;
  window.addEventListener('keydown', holdEscape, true);
  tour.drive();
  return true;
};

export const stopTour = () => active?.destroy();
