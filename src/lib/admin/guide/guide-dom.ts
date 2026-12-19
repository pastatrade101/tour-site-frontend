/**
 * Small screen helpers shared by the Guide button (always loaded) and the
 * tour runner (loaded when a tour starts). No driver.js here.
 */

/** On screen and not tucked away (a closed phone menu sits left of the screen). */
export const visible = (el: Element | null | undefined): el is HTMLElement => {
  if (!(el instanceof HTMLElement)) return false;
  const box = el.getBoundingClientRect();
  if (box.width < 2 || box.height < 2) return false;
  if (box.right <= 0 || box.left >= window.innerWidth) return false;
  return getComputedStyle(el).visibility !== 'hidden';
};

/**
 * The pop-up form open on top of the page, if any. Every CMS form opens in a
 * full-screen layer (`fixed inset-0`) holding a panel with the fields; layers
 * without fields (confirm boxes, the phone menu's backdrop) are not forms.
 */
export const openFormPanel = (): HTMLElement | null => {
  const layers = [...document.querySelectorAll<HTMLElement>('div.fixed.inset-0')].filter(
    (layer) => visible(layer) && !layer.closest('.driver-popover') && layer.querySelector('input:not([type="hidden"]), select, textarea')
  );
  const top = layers.at(-1);
  if (!top) return null;
  const panel = top.querySelector<HTMLElement>('form') ?? [...top.children].find((child): child is HTMLElement => visible(child)) ?? top;
  return visible(panel) ? panel : top;
};
