import { api } from "../../src/api/app";
import { runWeeklyRollover } from "../../src/jobs/rollover";

// Test-only Worker entry: same API and cron surface as src/server.ts, without the TanStack
// Start handler (which needs its Vite plugin).
export default {
  fetch: (request, env, ctx) => api.fetch(request, env, ctx),
  async scheduled(controller, env, _ctx) {
    await runWeeklyRollover(env, new Date(controller.scheduledTime));
  },
} satisfies ExportedHandler<Env>;
