import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { api } from "../../src/api/app";

const me = async (environment: string, headers: Record<string, string> = {}) => {
  const res = await api.fetch(
    new Request("https://quest.test/api/v1/me", { headers }),
    { ...env, ENVIRONMENT: environment },
    createExecutionContext(),
  );
  return res.json();
};

const fromAccess = { "Cf-Access-Authenticated-User-Email": "someone@example.com" };

describe("identity", () => {
  it.each(["production", "preview"])(
    "%s always acts as the configured owner, whatever the headers say",
    async (environment) => {
      expect(await me(environment, fromAccess)).toEqual({
        owner: "owner",
        accessEmail: "someone@example.com",
      });
    },
  );

  it("lets dev and tests scope requests by the Access email header", async () => {
    expect(await me("test", fromAccess)).toMatchObject({ owner: "someone@example.com" });
    expect(await me("development", fromAccess)).toMatchObject({ owner: "someone@example.com" });
    expect(await me("test")).toMatchObject({ owner: "owner" });
  });
});
