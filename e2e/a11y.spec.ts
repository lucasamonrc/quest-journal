import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

// WCAG 2.2 A/AA checks (contrast, names, roles, target size) on the main screens, in both
// color schemes and at phone size. Read-only apart from opening this week's page, like the
// smoke test.

/** Axe violations as short `rule: targets` lines, so a failure reads well. */
async function violations(page: Page, include?: string) {
  let axe = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]);
  if (include) axe = axe.include(include);
  const { violations: found } = await axe.analyze();
  return found.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`);
}

async function openThisWeek(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Notes" })).toBeVisible();
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    test("this week has no accessibility violations", async ({ page }) => {
      await openThisWeek(page);
      expect(await violations(page)).toEqual([]);
    });

    test("the shortcut help has no accessibility violations", async ({ page }) => {
      await openThisWeek(page);
      await page.keyboard.press("?");
      await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
      expect(await violations(page, "dialog")).toEqual([]);
    });
  });
}

test.describe("phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test("this week has no accessibility violations on a phone", async ({ page }) => {
    await openThisWeek(page);
    expect(await violations(page)).toEqual([]);
  });
});
