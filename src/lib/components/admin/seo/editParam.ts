/** The record a link from the SEO dashboard asks to open, e.g. /admin/destinations?edit=<slug>. */
export const editParam = (): string => (typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('edit') ?? '');
