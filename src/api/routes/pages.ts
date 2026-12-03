import { createRoute, z } from "@hono/zod-openapi";
import * as pages from "../controllers/pages";
import { router } from "../env";
import {
  IF_MATCH,
  Page,
  PageList,
  UpdatePage,
  WeekDate,
  jsonResponse,
  problemResponse,
} from "../schemas";

const tags = ["pages"];
const DateParam = z.object({ date: WeekDate.openapi({ param: { name: "date", in: "path" } }) });

export const listPagesRoute = createRoute({
  method: "get",
  path: "/pages",
  operationId: "listPages",
  tags,
  summary: "List pages, newest first, with to-do counts per section",
  request: {
    query: z.object({
      limit: z.coerce.number().int().min(1).max(100).default(20),
      cursor: WeekDate.optional().describe("`nextCursor` from the previous response."),
    }),
  },
  responses: { 200: jsonResponse(PageList, "A page of results") },
});

export const getCurrentPageRoute = createRoute({
  method: "get",
  path: "/pages/current",
  operationId: "getCurrentPage",
  tags,
  summary: "Redirect to the current week's page",
  description:
    "Never creates anything. If the page does not exist yet, follow up with `PUT /pages/{date}`.",
  responses: {
    303: {
      description: "See the current week's page",
      headers: z.object({ Location: z.string().openapi({ example: "/api/v1/pages/2026-11-22" }) }),
    },
  },
});

export const getPageRoute = createRoute({
  method: "get",
  path: "/pages/{date}",
  operationId: "getPage",
  tags,
  summary: "Get a page with its to-dos and notes",
  request: { params: DateParam },
  responses: {
    200: {
      ...jsonResponse(Page, "The page"),
      headers: z.object({ ETag: z.string().describe("Notes revision, for `If-Match`.") }),
    },
    404: problemResponse("No page for that week"),
    422: problemResponse("Not a valid week date"),
  },
});

export const ensurePageRoute = createRoute({
  method: "put",
  path: "/pages/{date}",
  operationId: "ensurePage",
  tags,
  summary: "Open the current week's page (idempotent)",
  description:
    "Creates the page if needed, moving unfinished to-dos from the most recent earlier page " +
    "onto it. Returns 200 if it already existed. Only the current week can be created.",
  request: { params: DateParam },
  responses: {
    200: jsonResponse(Page, "Page already existed"),
    201: jsonResponse(Page, "Page created"),
    422: problemResponse("Not a Sunday, or not the current week"),
  },
});

export const updatePageRoute = createRoute({
  method: "patch",
  path: "/pages/{date}",
  operationId: "updatePage",
  tags,
  summary: "Update a page's notes",
  request: {
    params: DateParam,
    headers: z.object({
      "if-match": z
        .string()
        .trim()
        .regex(IF_MATCH, 'Expected an ETag such as "3".')
        .optional()
        .describe("ETag from `getPage`, to avoid lost updates."),
    }),
    body: { content: { "application/json": { schema: UpdatePage } }, required: true },
  },
  responses: {
    200: { ...jsonResponse(Page, "Updated page"), headers: z.object({ ETag: z.string() }) },
    404: problemResponse("No page for that week"),
    412: problemResponse("Notes changed since the given ETag"),
    422: problemResponse("Validation failed"),
  },
});

// `/pages/current` must be registered before `/pages/{date}`.
export const pagesRoutes = router()
  .openapi(listPagesRoute, pages.listPages)
  .openapi(getCurrentPageRoute, pages.getCurrentPage)
  .openapi(getPageRoute, pages.getPage)
  .openapi(ensurePageRoute, pages.ensurePage)
  .openapi(updatePageRoute, pages.updatePage);
