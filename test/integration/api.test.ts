import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const call = (path: string, init?: RequestInit) =>
  exports.default.fetch(new Request(`https://quest.test${path}`, init));

describe("meta endpoints", () => {
  it("reports health including the database", async () => {
    const res = await call("/api/v1/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: "ok" });
  });

  it("acts as the configured owner without an Access header", async () => {
    const res = await call("/api/v1/me");
    expect(await res.json()).toEqual({ owner: "owner", accessEmail: null });
  });
});

describe("OpenAPI document", () => {
  it("is served and gives every operation an operationId", async () => {
    const res = await call("/api/openapi.json");
    expect(res.status).toBe(200);
    const doc = (await res.json()) as {
      openapi: string;
      paths: Record<string, Record<string, { operationId?: string }>>;
    };
    expect(doc.openapi).toBe("3.1.0");
    const ops = Object.values(doc.paths).flatMap((p) => Object.values(p));
    expect(ops.length).toBeGreaterThan(0);
    for (const op of ops) expect(op.operationId).toBeTruthy();
  });
});
