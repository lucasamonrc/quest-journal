import startHandler from "@tanstack/react-start/server-entry";
import { api } from "./api/app";
import { runWeeklyRollover } from "./jobs/rollover";

/**
 * Single Worker entry:
 *   /api/*     → Hono (REST + OpenAPI)
 *   everything → TanStack Start (SSR + assets)
 *   scheduled  → weekly rollover (Sunday 00:00 UTC)
 */
export default {
  fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return api.fetch(request, env, ctx);
    }
    return startHandler.fetch(request);
  },

  async scheduled(controller, env) {
    const result = await runWeeklyRollover(env, new Date(controller.scheduledTime));
    console.info("weekly rollover", result);
  },
} satisfies ExportedHandler<Env>;
