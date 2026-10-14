// src/data/markdown-tables.ts
// Parse pipe tables out of Markdown. One table becomes one dataset sheet.

export type MarkdownTable = { name: string; headers: string[]; rows: string[][] };

function isSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c.trim()));
}

function splitRow(line: string): string[] {
  let content = line.trim();
  if (content.startsWith('|')) content = content.slice(1);
  if (content.endsWith('|')) content = content.slice(0, -1);
  const cells: string[] = [];
  let current = '';
  let escaped = false;
  for (const ch of content) {
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '|') {
      cells.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current);
  return cells;
}

/** Strip bold, italic, inline code, links and strikethrough from a cell. */
function cleanCell(cell: string): string {
  return cell
    .trim()
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1');
}

export function parseMarkdownTables(markdown: string): MarkdownTable[] {
  const lines = markdown.split(/\r?\n/);
  const tables: MarkdownTable[] = [];
  let index = 0;
  let inFence = false;

  while (index < lines.length) {
    const line = lines[index] ?? '';
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      index++;
      continue;
    }
    if (inFence || !/^\s*\|/.test(line)) {
      index++;
      continue;
    }

    const headers = splitRow(line).map(cleanCell);
    if (headers.length === 0 || headers.every((h) => h === '')) {
      index++;
      continue;
    }

    const separator = lines[index + 1] ?? '';
    if (!isSeparatorRow(splitRow(separator))) {
      index++;
      continue;
    }
    index += 2;

    const rows: string[][] = [];
    while (index < lines.length) {
      const row = lines[index] ?? '';
      if (/^\s*```/.test(row) || !/^\s*\|/.test(row)) break;
      const cells = splitRow(row).map(cleanCell);
      if (cells.length === headers.length && cells.some((c) => c !== '')) {
        rows.push(cells);
      }
      index++;
    }

    tables.push({ name: `Table ${tables.length + 1}`, headers, rows });
  }

  return tables;
}

export type MarkdownDocument = {
  description: string;
  tables: MarkdownTable[];
};

/** Remove code fences and pipe-table blocks, keeping the prose as a description. */
function stripTables(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const kept: string[] = [];
  let inFence = false;
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      index++;
      continue;
    }
    if (inFence) {
      index++;
      continue;
    }
    if (/^\s*\|/.test(line)) {
      const next = lines[index + 1] ?? '';
      if (isSeparatorRow(splitRow(next))) {
        index += 2;
        while (index < lines.length && /^\s*\|/.test(lines[index] ?? '')) index++;
        continue;
      }
    }
    kept.push(line);
    index++;
  }

  return kept.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** Split a Markdown document into its prose description and its pipe tables. */
export function parseMarkdownDocument(markdown: string): MarkdownDocument {
  return {
    description: stripTables(markdown).trim(),
    tables: parseMarkdownTables(markdown),
  };
}
