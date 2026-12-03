import { createRoute, z } from "@hono/zod-openapi";
import * as meta from "../controllers/meta";
import { router } from "../env";
import { jsonResponse } from "../schemas";

const tags = ["meta"];

export const Me = z
  .object({
    owner: z.string().describe("The identity every query is scoped to."),
    accessEmail: z
      .string()
      .nullable()
      .describe("Email Cloudflare Access authenticated, or null (e.g. a service token)."),
  })
  .openapi("Me");

export const Health = z
  .object({ ok: z.literal(true), db: z.enum(["ok", "error"]) })
  .openapi("Health");

export const getMeRoute = createRoute({
  method: "get",
  path: "/me",
  operationId: "getMe",
  tags,
  summary: "Who the API is acting as",
  responses: { 200: jsonResponse(Me, "Identity") },
});

export const getHealthRoute = createRoute({
  method: "get",
  path: "/health",
  operationId: "getHealth",
  tags,
  summary: "Liveness and database check",
  responses: { 200: jsonResponse(Health, "Healthy") },
});

export const metaRoutes = router()
  .openapi(getMeRoute, meta.getMe)
  .openapi(getHealthRoute, meta.getHealth);
