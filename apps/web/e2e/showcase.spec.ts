import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { planFor, streetRoute } from "../src/test/city-plan";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SIZES = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
] as const;

/** The live service needs a database, so the planner gets a small plan in the same shape. */
async function openPlanner(page: Page) {
  const budgetOf = (url: string) => Number(new URL(url).searchParams.get("budget"));
  await page.route("**/api/planning/plans?*", (route) =>
    route.fulfill({ json: { data: planFor(budgetOf(route.request().url())) } }),
  );
  await page.route("**/api/routing/**", (route) =>
    route.fulfill({ json: { data: streetRoute(budgetOf(route.request().url())) } }),
  );
  await page.goto("/planner");
  await expect(page.getByText(/After repairs: Modeled route found/)).toBeVisible();
}
const impact = (page: Page) => page.getByRole("region", { name: /^What \$/ });
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const settled = (page: Page) =>
  page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((animation) => animation.timeline instanceof DocumentTimeline)
      .every((animation) => animation.playState !== "running"),
  );

test("the search offers cities by name, and arrow keys and Enter open one", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("searchbox", { name: "Find your city" });
  await box.fill("sea");
  await expect(page.getByRole("option", { name: "Seattle, WA", exact: true })).toBeVisible();

  await box.press("ArrowDown");
  await box.press("Enter");

  await expect(page).toHaveURL("/city/seattle");
  await expect(page.getByRole("heading", { level: 1, name: "Seattle, WA" })).toBeVisible();
});

test("pages load again in the same tab without React redrawing them", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`${page.url()} ${error.message}`));

  // The second load has every script cached, so effects run before the page has hydrated.
  for (const path of ["/report", "/report", "/planner", "/planner"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }

  expect(errors).toEqual([]);
});

test("the hero city stays still when motion is reduced", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  await expect(page.locator("canvas[data-scene='still']")).toBeAttached();
  await expect(page.getByRole("button", { name: "Pause city animation" })).toHaveCount(0);
});

for (const size of SIZES) {
  test.describe(`${size.width}px planner`, () => {
    // Layout does not depend on motion, and test machines draw maps without a graphics card.
    test.use({ viewport: size, reducedMotion: "reduce" });
    test.slow();

    test("budget, impact and before/after work with no overflow or axe violations", async ({
      page,
    }) => {
      await openPlanner(page);
      await expect(impact(page)).toContainText(/1\s*place reconnected/);

      const before = page.getByRole("button", { name: "Before", exact: true });
      await before.click();
      await expect(page.getByRole("img", { name: /, chosen, before its repair$/ })).toHaveCount(2);
      await page.getByRole("button", { name: "After", exact: true }).click();
      await expect(page.getByRole("img", { name: /^Repair \d, chosen$/ })).toHaveCount(2);

      const slider = page.getByRole("slider", { name: /Repair budget/ });
      await slider.press("Home");
      await expect(slider).toHaveAttribute("aria-valuetext", "$0");
      // Software-drawn 3D can hold the page for seconds on a busy machine.
      await expect(impact(page)).toContainText(/0\s*places reconnected/, { timeout: 20_000 });

      expect(await sideways(page)).toBe(0);
      await settled(page);
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(results.violations.map(({ id }) => id)).toEqual([]);
    });
  });
}

test("before and after sweep across the map and settle", async ({ page }) => {
  test.slow();
  await openPlanner(page);

  await page.getByRole("button", { name: "Before", exact: true }).click();

  await expect(page.getByRole("img", { name: /, chosen, before its repair$/ })).toHaveCount(2, {
    timeout: 20_000,
  });
});

test("a finished plan celebrates once, and never when motion is reduced", async ({ page }) => {
  test.slow();
  await openPlanner(page);
  await expect(page.locator("[data-confetti]").first()).toBeAttached();

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(impact(page)).toContainText(/1\s*place reconnected/);
  await expect(page.locator("[data-confetti]")).toHaveCount(0);
});

test("opening a cluster splits it into smaller groups", async ({ page }) => {
  // Without the opening flight: its groups change on the way down.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/city/dc");
  const clusters = page.getByRole("button", { name: /barriers close together/ });
  await expect(clusters.first()).toBeVisible();
  const biggest = async () =>
    Math.max(0, ...(await clusters.allTextContents()).map((text) => Number(text)));
  const before = await biggest();

  await clusters
    .filter({ hasText: String(before) })
    .first()
    .click();

  await expect.poll(biggest).toBeLessThan(before);
});
