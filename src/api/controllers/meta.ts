import type { RouteHandler } from "@hono/zod-openapi";
import { checkDatabase } from "../../services/health";
import { type AppEnv, dbOf } from "../env";
import type { getHealthRoute, getMeRoute } from "../routes/meta";

export const getMe: RouteHandler<typeof getMeRoute, AppEnv> = (c) =>
  c.json({ owner: c.var.owner, accessEmail: c.var.accessEmail }, 200);

export const getHealth: RouteHandler<typeof getHealthRoute, AppEnv> = async (c) =>
  c.json({ ok: true as const, db: await checkDatabase(dbOf(c.env)) }, 200);
