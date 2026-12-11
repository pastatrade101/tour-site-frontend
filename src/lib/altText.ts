/** Photo descriptions (alt text): filling empty ones and replacing words, for the SEO images screen. */
export const ALT_MAX = 300;

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, ALT_MAX);

/** Text from a pattern such as "%caption%, %name%", or null when the photo lacks a part the pattern needs. */
export const fillAlt = (pattern: string, photo: { caption: string; owner: string }): string | null => {
  const parts: Record<string, string> = { '%caption%': photo.caption.trim(), '%name%': photo.owner.trim() };
  if (Object.entries(parts).some(([token, value]) => pattern.includes(token) && !value)) return null;
  return tidy(pattern.replace(/%caption%|%name%/g, (token) => parts[token])) || null;
};

/** The text with every match replaced, or null when nothing changes or nothing would be left. Capital letters do not matter. */
export const replaceAlt = (text: string, find: string, replacement: string): string | null => {
  if (!find.trim()) return null;
  const literal = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const next = tidy(text.replace(new RegExp(literal, 'gi'), () => replacement));
  return next && next !== text.trim() ? next : null;
};

/** True when the text is only the page name, or ends in a number such as "Arusha Lodge — photo 8": it says nothing about the photo. */
export const isPlaceholderAlt = (alt: string, owner: string): boolean => {
  const text = alt.trim();
  return Boolean(text) && (text.toLowerCase() === owner.trim().toLowerCase() || /(^|[\s—–-])(photo|image|picture|img)\s*#?\d+$/i.test(text));
};
