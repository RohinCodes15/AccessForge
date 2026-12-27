import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { planFor, streetRoute } from "../src/test/city-plan";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const RESULT_MS = 20_000;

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
  await expect(scene(page)).toBeVisible({ timeout: RESULT_MS });
}
const scene = (page: Page) => page.getByRole("region", { name: "The repairs up close" });
const markers = (page: Page) => scene(page).getByRole("button", { name: /^Details of Repair/ });
const slider = (page: Page) => page.getByRole("slider", { name: /Repair budget/ });

/** Notes every animation of the drawing as it starts and stops. */
const watchMotion = (page: Page) =>
  page.addInitScript(() => {
    const log: string[] = [];
    Object.assign(window, { motionLog: log });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      const part = this.getAttribute("data-part");
      if (!part) return animation;
      log.push(`play ${part} ${animation.effect?.getComputedTiming().duration}`);
      const cancel = animation.cancel.bind(animation);
      animation.cancel = () => {
        log.push(`cancel ${part}`);
        cancel();
      };
      return animation;
    };
  });
const motionLog = (page: Page) =>
  page.evaluate(() => (window as unknown as { motionLog: string[] }).motionLog);

test.describe("the intersection beside what a budget does", () => {
  // Without a graphics card the planner's map draws about 4 frames a second.
  test.slow();

  for (const width of [320, 768, 1440]) {
    test(`fits a ${width}px screen and has no axe violations`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      await openPlanner(page);
      await markers(page).first().click();

      const impact = (await page.getByRole("region", { name: /^What \$/ }).boundingBox())!;
      const box = (await scene(page).boundingBox())!;
      if (width === 1440) {
        expect(Math.abs(box.y - impact.y)).toBeLessThan(2);
        expect(box.x + box.width).toBeLessThanOrEqual(impact.x + 1);
      } else expect(box.y + box.height).toBeLessThanOrEqual(impact.y + 1);
      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sideways).toBe(0);
      const results = await new AxeBuilder({ page })
        .include('section[aria-labelledby="intersection-heading"]')
        .withTags(WCAG_TAGS)
        .analyze();
      expect(results.violations.map(({ id }) => id)).toEqual([]);
    });
  }

  test("each budget result cancels the old repairs and plays only its own", async ({ page }) => {
    await watchMotion(page);
    await openPlanner(page);
    await expect(markers(page)).toHaveCount(2);
    const before = (await motionLog(page)).length;

    await slider(page).fill("5000");
    await expect(markers(page)).toHaveCount(1, { timeout: RESULT_MS });

    const steps = (await motionLog(page)).slice(before);
    const firstPlay = steps.findIndex((step) => step.startsWith("play"));
    expect(steps.slice(0, firstPlay)).not.toHaveLength(0);
    expect(steps.slice(0, firstPlay).every((step) => step.startsWith("cancel"))).toBe(true);
    expect(steps.slice(firstPlay)).toEqual(["play repair 500", "play barrier 500"]);
    await expect(scene(page)).toContainText("1 of 2 possible repairs selected (modeled)");
  });

  test("a budget that repairs nothing leaves the street as it is and says why", async ({
    page,
  }) => {
    await openPlanner(page);

    await slider(page).press("Home");

    await expect(scene(page)).toContainText("The cheapest repair here typically costs $4,436", {
      timeout: RESULT_MS,
    });
    await expect(scene(page)).toContainText("0 of 2");
    await expect(markers(page)).toHaveCount(0);
    await expect(scene(page).locator("[data-repair]")).toHaveCount(0);
  });

  test("the keyboard switches before and after and opens a repair", async ({ page }) => {
    await openPlanner(page);
    const after = scene(page).getByRole("radio", { name: "After" });
    await after.focus();

    await page.keyboard.press("ArrowLeft");
    await expect(scene(page).getByRole("radio", { name: "Before" })).toBeChecked();
    await expect(scene(page).locator('[data-part="barrier"]').first()).toHaveAttribute(
      "opacity",
      "1",
    );

    await page.keyboard.press("Tab");
    await expect(markers(page).first()).toBeFocused();
    await expect(markers(page).first()).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Enter");
    await expect(scene(page)).toContainText("Missing curb ramp");
    await expect(scene(page)).toContainText("$4,436, range $2,200 to $25,000");
    await expect(scene(page)).toContainText("Price source");
  });

  test("the block is live, and a chosen marker moves in with it", async ({ page }) => {
    await openPlanner(page);
    await scene(page).locator("figure").scrollIntoViewIfNeeded();
    await expect(scene(page).locator("canvas")).toHaveAttribute("data-street", /moving|still/, {
      timeout: RESULT_MS,
    });
    const marker = markers(page).last();
    const before = (await marker.boundingBox())!;

    await marker.click();

    await expect(async () => {
      const after = (await marker.boundingBox())!;
      expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(10);
    }).toPass({ timeout: RESULT_MS });
    await expect(scene(page).getByRole("button", { name: "Turn the block left" })).toBeVisible();
  });

  test("with reduced motion the repairs are there at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await watchMotion(page);
    await openPlanner(page);

    await slider(page).fill("5000");
    await expect(markers(page)).toHaveCount(1, { timeout: RESULT_MS });

    expect(await motionLog(page)).toEqual([]);
    await expect(scene(page).locator('[data-part="barrier"]')).toHaveAttribute("opacity", "0");
  });

  test.describe("by touch", () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

    test("a tap opens a repair, and its target is a full 44 pixels", async ({ page }) => {
      await openPlanner(page);
      const marker = markers(page).first();

      await marker.tap();

      await expect(marker).toHaveAttribute("aria-pressed", "true");
      await expect(scene(page)).toContainText("Modeled cost");
      expect((await marker.boundingBox())!.width).toBeGreaterThanOrEqual(44);
    });
  });
});
