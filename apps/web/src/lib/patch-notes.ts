import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { PatchNotesSection } from "./patch-notes-text";

export type PatchNotesDocument = {
  readonly title: string;
  readonly intro: readonly string[];
  readonly callout: string | null;
  readonly sections: readonly PatchNotesSection[];
};

const PATCH_NOTES_CANDIDATES = [
  ["..", "..", "docs", "PATCH_NOTES.md"],
  ["docs", "PATCH_NOTES.md"],
] as const;

export function parsePatchNotes(markdown: string): PatchNotesDocument {
  let title = "Patch Notes";
  const intro: string[] = [];
  const calloutLines: string[] = [];
  const sections: { heading: string; items: string[]; paragraphs: string[] }[] = [];
  let current: { heading: string; items: string[]; paragraphs: string[] } | null = null;

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("# ") && !current) {
      title = line.slice(2).trim();
      continue;
    }
    if (line.startsWith("## ")) {
      current = { heading: line.slice(3).trim(), items: [], paragraphs: [] };
      sections.push(current);
      continue;
    }
    if (line.startsWith("> ")) {
      calloutLines.push(line.slice(2).trim());
      continue;
    }
    if (line.startsWith("- ") && current) {
      current.items.push(line.slice(2).trim());
      continue;
    }
    if (current) {
      current.paragraphs.push(line);
    } else {
      intro.push(line);
    }
  }

  return {
    title,
    intro,
    callout: calloutLines.length > 0 ? calloutLines.join(" ") : null,
    sections,
  };
}

export function resolvePatchNotesPath(cwd: string = process.cwd()): string {
  for (const parts of PATCH_NOTES_CANDIDATES) {
    const candidate = path.resolve(cwd, ...parts);
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error("docs/PATCH_NOTES.md not found");
}

export function loadPatchNotes(cwd: string = process.cwd()): PatchNotesDocument {
  // Read while the page is built, so the server bundle does not need the file.
  const markdown = readFileSync(/* turbopackIgnore: true */ resolvePatchNotesPath(cwd), "utf-8");
  return parsePatchNotes(markdown);
}
