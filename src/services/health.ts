import type { Db } from "../data/client";
import { ping } from "../data/health";

export async function checkDatabase(db: Db): Promise<"ok" | "error"> {
  try {
    await ping(db);
    return "ok";
  } catch {
    return "error";
  }
}
