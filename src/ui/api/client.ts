// Typed client for the Quest Journal API. Types come straight from the API's zod schemas
// (type-only imports, erased at build), so the contract has one source of truth.
import type { z } from "@hono/zod-openapi";
import type {
  Page as PageSchema,
  PageList as PageListSchema,
  PageSummary as PageSummarySchema,
  Todo as TodoSchema,
} from "../../api/schemas";

export type Page = z.infer<typeof PageSchema>;
export type PageList = z.infer<typeof PageListSchema>;
export type PageSummary = z.infer<typeof PageSummarySchema>;
export type Todo = z.infer<typeof TodoSchema>;

/** An RFC 9457 problem from the API, or a network failure (status 0). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly title: string,
    readonly detail: string | null,
    readonly path: string,
  ) {
    super(detail ?? title);
    this.name = "ApiError";
  }
}

const BASE = "/api/v1";

async function send(
  method: string,
  path: string,
  query?: Record<string, string | number | undefined>,
  body?: unknown,
  headers?: Record<string, string>,
) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) qs.set(k, String(v));
  const url = `${BASE}${path}${qs.size ? `?${qs}` : ""}`;
  const init: RequestInit = { method, headers: { ...headers } };
  if (body !== undefined) {
    init.headers = { ...init.headers, "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  try {
    return { url, res: await fetch(url, init) };
  } catch (error) {
    throw new ApiError(0, "Network error", (error as Error).message, url);
  }
}

async function json<T>(url: string, res: Response): Promise<T> {
  // Access answers an expired session with its login page (HTML), not JSON.
  const type = res.headers.get("Content-Type") ?? "";
  if (res.ok && !type.includes("json")) {
    throw new ApiError(401, "Signed out", "Your Access session expired. Reload to sign in.", url);
  }
  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as {
      title?: string;
      detail?: string;
    } | null;
    throw new ApiError(res.status, problem?.title ?? res.statusText, problem?.detail ?? null, url);
  }
  return (await res.json()) as T;
}

export const api = {
  /**
   * The current week's date. `/pages/current` answers 303 → `/pages/{date}`; fetch follows it,
   * and the final URL names the week whether or not that page exists yet. HEAD keeps the
   * followed request from downloading the page.
   */
  async getCurrentWeek(): Promise<string> {
    const { url, res } = await send("HEAD", "/pages/current");
    const date = /\/pages\/(\d{4}-\d{2}-\d{2})$/.exec(
      new URL(res.url, location.href).pathname,
    )?.[1];
    if (!date) throw new ApiError(res.status, "Unexpected response", `No week in ${res.url}`, url);
    return date;
  },

  async listPages(cursor?: string): Promise<PageList> {
    const { url, res } = await send("GET", "/pages", { limit: 100, cursor });
    return json(url, res);
  },

  async getPage(date: string): Promise<Page> {
    const { url, res } = await send("GET", `/pages/${date}`);
    return json(url, res);
  },

  async createTodo(
    date: string,
    input: { section: Todo["section"]; text: string; after?: string },
  ): Promise<Todo> {
    const { url, res } = await send("POST", `/pages/${date}/todos`, undefined, input);
    return json(url, res);
  },

  async updateTodo(id: string, input: { text?: string; completed?: boolean }): Promise<Todo> {
    const { url, res } = await send("PATCH", `/todos/${id}`, undefined, input);
    return json(url, res);
  },

  async moveTodo(
    id: string,
    input: { section?: Todo["section"]; before?: string; after?: string },
  ): Promise<Todo> {
    const { url, res } = await send("POST", `/todos/${id}/move`, undefined, input);
    return json(url, res);
  },

  async deleteTodo(id: string): Promise<void> {
    const { url, res } = await send("DELETE", `/todos/${id}`);
    if (!res.ok) await json(url, res);
  },

  /**
   * Saves the notes only if they're still at revision `rev` (`If-Match`). A 412 means they
   * changed elsewhere since.
   */
  async updatePage(date: string, notes: string, rev: number): Promise<Page> {
    const { url, res } = await send(
      "PATCH",
      `/pages/${date}`,
      undefined,
      { notes },
      {
        "If-Match": `"${rev}"`,
      },
    );
    return json(url, res);
  },

  /** Opens the current week's page (idempotent: 201 when created, 200 when it existed). */
  async ensurePage(date: string): Promise<Page> {
    const { url, res } = await send("PUT", `/pages/${date}`);
    return json(url, res);
  },
};
