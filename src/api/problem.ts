import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { HTTPException } from "hono/http-exception";
import { AppError } from "../services/errors";

interface ProblemBody {
  type: string;
  title: string;
  status: number;
  detail?: string;
  errors?: { path: string; message: string }[];
}

export function problem(
  status: ContentfulStatusCode,
  title: string,
  extra: Omit<ProblemBody, "type" | "title" | "status"> = {},
) {
  const body: ProblemBody = { type: "about:blank", title, status, ...extra };
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/problem+json" },
  });
}

/** Maps thrown errors to RFC 9457 responses. Unknown errors become an opaque 500. */
export function onError(err: Error, c: Context) {
  if (err instanceof AppError) return problem(err.status, err.title, { detail: err.message });
  if (err instanceof HTTPException) return problem(err.status, err.message || "Request failed");
  console.error(err);
  return problem(500, "Internal error", {
    detail: `Request ${c.req.header("cf-ray") ?? ""}`.trim(),
  });
}

/** zod-openapi validation hook: 422 with field-level errors. */
export function onValidationError(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  if (result.success || !result.error) return;
  return problem(422, "Validation failed", {
    errors: result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
  });
}
