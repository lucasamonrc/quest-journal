// Markdown helpers for the editors. Pure, for testing.

/**
 * Escapes text at the start of a line that Markdown would read as a block: `# heading`,
 * `- item`, `1. item`, `---`, `===`, `~~~`. Tiptap escapes inline marks but not these, so a
 * to-do typed as "- buy milk" would come back as a list.
 */
export function escapeBlockStarts(md: string): string {
  return md
    .split("\n")
    .map((line) =>
      line
        .replace(/^(\s*)(#{1,6})(?=\s|$)/, "$1\\$2")
        .replace(/^(\s*)([-+])(?=\s|$)/, "$1\\$2")
        .replace(/^(\s*)(\d{1,9})([.)])(?=\s|$)/, "$1$2\\$3")
        .replace(/^(\s*)([-=~])(?=\2{2,}\s*$)/, "$1\\$2")
        .replace(/^(\s*)(~~~)/, "$1\\$2"),
    )
    .join("\n");
}
