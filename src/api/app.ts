import { Scalar } from "@scalar/hono-api-reference";
import { router } from "./env";
import { identity } from "./identity";
import { onError, problem } from "./problem";
import { metaRoutes } from "./routes/meta";
import { pagesRoutes } from "./routes/pages";
import { todosRoutes } from "./routes/todos";

export type { AppEnv } from "./env";

const v1 = router();
v1.use(identity);
v1.route("/", metaRoutes);
v1.route("/", pagesRoutes);
v1.route("/", todosRoutes);

export const api = router().basePath("/api");

api.route("/v1", v1);
api.onError(onError);
api.notFound(() => problem(404, "Not found", { detail: "No such API route." }));

api.doc31("/openapi.json", {
  openapi: "3.1.0",
  info: {
    title: "Quest Journal API",
    version: "1.0.0",
    description:
      "Weekly planner. A **page** is one week (Sunday 00:00 UTC) holding priority and general " +
      "to-dos plus Markdown notes. Errors are RFC 9457 `application/problem+json`.",
  },
  servers: [{ url: "/" }],
  tags: [
    { name: "pages", description: "Weekly pages and their notes" },
    { name: "todos", description: "To-dos on a page" },
    { name: "meta", description: "Identity and health" },
  ],
});

api.get("/docs", Scalar({ url: "/api/openapi.json", pageTitle: "Quest Journal API" }));
