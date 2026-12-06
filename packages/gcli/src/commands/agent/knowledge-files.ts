/**
 * Files -> knowledge items (plan 52 S3, `gcli agent:knowledge:push`).
 * Pure: the command reads the files and hands their text here.
 *
 * - Markdown: one item per section (a heading and the text under it, up to
 *   heading level 3). The title is "<file> › <heading path>", so the same
 *   file pushed again matches its items by title and only changed sections
 *   are re-embedded.
 * - JSON: an array of { title, text } (or { items: [...] }; `name` /
 *   `content` / `body` also read) - as the dashboard's import.
 * - CSV: a header row with `title` and `text` (or `content`) columns - as
 *   the dashboard's import.
 * - Anything else (txt): one item per file.
 * Long sections are split at paragraphs into "(part n)" items; titles are
 * kept unique.
 */
export const ITEM_TEXT_MAX = 8_000;
export const ITEM_TITLE_MAX = 200;

export interface KnowledgeFileItem {
  title: string;
  text: string;
}

const clip = (title: string) =>
  title.length > ITEM_TITLE_MAX
    ? `${title.slice(0, ITEM_TITLE_MAX - 1).trimEnd()}…`
    : title;

const isTableRow = (line: string) => /^\s*\|/.test(line);

/** An aligned markdown table row without its padding (`| a      |` ->
    `| a |`, `|-------|` -> `| --- |`) - the same table, a fraction of the text. */
export function compactTableRow(line: string): string {
  if (!isTableRow(line)) return line;
  return line
    .trim()
    .replace(/\|\s*:?-{3,}:?\s*(?=\|)/g, '| --- ')
    .replace(/[ \t]{2,}/g, ' ');
}

/** Pieces of at most `max`: at line ends (a table is cut between rows, and
    each later piece repeats its header), hard only inside a single line
    longer than `max`. */
function pieces(paragraph: string, max: number): string[] {
  if (paragraph.length <= max) return [paragraph];
  const lines = paragraph.split('\n');
  // a table (header + separator row, then only rows) anywhere in it
  const at = lines.findIndex(
    (l, i) => isTableRow(l) && /^\|\s*:?---/.test(lines[i + 1] ?? ''),
  );
  const header =
    at >= 0 && lines.slice(at).every(isTableRow)
      ? `${lines[at]}\n${lines[at + 1]}`
      : '';
  const out: string[] = [];
  let current = '';
  lines.forEach((line, index) => {
    const repeat = header && index > at + 1 ? header : '';
    const chunks =
      line.length > max
        ? (line.match(new RegExp(`[\\s\\S]{1,${max}}`, 'g')) ?? [])
        : [line];
    for (const chunk of chunks) {
      const next = current ? `${current}\n${chunk}` : chunk;
      if (next.length > max && current) {
        out.push(current);
        current = repeat ? `${repeat}\n${chunk}` : chunk;
      } else {
        current = next;
      }
    }
  });
  if (current) out.push(current);
  return out;
}

/** Splits text over ITEM_TEXT_MAX into parts: paragraphs packed together,
    a paragraph too long by itself cut at line ends. */
export function splitLongText(text: string, max = ITEM_TEXT_MAX): string[] {
  if (text.length <= max) return [text];
  const parts: string[] = [];
  let current = '';
  for (const paragraph of text.split(/\n\s*\n/)) {
    for (const piece of pieces(paragraph, max)) {
      const next = current ? `${current}\n\n${piece}` : piece;
      if (next.length > max && current) {
        parts.push(current);
        current = piece;
      } else {
        current = next;
      }
    }
  }
  if (current) parts.push(current);
  return parts;
}

