import { z } from "@hono/zod-openapi";

export const WeekDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .openapi({
    description: "The Sunday (UTC) that starts the week, as YYYY-MM-DD.",
    example: "2026-11-22",
  });

export const Section = z.enum(["priority", "general"]).openapi("Section");

export const Problem = z
  .object({
    type: z.string().openapi({ example: "about:blank" }),
    title: z.string().openapi({ example: "Not found" }),
    status: z.number().int().openapi({ example: 404 }),
    detail: z.string().optional(),
    errors: z
      .array(z.object({ path: z.string(), message: z.string() }))
      .optional()
      .openapi({ description: "Field-level validation errors (422 only)." }),
  })
  .openapi("Problem", { description: "RFC 9457 problem details." });

export const Todo = z
  .object({
    id: z.string(),
    date: WeekDate.describe("Date of the page this to-do belongs to."),
    section: Section,
    text: z.string().describe("Inline Markdown."),
    status: z.enum(["open", "done", "moved"]),
    position: z.string().describe("Opaque sort key within the section."),
    carryCount: z.number().int().describe("How many times this task rolled over."),
    carriedFromId: z.string().nullable(),
    movedTo: WeekDate.nullable().describe("Page the task moved to, when status is `moved`."),
    completedAt: z.string().datetime().nullable(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .openapi("Todo");

export const Page = z
  .object({
    date: WeekDate,
    notes: z.string().describe("Block Markdown. Starts empty on every new page."),
    rev: z.number().int().describe("Notes revision; also sent as the ETag."),
    priority: z.array(Todo),
    general: z.array(Todo),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .openapi("Page");

const SectionCounts = z.object({
  open: z.number().int(),
  done: z.number().int(),
  moved: z.number().int(),
});

export const PageSummary = z
  .object({ date: WeekDate, priority: SectionCounts, general: SectionCounts })
  .openapi("PageSummary");

export const PageList = z
  .object({ data: z.array(PageSummary), nextCursor: WeekDate.nullable() })
  .openapi("PageList");

const Text = z.string().max(2000);

export const CreateTodo = z
  .object({
    section: Section,
    text: Text.default(""),
    after: z.string().optional().describe("Insert after this to-do. Defaults to the end."),
  })
  .openapi("CreateTodo");

export const UpdateTodo = z
  .object({ text: Text.optional(), completed: z.boolean().optional() })
  .openapi("UpdateTodo");

export const MoveTodo = z
  .object({
    section: Section.optional().describe("Target section. Defaults to the current one."),
    before: z.string().optional().describe("Place directly before this to-do."),
    after: z.string().optional().describe("Place directly after this to-do."),
  })
  .openapi("MoveTodo");

export const UpdatePage = z.object({ notes: z.string().max(100_000) }).openapi("UpdatePage");

export const problemResponse = (description: string) => ({
  description,
  content: { "application/problem+json": { schema: Problem } },
});

export const jsonResponse = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { "application/json": { schema } },
});

/** `If-Match` values: `*`, `"3"`, or `W/"3"`. The capture group is the notes revision. */
export const IF_MATCH = /^(?:\*|(?:W\/)?"(\d+)")$/;
