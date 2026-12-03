import { describe, expect, it } from "vitest";
import {
  type Page,
  type Todo,
  call,
  currentWeek,
  json,
  newOwner,
  openCurrentPage,
} from "./helpers";

async function add(owner: string, body: Record<string, unknown>) {
  const res = await call(`/pages/${currentWeek()}/todos`, { owner, method: "POST", body });
  expect(res.status).toBe(201);
  return json<Todo>(res);
}

async function texts(owner: string) {
  const page = await json<Page>(await call(`/pages/${currentWeek()}`, { owner }));
  return {
    priority: page.priority.map((t) => t.text),
    general: page.general.map((t) => t.text),
  };
}

describe("POST /pages/{date}/todos", () => {
  it("appends to the section and returns Location", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    const res = await call(`/pages/${currentWeek()}/todos`, {
      owner,
      method: "POST",
      body: { section: "priority", text: "**Ship** it" },
    });
    expect(res.status).toBe(201);
    const todo = await json<Todo>(res);
    expect(res.headers.get("Location")).toBe(`/api/v1/todos/${todo.id}`);
    expect(todo).toMatchObject({
      date: currentWeek(),
      section: "priority",
      text: "**Ship** it",
      status: "open",
      carryCount: 0,
      movedTo: null,
    });

    await add(owner, { section: "priority", text: "second" });
    await add(owner, { section: "general", text: "elsewhere" });
    expect(await texts(owner)).toEqual({
      priority: ["**Ship** it", "second"],
      general: ["elsewhere"],
    });
  });

  it("inserts directly after a given to-do", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    const a = await add(owner, { section: "general", text: "a" });
    await add(owner, { section: "general", text: "c" });
    await add(owner, { section: "general", text: "b", after: a.id });
    expect((await texts(owner)).general).toEqual(["a", "b", "c"]);
  });

  it("allows an empty to-do (the editor fills it in)", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    expect((await add(owner, { section: "general" })).text).toBe("");
  });

  it("returns 404 without a page and 422 for invalid input", async () => {
    const owner = newOwner();
    const noPage = await call(`/pages/${currentWeek()}/todos`, {
      owner,
      method: "POST",
      body: { section: "general", text: "x" },
    });
    expect(noPage.status).toBe(404);

    await openCurrentPage(owner);
    const badSection = await call(`/pages/${currentWeek()}/todos`, {
      owner,
      method: "POST",
      body: { section: "urgent", text: "x" },
    });
    expect(badSection.status).toBe(422);

    const other = await add(owner, { section: "priority", text: "p" });
    const wrongSectionAnchor = await call(`/pages/${currentWeek()}/todos`, {
      owner,
      method: "POST",
      body: { section: "general", text: "x", after: other.id },
    });
    expect(wrongSectionAnchor.status).toBe(422);
  });
});

describe("PATCH /todos/{id}", () => {
  it("checks, unchecks, and edits text", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    const todo = await add(owner, { section: "general", text: "draft" });

    const done = await json<Todo>(
      await call(`/todos/${todo.id}`, { owner, method: "PATCH", body: { completed: true } }),
    );
    expect(done.status).toBe("done");
    expect(done.completedAt).not.toBeNull();

    const again = await json<Todo>(
      await call(`/todos/${todo.id}`, { owner, method: "PATCH", body: { completed: true } }),
    );
    expect(again.completedAt).toBe(done.completedAt); // re-checking keeps the original time

    const reopened = await json<Todo>(
      await call(`/todos/${todo.id}`, {
        owner,
        method: "PATCH",
        body: { completed: false, text: "final" },
      }),
    );
    expect(reopened).toMatchObject({ status: "open", completedAt: null, text: "final" });
  });

  it("is invisible to other owners", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    const todo = await add(owner, { section: "general", text: "mine" });
    const res = await call(`/todos/${todo.id}`, {
      owner: newOwner(),
      method: "PATCH",
      body: { completed: true },
    });
    expect(res.status).toBe(404);
  });
});

describe("POST /todos/{id}/move", () => {
  it("reorders within a section and moves across sections", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    const a = await add(owner, { section: "general", text: "a" });
    const b = await add(owner, { section: "general", text: "b" });
    const c = await add(owner, { section: "general", text: "c" });

    await call(`/todos/${c.id}/move`, { owner, method: "POST", body: { before: a.id } });
    expect((await texts(owner)).general).toEqual(["c", "a", "b"]);

    await call(`/todos/${c.id}/move`, { owner, method: "POST", body: { after: a.id } });
    expect((await texts(owner)).general).toEqual(["a", "c", "b"]);

    const moved = await json<Todo>(
      await call(`/todos/${b.id}/move`, { owner, method: "POST", body: { section: "priority" } }),
    );
    expect(moved.section).toBe("priority");
    expect(await texts(owner)).toEqual({ priority: ["b"], general: ["a", "c"] });
  });

  it("rejects self-references and inverted neighbours with 422", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    const a = await add(owner, { section: "general", text: "a" });
    const b = await add(owner, { section: "general", text: "b" });
    const c = await add(owner, { section: "general", text: "c" });

    const self = await call(`/todos/${a.id}/move`, {
      owner,
      method: "POST",
      body: { after: a.id },
    });
    expect(self.status).toBe(422);

    const inverted = await call(`/todos/${c.id}/move`, {
      owner,
      method: "POST",
      body: { after: b.id, before: a.id },
    });
    expect(inverted.status).toBe(422);
  });
});

describe("DELETE /todos/{id}", () => {
  it("deletes and then 404s", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    const todo = await add(owner, { section: "general", text: "gone" });
    expect((await call(`/todos/${todo.id}`, { owner, method: "DELETE" })).status).toBe(204);
    expect((await call(`/todos/${todo.id}`, { owner })).status).toBe(404);
  });
});
