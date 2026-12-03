import type { RouteHandler } from "@hono/zod-openapi";
import * as todos from "../../services/todos";
import { type AppEnv, dbOf } from "../env";
import type {
  createTodoRoute,
  deleteTodoRoute,
  getTodoRoute,
  moveTodoRoute,
  updateTodoRoute,
} from "../routes/todos";

export const createTodo: RouteHandler<typeof createTodoRoute, AppEnv> = async (c) => {
  const todo = await todos.createTodo(
    dbOf(c.env),
    c.var.owner,
    c.req.valid("param").date,
    c.req.valid("json"),
    new Date(),
  );
  return c.json(todo, 201, { Location: `/api/v1/todos/${todo.id}` });
};

export const getTodo: RouteHandler<typeof getTodoRoute, AppEnv> = async (c) =>
  c.json(await todos.getTodo(dbOf(c.env), c.var.owner, c.req.valid("param").id), 200);

export const updateTodo: RouteHandler<typeof updateTodoRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid("param");
  const todo = await todos.updateTodo(
    dbOf(c.env),
    c.var.owner,
    id,
    c.req.valid("json"),
    new Date(),
  );
  return c.json(todo, 200);
};

export const moveTodo: RouteHandler<typeof moveTodoRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid("param");
  const todo = await todos.moveTodo(dbOf(c.env), c.var.owner, id, c.req.valid("json"), new Date());
  return c.json(todo, 200);
};

export const deleteTodo: RouteHandler<typeof deleteTodoRoute, AppEnv> = async (c) => {
  await todos.deleteTodo(dbOf(c.env), c.var.owner, c.req.valid("param").id);
  return c.body(null, 204);
};
