import { OpenAPIHono } from "@hono/zod-openapi";
import { getDb } from "../data/client";
import { onValidationError } from "./problem";

export type AppEnv = {
  Bindings: Env;
  Variables: { owner: string; accessEmail: string | null };
};

/** Router with the shared validation hook, so every route answers 422 problem+json. */
export const router = () => new OpenAPIHono<AppEnv>({ defaultHook: onValidationError });

export const dbOf = (env: Env) => getDb(env.DB);
