import { sql } from "drizzle-orm";
import type { Db } from "./client";

export async function ping(db: Db) {
  await db.run(sql`SELECT 1`);
}
