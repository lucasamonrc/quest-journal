import { Paragraph } from "@tiptap/extension-paragraph";
import { escapeBlockStarts } from "../logic/markdown";

/** A paragraph whose Markdown can't be mistaken for a heading, list, or rule on reload. */
export const SafeParagraph = Paragraph.extend({
  renderMarkdown(node, helpers, ctx) {
    const md = this.parent?.(node, helpers, ctx) ?? "";
    return escapeBlockStarts(md);
  },
});
