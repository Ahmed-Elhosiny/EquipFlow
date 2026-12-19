import { Block, Segment, normalizeSectionMarkers, parseDocument } from '../core/markdown';

/**
 * Whether the passage on screen is the passage the citation points at, word for word.
 *
 * The answer panel claims "Quoted from the manual", which is a statement about provenance and can
 * be checked: the words shown have to be the words in the passage. The panel used to claim it while
 * the badge beside it judged the passage's relevance, so the two said different things about one
 * source. Relevance is not measurable from this score, so the panel now claims only what it can
 * back, and this is the check that backs it.
 *
 * The comparison is over words, not characters: the renderer turns the passage's markdown into
 * blocks, and markup disappearing is not a change to the quote. A block the renderer drops, or
 * reorders, is.
 */

export const QUOTED_LABEL = 'Quoted from the manual';

export const NOT_VERBATIM_LABEL = 'Check this against the page';

/** Every word the renderer will put on screen for a passage, in the order it appears. */
export function renderedWords(passage: string | null | undefined): string[] {
  if (!passage) {
    return [];
  }

  const parts: string[] = [];
  for (const block of parseDocument(passage)) {
    collect(block, parts);
  }

  return wordsOf(parts.join(' '));
}

/**
 * Every word in the passage itself. Section markers are rewritten the same way the renderer
 * rewrites them, so the marker's own word does not count as missing text.
 */
export function sourceWords(passage: string | null | undefined): string[] {
  return passage ? wordsOf(normalizeSectionMarkers(passage)) : [];
}

/** True when the rendered passage carries exactly the words of the source passage. */
export function isVerbatimQuote(passage: string | null | undefined): boolean {
  const rendered = renderedWords(passage);
  const source = sourceWords(passage);
  if (source.length === 0) {
    return false;
  }

  return rendered.length === source.length && rendered.every((word, index) => word === source[index]);
}

export function quoteBadgeClass(isVerbatim: boolean): string {
  return isVerbatim
    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
    : 'border-slate-700 bg-slate-800/60 text-slate-300';
}

function collect(block: Block, parts: string[]): void {
  for (const segment of block.segments ?? []) {
    parts.push(segment.text);
  }

  for (const item of block.items ?? []) {
    parts.push(textOf(item));
  }

  for (const cell of block.header ?? []) {
    parts.push(textOf(cell));
  }

  for (const row of block.rows ?? []) {
    for (const cell of row) {
      parts.push(textOf(cell));
    }
  }

  if (block.code) {
    parts.push(block.code);
  }
}

function textOf(segments: Segment[]): string {
  return segments.map((segment) => segment.text).join(' ');
}

function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}