function markdownSections(content: string): { path: string[]; text: string }[] {
  const sections: { path: string[]; text: string }[] = [];
  const path: string[] = [];
  let lines: string[] = [];
  let inFence = false;
  let body = false;
  const flush = () => {
    const text = lines.join('\n').trim();
    // a heading with nothing under it is not an item of its own
    if (text && body) sections.push({ path: [...path], text });
    lines = [];
    body = false;
  };
  for (const raw of content.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(raw)) inFence = !inFence;
    const line = inFence ? raw : compactTableRow(raw);
    const heading = inFence ? null : /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      flush();
      const level = heading[1].length;
      path.splice(level - 1);
      while (path.length < level - 1) path.push('');
      path[level - 1] = heading[2].trim();
      lines.push(line);
    } else {
      if (line.trim()) body = true;
      lines.push(line);
    }
  }
  flush();
  return sections;
}

function jsonRows(name: string, content: string): Record<string, unknown>[] {
  const data = JSON.parse(content) as unknown;
  const list = Array.isArray(data)
    ? data
    : (data as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) {
    throw new Error(
      `${name}: a JSON file must hold an array of { title, text }`,
    );
  }
  return list.map((row) => ({
    title: row?.title ?? row?.name ?? '',
    text: row?.text ?? row?.content ?? row?.body ?? '',
  }));
}

/** Minimal CSV: quoted fields with "" escapes, commas and newlines in quotes. */
export function csvRows(
  name: string,
  content: string,
): Record<string, unknown>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (quoted) {
      if (ch === '"' && content[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && content[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((c) => c.trim()));
  const cols = (header ?? []).map((h) => h.trim().toLowerCase());
  const t = cols.indexOf('title');
  const x = cols.findIndex((c) => c === 'text' || c === 'content');
  if (x < 0)
    throw new Error(`${name}: the CSV needs a header row with a "text" column`);
  return body.map((r) => ({
    title: t >= 0 ? (r[t] ?? '') : '',
    text: r[x] ?? '',
  }));
}

function rowsToItems(
  name: string,
  rows: Record<string, unknown>[],
): KnowledgeFileItem[] {
  return rows
    .map((r) => ({
      title: String(r.title ?? '').trim(),
      text: String(r.text ?? '').trim(),
    }))
    .filter((r) => r.text)
    .flatMap((r) => {
      const base = clip(r.title || r.text.split('\n')[0].slice(0, 80));
      const parts = splitLongText(r.text);
      return parts.map((text, i) => ({
        title: clip(parts.length > 1 ? `${base} (part ${i + 1})` : base),
        text,
      }));
    });
}

/** The items of one file; `name` is its path as shown in titles. */
export function fileToItems(
  name: string,
  content: string,
): KnowledgeFileItem[] {
  const lower = name.toLowerCase();
  if (lower.endsWith('.json'))
    return rowsToItems(name, jsonRows(name, content));
  if (lower.endsWith('.csv')) return rowsToItems(name, csvRows(name, content));
  const sections = /\.(md|markdown|mdx)$/.test(lower)
    ? markdownSections(content)
    : [{ path: [], text: content.trim() }].filter((s) => s.text);
  const items: KnowledgeFileItem[] = [];
  for (const section of sections) {
    // the document title (H1) names the intro only; sections below it are
    // "<file> › H2 › H3" - shorter titles, still unique within the file
    const path = section.path.length > 1 ? section.path.slice(1) : section.path;
    const base = [name, ...path.filter(Boolean)].join(' › ');
    const parts = splitLongText(section.text);
    parts.forEach((text, i) =>
      items.push({
        title: clip(parts.length > 1 ? `${base} (part ${i + 1})` : base),
        text,
      }),
    );
  }
  return items;
}

/** Makes titles unique ("…", "… (2)") - a sync matches items by title. */
export function uniqueTitles(items: KnowledgeFileItem[]): KnowledgeFileItem[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const n = (seen.get(item.title) ?? 0) + 1;
    seen.set(item.title, n);
    return n === 1 ? item : { ...item, title: clip(`${item.title} (${n})`) };
  });
}
