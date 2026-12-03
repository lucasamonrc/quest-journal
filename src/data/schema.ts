import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/** One weekly page. Notes are page content, not a separate entity (docs/DESIGN.md §1). */
export const pages = sqliteTable(
  "pages",
  {
    id: text("id").primaryKey(),
    owner: text("owner").notNull(),
    startDate: text("start_date").notNull(), // YYYY-MM-DD, a Sunday (UTC)
    notesMd: text("notes_md").notNull().default(""),
    rev: integer("rev").notNull().default(0), // bumps on notes edits; drives ETag
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("pages_owner_start_date").on(t.owner, t.startDate)],
);

export const todos = sqliteTable(
  "todos",
  {
    id: text("id").primaryKey(),
    pageId: text("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    section: text("section", { enum: ["priority", "general"] }).notNull(),
    textMd: text("text_md").notNull(),
    position: text("position").notNull(), // fractional index, sortable as a string
    completedAt: text("completed_at"),
    carryCount: integer("carry_count").notNull().default(0),
    carriedFromId: text("carried_from_id").references((): AnySQLiteColumn => todos.id, {
      onDelete: "set null",
    }),
    movedAt: text("moved_at"), // set on the original when rolled over
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    index("todos_page_section_position").on(t.pageId, t.section, t.position),
    index("todos_carried_from").on(t.carriedFromId),
    check("todos_section", sql`${t.section} IN ('priority', 'general')`),
  ],
);

export type PageRow = typeof pages.$inferSelect;
export type TodoRow = typeof todos.$inferSelect;
export type Section = TodoRow["section"];
