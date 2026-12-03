import { createExecutionContext, createScheduledController } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import {
  type Page,
  type Todo,
  call,
  currentWeek,
  json,
  newOwner,
  openCurrentPage,
  seedPage,
  weeksAgo,
} from "./helpers";
import worker from "./worker";

const page = async (owner: string, date: string) =>
  json<Page>(await call(`/pages/${date}`, { owner }));

describe("rollover when opening the current week", () => {
  it("moves open to-dos, keeps done ones, and resets notes", async () => {
    const owner = newOwner();
    await seedPage(
      owner,
      weeksAgo(1),
      [
        { section: "priority", text: "p-open-1", position: "a0" },
        { section: "priority", text: "p-done", position: "a1", done: true },
        { section: "priority", text: "p-open-2", position: "a2" },
        { section: "general", text: "g-open", position: "a0", carryCount: 2 },
      ],
      "- last week's notes",
    );

    const opened = await openCurrentPage(owner);
    expect(opened.notes).toBe("");
    expect(opened.priority.map((t) => [t.text, t.carryCount, t.status])).toEqual([
      ["p-open-1", 1, "open"],
      ["p-open-2", 1, "open"],
    ]);
    expect(opened.general.map((t) => [t.text, t.carryCount])).toEqual([["g-open", 3]]);

    const previous = await page(owner, weeksAgo(1));
    expect(previous.notes).toBe("- last week's notes");
    expect(previous.priority.map((t) => [t.text, t.status, t.movedTo])).toEqual([
      ["p-open-1", "moved", currentWeek()],
      ["p-done", "done", null],
      ["p-open-2", "moved", currentWeek()],
    ]);
    // The copy links back to the original.
    expect(opened.priority[0]?.carriedFromId).toBe(previous.priority[0]?.id);
  });

  it("copies from the most recent earlier page after a gap", async () => {
    const owner = newOwner();
    await seedPage(owner, weeksAgo(6), [{ section: "general", text: "ancient", position: "a0" }]);
    await seedPage(owner, weeksAgo(3), [{ section: "general", text: "recent", position: "a0" }]);

    const opened = await openCurrentPage(owner);
    expect(opened.general.map((t) => t.text)).toEqual(["recent"]);
    // No pages are back-filled for the skipped weeks.
    expect((await call(`/pages/${weeksAgo(1)}`, { owner })).status).toBe(404);
  });

  it("is idempotent under concurrent opens", async () => {
    const owner = newOwner();
    await seedPage(owner, weeksAgo(1), [
      { section: "general", text: "once", position: "a0" },
      { section: "priority", text: "only once", position: "a0" },
    ]);

    const statuses = await Promise.all(
      Array.from({ length: 4 }, () =>
        call(`/pages/${currentWeek()}`, { owner, method: "PUT" }).then((r) => r.status),
      ),
    );
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 200)).toHaveLength(3);

    const opened = await page(owner, currentWeek());
    expect(opened.general.map((t) => t.text)).toEqual(["once"]);
    expect(opened.priority.map((t) => t.text)).toEqual(["only once"]);
  });

  it("freezes moved originals: edits and reorders get 409", async () => {
    const owner = newOwner();
    await seedPage(owner, weeksAgo(1), [{ section: "general", text: "old", position: "a0" }]);
    await openCurrentPage(owner);
    const [original] = (await page(owner, weeksAgo(1))).general as [Todo];

    const edit = await call(`/todos/${original.id}`, {
      owner,
      method: "PATCH",
      body: { completed: true },
    });
    expect(edit.status).toBe(409);
    const move = await call(`/todos/${original.id}/move`, {
      owner,
      method: "POST",
      body: { section: "priority" },
    });
    expect(move.status).toBe(409);

    const fetched = await json<Todo>(await call(`/todos/${original.id}`, { owner }));
    expect(fetched).toMatchObject({ status: "moved", movedTo: currentWeek() });
  });

  it("leaves other owners alone", async () => {
    const a = newOwner();
    const b = newOwner();
    await seedPage(a, weeksAgo(1), [{ section: "general", text: "a's task", position: "a0" }]);
    await seedPage(b, weeksAgo(1), [{ section: "general", text: "b's task", position: "a0" }]);

    await openCurrentPage(a);
    expect((await page(b, weeksAgo(1))).general[0]?.status).toBe("open");
  });
});

const runCron = () =>
  worker.scheduled(
    createScheduledController({
      scheduledTime: Date.parse(`${currentWeek()}T00:00:00Z`),
      cron: "0 0 * * SUN",
    }),
    env,
    createExecutionContext(),
  );

describe("weekly cron", () => {
  it("opens the new week for existing owners and is safe to re-run", async () => {
    const owner = newOwner();
    await seedPage(owner, weeksAgo(1), [{ section: "priority", text: "carry me", position: "a0" }]);

    await runCron();
    await runCron();

    const opened = await page(owner, currentWeek());
    expect(opened.priority.map((t) => [t.text, t.carryCount])).toEqual([["carry me", 1]]);
  });
});
