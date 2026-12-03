import { getDb } from "../data/client";
import { runWeeklyRollover as rollover } from "../services/pages";

/** Cron entry point (Sunday 00:00 UTC). The rules live in the pages service. */
export function runWeeklyRollover(env: Env, at: Date) {
  return rollover(getDb(env.DB), at);
}
