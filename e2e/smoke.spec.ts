import { expect, test } from "@playwright/test";

test("home page renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Quest Journal" })).toBeVisible();
  // "/" opens this week's page: its title is a date range, then the numbered sections.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/\d{1,2} .*\d{4}/);
  await expect(page).toHaveURL(/\/week\/\d{4}-\d{2}-\d{2}$/);
});

test("API is healthy", async ({ request }) => {
  const res = await request.get("/api/v1/health");
  expect(res.ok()).toBe(true);
  expect(await res.json()).toEqual({ ok: true, db: "ok" });
});
