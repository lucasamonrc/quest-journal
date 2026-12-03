import type { RouteHandler } from "@hono/zod-openapi";
import { weekStartUTC } from "../../domain/week";
import * as pages from "../../services/pages";
import { type AppEnv, dbOf } from "../env";
import type {
  ensurePageRoute,
  getCurrentPageRoute,
  getPageRoute,
  listPagesRoute,
  updatePageRoute,
} from "../routes/pages";
import { IF_MATCH } from "../schemas";

const etag = (rev: number) => `"${rev}"`;

/** `"3"` or `W/"3"` → 3. Absent or `*` → null (no precondition). */
function parseIfMatch(header: string | undefined): number | null {
  const rev = header ? IF_MATCH.exec(header.trim())?.[1] : undefined;
  return rev === undefined ? null : Number(rev);
}

export const listPages: RouteHandler<typeof listPagesRoute, AppEnv> = async (c) => {
  const { limit, cursor } = c.req.valid("query");
  return c.json(await pages.listPages(dbOf(c.env), c.var.owner, { limit, cursor }), 200);
};

export const getCurrentPage: RouteHandler<typeof getCurrentPageRoute, AppEnv> = (c) =>
  c.body(null, 303, { Location: `/api/v1/pages/${weekStartUTC(new Date())}` });

export const getPage: RouteHandler<typeof getPageRoute, AppEnv> = async (c) => {
  const page = await pages.getPage(dbOf(c.env), c.var.owner, c.req.valid("param").date);
  return c.json(page, 200, { ETag: etag(page.rev) });
};

export const ensurePage: RouteHandler<typeof ensurePageRoute, AppEnv> = async (c) => {
  const { date } = c.req.valid("param");
  const db = dbOf(c.env);
  const { created } = await pages.ensurePage(db, c.var.owner, date, new Date());
  const page = await pages.getPage(db, c.var.owner, date);
  return created ? c.json(page, 201) : c.json(page, 200);
};

export const updatePage: RouteHandler<typeof updatePageRoute, AppEnv> = async (c) => {
  const page = await pages.updateNotes(
    dbOf(c.env),
    c.var.owner,
    c.req.valid("param").date,
    c.req.valid("json").notes,
    parseIfMatch(c.req.valid("header")["if-match"]),
    new Date(),
  );
  return c.json(page, 200, { ETag: etag(page.rev) });
};
