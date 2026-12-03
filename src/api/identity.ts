import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./env";

/** Header Cloudflare Access sets on requests it let through (absent for service tokens). */
const ACCESS_EMAIL = "Cf-Access-Authenticated-User-Email";

/**
 * Sets `c.var.owner`, which scopes every query. Quest Journal has one user, and Cloudflare
 * Access in front of the Worker blocks everyone else, so deployed Workers always act as the
 * configured `OWNER`. Locally (dev and tests) the Access email header may override it, which
 * keeps tests isolated from each other.
 */
export const identity = createMiddleware<AppEnv>(async (c, next) => {
  const local = c.env.ENVIRONMENT === "development" || c.env.ENVIRONMENT === "test";
  const email = c.req.header(ACCESS_EMAIL);
  c.set("owner", (local && email) || c.env.OWNER);
  c.set("accessEmail", email ?? null);
  await next();
});
