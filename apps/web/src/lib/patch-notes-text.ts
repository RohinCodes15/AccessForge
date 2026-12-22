// The text side of the patch notes, apart from the file reading in patch-notes.ts, so the browser
// can use it too.

export type InlineToken =
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "strong"; readonly value: string }
  | { readonly kind: "code"; readonly value: string };

export type PatchNotesSection = {
  readonly heading: string;
  readonly items: readonly string[];
  readonly paragraphs: readonly string[];
};

const INLINE_PATTERN = /(\*\*[^*]+\*\*|`[^`]+`)/g;

export function parseInlineTokens(text: string): readonly InlineToken[] {
  const tokens: InlineToken[] = [];
  let cursor = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      tokens.push({ kind: "text", value: text.slice(cursor, start) });
    }
    const raw = match[0];
    if (raw.startsWith("**") && raw.endsWith("**")) {
      tokens.push({ kind: "strong", value: raw.slice(2, -2) });
    } else if (raw.startsWith("`") && raw.endsWith("`")) {
      tokens.push({ kind: "code", value: raw.slice(1, -1) });
    }
    cursor = start + raw.length;
  }
  if (cursor < text.length) {
    tokens.push({ kind: "text", value: text.slice(cursor) });
  }
  return tokens;
}

/** "**Title:** the rest" split in two. Text that does not start that way has no lead. */
export function splitLead(text: string): { readonly lead: string | null; readonly body: string } {
  const match = /^\*\*([^*]+):\*\*\s*(.+)$/.exec(text);
  return match ? { lead: match[1], body: match[2] } : { lead: null, body: text };
}
