import { describe, expect, it } from "vitest";
import {
  type Page,
  type Problem,
  call,
  currentWeek,
  json,
  newOwner,
  openCurrentPage,
  seedPage,
  weeksAgo,
} from "./helpers";

describe("GET /pages/current", () => {
  it("redirects to the current week without creating it", async () => {
    const owner = newOwner();
    const res = await call("/pages/current", { owner });
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(`/api/v1/pages/${currentWeek()}`);
    expect((await call(`/pages/${currentWeek()}`, { owner })).status).toBe(404);
  });

  it("answers HEAD the same way, which the UI uses to learn the week", async () => {
    const owner = newOwner();
    const res = await call("/pages/current", { owner, method: "HEAD" });
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(`/api/v1/pages/${currentWeek()}`);
    expect(await res.text()).toBe("");
  });
});

describe("PUT /pages/{date}", () => {
  it("creates the current page once, then returns it unchanged", async () => {
    const owner = newOwner();
    const first = await call(`/pages/${currentWeek()}`, { owner, method: "PUT" });
    expect(first.status).toBe(201);
    expect(await json<Page>(first)).toMatchObject({
      date: currentWeek(),
      notes: "",
      rev: 0,
      priority: [],
      general: [],
    });

    const second = await call(`/pages/${currentWeek()}`, { owner, method: "PUT" });
    expect(second.status).toBe(200);
  });

  it.each([
    ["a non-Sunday", "2026-11-24", /not a Sunday/],
    ["a future week", weeksAgo(-1), /future/],
    ["a past week that was never opened", "2020-01-05", /past/],
  ])("rejects %s with 422", async (_label, date, detail) => {
    const res = await call(`/pages/${date}`, { owner: newOwner(), method: "PUT" });
    expect(res.status).toBe(422);
    expect(res.headers.get("Content-Type")).toBe("application/problem+json");
    expect((await json<Problem>(res)).detail).toMatch(detail);
  });

  it("returns an existing past page with 200", async () => {
    const owner = newOwner();
    await seedPage(owner, weeksAgo(2));
    expect((await call(`/pages/${weeksAgo(2)}`, { owner, method: "PUT" })).status).toBe(200);
  });
});

describe("GET /pages/{date}", () => {
  it("returns 404 problem for a missing page and 422 for a malformed date", async () => {
    const owner = newOwner();
    const missing = await call(`/pages/${weeksAgo(5)}`, { owner });
    expect(missing.status).toBe(404);
    expect(await json<Problem>(missing)).toMatchObject({ status: 404, title: "Not found" });

    const malformed = await call("/pages/next-week", { owner });
    expect(malformed.status).toBe(422);
    expect((await json<Problem>(malformed)).errors?.[0]?.path).toBe("date");
  });

  it("is scoped to the caller", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    expect((await call(`/pages/${currentWeek()}`, { owner: newOwner() })).status).toBe(404);
  });
});

describe("PATCH /pages/{date} (notes)", () => {
  it("updates notes, bumps the revision, and exposes it as the ETag", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    const res = await call(`/pages/${currentWeek()}`, {
      owner,
      method: "PATCH",
      body: { notes: "- shipped the API" },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("ETag")).toBe('"1"');
    expect(await json<Page>(res)).toMatchObject({ notes: "- shipped the API", rev: 1 });

    const get = await call(`/pages/${currentWeek()}`, { owner });
    expect(get.headers.get("ETag")).toBe('"1"');
  });

  it("enforces If-Match: 412 when stale, 200 when current", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    const path = `/pages/${currentWeek()}`;
    await call(path, { owner, method: "PATCH", body: { notes: "v1" } });

    const stale = await call(path, {
      owner,
      method: "PATCH",
      body: { notes: "from another tab" },
      headers: { "If-Match": '"0"' },
    });
    expect(stale.status).toBe(412);

    const fresh = await call(path, {
      owner,
      method: "PATCH",
      body: { notes: "v2" },
      headers: { "If-Match": 'W/"1"' },
    });
    expect(fresh.status).toBe(200);
    expect((await json<Page>(fresh)).notes).toBe("v2");
  });

  it("rejects a malformed If-Match and a missing body with 422", async () => {
    const owner = newOwner();
    await openCurrentPage(owner);
    const path = `/pages/${currentWeek()}`;
    const badHeader = await call(path, {
      owner,
      method: "PATCH",
      body: { notes: "x" },
      headers: { "If-Match": "latest" },
    });
    expect(badHeader.status).toBe(422);
    const noBody = await call(path, { owner, method: "PATCH", body: {} });
    expect(noBody.status).toBe(422);
  });
});

describe("GET /pages", () => {
  it("lists newest first with per-section counts and cursor pagination", async () => {
    const owner = newOwner();
    await seedPage(owner, weeksAgo(3));
    await seedPage(owner, weeksAgo(2), [
      { section: "priority", text: "a", position: "a0", done: true },
      { section: "priority", text: "b", position: "a1" },
      { section: "general", text: "c", position: "a0" },
    ]);
    await seedPage(owner, weeksAgo(1));

    const first = await json<{ data: { date: string }[]; nextCursor: string | null }>(
      await call("/pages?limit=2", { owner }),
    );
    expect(first.data.map((p) => p.date)).toEqual([weeksAgo(1), weeksAgo(2)]);
    expect(first.data[1]).toMatchObject({
      priority: { open: 1, done: 1, moved: 0 },
      general: { open: 1, done: 0, moved: 0 },
    });
    expect(first.nextCursor).toBe(weeksAgo(2));

    const second = await json<{ data: { date: string }[]; nextCursor: string | null }>(
      await call(`/pages?limit=2&cursor=${first.nextCursor}`, { owner }),
    );
    expect(second.data.map((p) => p.date)).toEqual([weeksAgo(3)]);
    expect(second.nextCursor).toBeNull();
  });
});
