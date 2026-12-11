/** Small CSV reader and writer (RFC 4180): quoted cells may hold commas, quotes and line breaks. */
export const parseCsv = (text: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^﻿/, '');
  // Excel in many languages saves with semicolons.
  const head = source.slice(0, source.search(/[\r\n]|$/));
  const separator = (head.match(/;/g)?.length ?? 0) > (head.match(/,/g)?.length ?? 0) ? ';' : ',';
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i += 1; } else if (char === '"') quoted = false; else cell += char;
    } else if (char === '"' && !cell) quoted = true;
    else if (char === separator) { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((item) => item.some((value) => value.trim()));
};

/** The text of a CSV file. Excel on Windows saves an ordinary CSV in its own older encoding, not UTF-8. */
export const readCsvFile = async (file: Blob): Promise<string> => {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
};

/** A cell starting with = + - @ would run as a formula in Excel; a leading ' keeps it as text. */
const safe = (value: unknown): string => {
  const text = value === null || value === undefined ? '' : String(value);
  const guarded = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n;]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
};
export const toCsv = (rows: unknown[][]): string => `﻿${rows.map((row) => row.map(safe).join(',')).join('\r\n')}`;
/** Undoes the guard above when our own file comes back. */
export const fromCell = (value: string | undefined): string => (value ?? '').replace(/^'(?=[=+\-@\t\r])/, '').trim();

export const csvRecords = (text: string): Array<Record<string, string>> => {
  const [head, ...rows] = parseCsv(text);
  const keys = (head ?? []).map((key) => key.trim().toLowerCase().replace(/\s+/g, '_'));
  return rows.map((row) => Object.fromEntries(keys.map((key, index) => [key, fromCell(row[index])])));
};

export const downloadCsv = (name: string, rows: unknown[][]) => {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
