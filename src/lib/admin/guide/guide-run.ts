/**
 * Runs a CMS guided tour with driver.js. Loaded only when a tour starts, so
 * the CMS does not carry driver.js (or its styles) until someone asks for it.
 *
 * Steps are resolved against the page as it is now: a part that is missing
 * (no permission, nothing loaded yet, hidden on a phone) is left out rather
 * than pointed at, so a tour never highlights empty space.
 */
import { driver, type DriveStep, type PopoverDOM } from 'driver.js';
import 'driver.js/dist/driver.css';
import './guide.css';
import { PAGE_GUIDES, WELCOME_KEY, WELCOME_STEPS, tourName, type GuideStep } from './guide-data';

const esc = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/** On screen and not tucked away (a closed phone menu sits left of the screen). */
const visible = (el: Element | null): el is HTMLElement => {
  if (!(el instanceof HTMLElement)) return false;
  const box = el.getBoundingClientRect();
  if (box.width < 2 || box.height < 2) return false;
  if (box.right <= 0 || box.left >= window.innerWidth) return false;
  return getComputedStyle(el).visibility !== 'hidden';
};

const first = (selector: string): HTMLElement | null => {
  if (!selector) return null;
  for (const el of document.querySelectorAll(selector)) if (visible(el)) return el;
  return null;
};

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

const step = (element: HTMLElement | null, title: string, description: string): DriveStep =>
  element ? { element, popover: { title, description } } : { popover: { title, description } };

const tipsHtml = (tips: string[]) => `<ul>${tips.map((tip) => `<li>${tip}</li>`).join('')}</ul>`;

/** The page tour: header, extra parts, main action, search, list, tips. */
const pageSteps = (key: string): DriveStep[] => {
  const guide = PAGE_GUIDES[key] ?? {};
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

  for (const part of guide.steps ?? []) {
    const el = first(part.selector);
    if (el) steps.push(step(el, part.title, part.text));
  }

  const actions = first('[data-guide="page-actions"]');
  const buttons = actions ? [...actions.querySelectorAll('button')].filter((b) => visible(b)) : [];
  const main = buttons.at(-1) ?? null;
  if (main && text(main)) {
    const label = text(main);
    steps.push(step(main, label, guide.actionText ?? `The main action on this page. <b>${esc(label)}</b> opens a form; nothing changes until you save it.`));
  }

  const toolbar = first('[data-guide="toolbar"]');
  if (toolbar && toolbar.querySelector('input, select')) {
    steps.push(step(toolbar, 'Search and filter', 'Narrow down what you see with the search box and filters here.'));
  }

  const table = first('main table');
  if (table) steps.push(step(table, 'Your list', 'Everything saved here, one row each. Use the buttons on a row to open or edit it.'));

  if (guide.tips?.length) steps.push(step(null, 'Good to know', tipsHtml(guide.tips)));
  return steps;
};

const welcomeSteps = (): DriveStep[] =>
  WELCOME_STEPS.flatMap((part: GuideStep | { selector: ''; title: string; text: string }) => {
    if (!part.selector) return [step(null, part.title, part.text)];
    const el = first(part.selector);
    return el ? [step(el, part.title, part.text)] : [];
  });

let active: ReturnType<typeof driver> | null = null;

/** Wait for the page to draw what the tour points at (data loads after the page opens). */
const settle = async (key: string) => {
  const wanted = key === WELCOME_KEY ? '[data-guide="profile"]' : '[data-guide="page-header"], main section, main form';
  const until = Date.now() + 4000;
  while (Date.now() < until && !first(wanted)) await new Promise((r) => setTimeout(r, 120));
  // A list usually arrives a moment after its page; give it a short chance.
  if (key !== WELCOME_KEY && first('[data-guide="toolbar"]')) {
    const listUntil = Date.now() + 1500;
    while (Date.now() < listUntil && !first('main table')) await new Promise((r) => setTimeout(r, 120));
  }
};

/**
 * Start a tour; false when there was nothing to show. `onFinish(done)` is
 * called when it closes: `done` is true when the person reached the last step.
 */
export const runTour = async (key: string, onFinish: (done: boolean) => void): Promise<boolean> => {
  active?.destroy();
  await settle(key);
  const steps = (key === WELCOME_KEY ? welcomeSteps() : pageSteps(key)).map((s, index) => ({ ...s, data: { index } }));
  if (!steps.length) return false;
  const name = tourName(key);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let reachedEnd = steps.length === 1;
  // driver.js has not moved its own step number yet when it draws the card (and it copies the
  // steps), so each step carries its number and the hook below follows the step being shown.
  let current = 0;

  const tour = driver({
    steps,
    animate: !reduceMotion,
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
      // A thin gold bar for how far through the tour you are, and the tour's name above the title.
      const bar = document.createElement('div');
      bar.className = 'gf-tour-bar';
      bar.innerHTML = `<span style="width:${Math.round(((index + 1) / steps.length) * 100)}%"></span>`;
      const eyebrow = document.createElement('p');
      eyebrow.className = 'gf-tour-eyebrow';
      eyebrow.textContent = name;
      popover.wrapper.prepend(bar);
      popover.title.before(eyebrow);
    },
    onDestroyed: () => {
      if (active === tour) active = null;
      onFinish(reachedEnd);
    }
  });
  active = tour;
  tour.drive();
  return true;
};

export const stopTour = () => active?.destroy();
