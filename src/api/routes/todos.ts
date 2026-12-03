import { createRoute, z } from "@hono/zod-openapi";
import * as todos from "../controllers/todos";
import { router } from "../env";
import {
  CreateTodo,
  MoveTodo,
  Todo,
  UpdateTodo,
  WeekDate,
  jsonResponse,
  problemResponse,
} from "../schemas";

const tags = ["todos"];
const IdParam = z.object({ id: z.string().openapi({ param: { name: "id", in: "path" } }) });
const body = <T extends z.ZodType>(schema: T) => ({
  content: { "application/json": { schema } },
  required: true,
});

export const createTodoRoute = createRoute({
  method: "post",
  path: "/pages/{date}/todos",
  operationId: "createTodo",
  tags,
  summary: "Add a to-do to a page",
  request: {
    params: z.object({ date: WeekDate.openapi({ param: { name: "date", in: "path" } }) }),
    body: body(CreateTodo),
  },
  responses: {
    201: { ...jsonResponse(Todo, "Created"), headers: z.object({ Location: z.string() }) },
    404: problemResponse("No page for that week"),
    422: problemResponse("Validation failed"),
  },
});

export const getTodoRoute = createRoute({
  method: "get",
  path: "/todos/{id}",
  operationId: "getTodo",
  tags,
  summary: "Get a to-do",
  request: { params: IdParam },
  responses: { 200: jsonResponse(Todo, "The to-do"), 404: problemResponse("No such to-do") },
});

export const updateTodoRoute = createRoute({
  method: "patch",
  path: "/todos/{id}",
  operationId: "updateTodo",
  tags,
  summary: "Edit a to-do's text or check / uncheck it",
  request: { params: IdParam, body: body(UpdateTodo) },
  responses: {
    200: jsonResponse(Todo, "Updated"),
    404: problemResponse("No such to-do"),
    409: problemResponse("The to-do was moved to a later page"),
    422: problemResponse("Validation failed"),
  },
});

export const moveTodoRoute = createRoute({
  method: "post",
  path: "/todos/{id}/move",
  operationId: "moveTodo",
  tags,
  summary: "Reorder a to-do or switch its section within the same page",
  request: { params: IdParam, body: body(MoveTodo) },
  responses: {
    200: jsonResponse(Todo, "Moved"),
    404: problemResponse("No such to-do"),
    409: problemResponse("The to-do was moved to a later page"),
    422: problemResponse("Invalid neighbours"),
  },
});

export const deleteTodoRoute = createRoute({
  method: "delete",
  path: "/todos/{id}",
  operationId: "deleteTodo",
  tags,
  summary: "Delete a to-do",
  request: { params: IdParam },
  responses: { 204: { description: "Deleted" }, 404: problemResponse("No such to-do") },
});

export const todosRoutes = router()
  .openapi(createTodoRoute, todos.createTodo)
  .openapi(getTodoRoute, todos.getTodo)
  .openapi(updateTodoRoute, todos.updateTodo)
  .openapi(moveTodoRoute, todos.moveTodo)
  .openapi(deleteTodoRoute, todos.deleteTodo);
