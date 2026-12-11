/**
 * Automatic links: the first use of a phrase in page text becomes a link while
 * the page is drawn. The stored text is never changed, so switching this off
 * takes every one of these links away again.
 */
import { localizeUrl } from './i18n';

export type AutoLinkRule = { phrase: string; href: string; max_per_page: number };
/** Shared by every text block on one page, so "once a page" really means once. */
export type AutoLinker = { rules: AutoLinkRule[]; path: string; locale: string; used: Map<string, Map<symbol, number>> };
export const AUTO_LINKS = Symbol('auto-links');

const escapeText = (value: string) => value.replace(/&(?!#?[a-z0-9]+;)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const trimPath = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') : path);
/** Never inside another link, and never inside a heading. */
const SKIP = new Set(['a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

const addLink = (html: string, rule: AutoLinkRule, href: string, max: number): { html: string; count: number } => {
  const phrase = escapeText(rule.phrase.trim());
  if (!phrase || !html.toLowerCase().includes(phrase.toLowerCase())) return { html, count: 0 };
  // The character before is captured instead of a lookbehind, which older
  // Safari versions cannot read.
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])(${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')})(?![\\p{L}\\p{N}])`, 'giu');
  const outside = /^https:/i.test(href);
  const open = `<a href="${escapeAttr(href)}"${outside ? ' target="_blank" rel="noopener noreferrer"' : ''}>`;
  let count = 0;
  let depth = 0;
  const out = html.split(/(<[^>]+>)/).map((part) => {
    if (part.startsWith('<')) {
      const tag = /^<(\/?)([a-z0-9]+)/i.exec(part);
      if (tag && SKIP.has(tag[2].toLowerCase())) depth = Math.max(0, depth + (tag[1] ? -1 : 1));
      return part;
    }
    if (depth || count >= max) return part;
    return part.replace(pattern, (match: string, before: string, text: string, offset: number, whole: string) => {
      // "amp" in "&amp;" is not a word on the page.
      if (count >= max || (before === '&' && whole[offset + match.length] === ';')) return match;
      count += 1;
      return `${before}${open}${text}</a>`;
    });
  }).join('');
  return { html: out, count };
};

/** Takes sanitised HTML and returns it with links. `owner` is the text block asking, so it can ask again. */
export const linkPhrases = (html: string, linker: AutoLinker, owner: symbol): string => {
  for (const claims of linker.used.values()) claims.delete(owner);
  let result = html;
  // Longest first: "Ngorongoro Crater" wins over "Ngorongoro".
  const rules = [...linker.rules].sort((a, b) => b.phrase.length - a.phrase.length);
  for (const rule of rules) {
    const own = rule.href.startsWith('/');
    if (own && trimPath(rule.href.split(/[?#]/)[0]) === trimPath(linker.path)) continue;
    const href = own ? localizeUrl(rule.href, linker.locale) : rule.href;
    // An editor already linked this address here.
    if (result.includes(`href="${escapeAttr(rule.href)}"`) || result.includes(`href="${escapeAttr(href)}"`)) continue;
    const key = rule.phrase.toLowerCase();
    const claims = linker.used.get(key) ?? new Map<symbol, number>();
    const left = rule.max_per_page - [...claims.values()].reduce((sum, value) => sum + value, 0);
    if (left <= 0) continue;
    const next = addLink(result, rule, href, left);
    if (!next.count) continue;
    result = next.html;
    claims.set(owner, next.count);
    linker.used.set(key, claims);
  }
  return result;
};

/** For text written before the editor existed: escaped, with line breaks left as they are. */
export const plainToHtml = (text: string): string => escapeText(text);
