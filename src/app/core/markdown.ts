/**
 * A deliberately small markdown renderer for retrieved corpus chunks.
 * It produces typed blocks so templates can render them without innerHTML,
 * which keeps document text out of the DOM's HTML parser entirely.
 */

export interface Segment {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

export type BlockKind = 'heading' | 'paragraph' | 'bullets' | 'ordered' | 'table' | 'code';

/**
 * One rendered block. Fields are optional per kind so templates can read them
 * without relying on discriminated-union narrowing.
 */
export interface Block {
  kind: BlockKind;
  level?: number;
  segments?: Segment[];
  items?: Segment[][];
  header?: Segment[][];
  rows?: Segment[][][];
  code?: string;
}

const INLINE_PATTERN = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|_[^_]+_)/g;

export function parseInline(text: string): Segment[] {
  const segments: Segment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  INLINE_PATTERN.lastIndex = 0;

  while ((match = INLINE_PATTERN.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index) });
    }

    const token = match[0];
    if (token.startsWith('**')) {
      segments.push({ text: token.slice(2, -2), bold: true });
    } else if (token.startsWith('`')) {
      segments.push({ text: token.slice(1, -1), code: true });
    } else {
      segments.push({ text: token.slice(1, -1), italic: true });
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ text }];
}

function isTableRow(line: string): boolean {
  return /^\s*\|.*\|\s*$/.test(line);
}

function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isSeparatorRow(cells: string[]): boolean {
  return cells.every((cell) => cell === '' || /^:?-{2,}:?$/.test(cell));
}

const SECTION_MARKER = /\[Section:\s*([^\]]+)\]/gi;

export function normalizeSectionMarkers(raw: string): string {
  return raw.replace(SECTION_MARKER, (_match, name: string) => {
    const section = (name ?? '').trim();
    return section.length > 0 ? `\n## ${section}\n` : '';
  });
}

export function parseDocument(raw: string): Block[] {
  return parseBlocks(normalizeSectionMarkers(raw ?? ''));
}

export function parseBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      index++;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const code: string[] = [];
      index++;
      while (index < lines.length && !lines[index].trim().startsWith('```')) {
        code.push(lines[index]);
        index++;
      }
      index++;
      blocks.push({ kind: 'code', code: code.join('\n') });
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      blocks.push({ kind: 'heading', level: heading[1].length, segments: parseInline(heading[2].trim()) });
      index++;
      continue;
    }

    if (isTableRow(trimmed)) {
      const rawRows: string[][] = [];
      while (index < lines.length && isTableRow(lines[index])) {
        rawRows.push(tableCells(lines[index]));
        index++;
      }

      const rows = rawRows.filter((cells) => !isSeparatorRow(cells));
      if (rows.length > 0) {
        const [header, ...body] = rows;
        blocks.push({
          kind: 'table',
          header: header.map(parseInline),
          rows: body.map((cells) => cells.map(parseInline))
        });
      }
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: Segment[][] = [];
      while (index < lines.length && /^[-*+]\s+/.test(lines[index].trim())) {
        items.push(parseInline(lines[index].trim().replace(/^[-*+]\s+/, '')));
        index++;
      }
      blocks.push({ kind: 'bullets', items });
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: Segment[][] = [];
      while (index < lines.length && /^\d+[.)]\s+/.test(lines[index].trim())) {
        items.push(parseInline(lines[index].trim().replace(/^\d+[.)]\s+/, '')));
        index++;
      }
      blocks.push({ kind: 'ordered', items });
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length) {
      const current = lines[index].trim();
      if (
        current.length === 0 ||
        current.startsWith('#') ||
        current.startsWith('```') ||
        isTableRow(current) ||
        /^[-*+]\s+/.test(current) ||
        /^\d+[.)]\s+/.test(current)
      ) {
        break;
      }
      paragraph.push(current);
      index++;
    }

    if (paragraph.length > 0) {
      blocks.push({ kind: 'paragraph', segments: parseInline(paragraph.join(' ')) });
      continue;
    }

    // Consume malformed block-looking lines so the parser always makes progress.
    blocks.push({ kind: 'paragraph', segments: parseInline(trimmed) });
    index++;
  }

  return blocks;
}
