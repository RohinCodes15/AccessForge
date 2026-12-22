import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 375, height: 800 };
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
/** Longer than the crew's visit and the whole ride together. */
const RIDE_MS = 9_000;
/** Far shorter than the ride to the clinic, which takes over four seconds. */
const AT_ONCE_MS = 1_500;

const choose = (page: Page, label: string) =>
  page.getByRole("group", { name: "Choose a scenario" }).getByText(label, { exact: true }).click();
const street = (page: Page) => page.getByRole("img", { name: /trip/i });

/** How far along the picture the rider stands, from 0 to 1. */
const riderShare = (page: Page) =>
  page.evaluate(() => {
    const rider = document.querySelector("[data-rider]")!.getBoundingClientRect();
    const view = document.querySelector("[data-rider]")!.closest("div")!.getBoundingClientRect();
    return (rider.x + rider.width / 2 - view.x) / view.width;
  });

test.describe("desktop with motion", () => {
  test.use({ viewport: DESKTOP });

  test("one ramp opens nothing, and both open the whole trip", async ({ page }) => {
    await page.goto("/");
    await street(page).scrollIntoViewIfNeeded();
    const step = (label: string) =>
      page.getByRole("heading", { name: label, level: 3 }).locator("xpath=ancestor::li[1]");

    await choose(page, "Fix one corner");
    await expect(street(page)).toHaveAccessibleName(/still blocked at the second corner/i);
    await expect(step("Fix one corner")).toHaveAttribute("aria-current", "step");
    await expect(page.locator("[data-confetti]")).toHaveCount(0);

    await choose(page, "Fix both corners");
    await expect(street(page)).toHaveAccessibleName(/whole trip is open/i);
    await expect(page.locator("[data-confetti]")).toBeAttached({ timeout: RIDE_MS });
  });

  test("scrolling past never locks the page or changes the scenario", async ({ page }) => {
    await page.goto("/");
    await street(page).scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => window.scrollY);

    await page.mouse.move(DESKTOP.width / 2, DESKTOP.height / 2);
    await page.mouse.wheel(0, 1200);

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 800);
    await expect(page.getByRole("radio", { name: "Today" })).toBeChecked();
  });

  test("keyboard: arrows change the scenario and Tab leaves for the next section", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("radio", { name: "Today" }).focus();

    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Fix one corner" })).toBeChecked();

    await page.keyboard.press("Tab");
    // Nothing in the steps or the picture takes focus, so the next stop is the first step's link.
    await expect(page.locator(":focus")).toHaveAttribute("href", "/report");
  });

  test("has no axe violations with the whole trip open", async ({ page }) => {
    await page.goto("/");
    await street(page).scrollIntoViewIfNeeded();
    await choose(page, "Fix both corners");
    await expect(page.locator("[data-confetti]")).toBeAttached({ timeout: RIDE_MS });

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});

test.describe("reduced motion", () => {
  test.use({ viewport: DESKTOP, reducedMotion: "reduce" });

  test("puts the rider at the end of the trip at once, without confetti", async ({ page }) => {
    await page.goto("/");
    await choose(page, "Fix both corners");

    await expect.poll(() => riderShare(page), { timeout: AT_ONCE_MS }).toBeGreaterThan(0.8);
    await expect(page.locator("[data-confetti]")).toHaveCount(0);
  });
});

test.describe("phone", () => {
  test.use({ viewport: PHONE });

  test("the street slides along so the rider stays in the picture", async ({ page }) => {
    await page.goto("/");
    await street(page).scrollIntoViewIfNeeded();

    await choose(page, "Fix both corners");

    await expect(page.locator("[data-confetti]")).toBeAttached({ timeout: RIDE_MS });
    const share = await riderShare(page);
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.9);
  });
});
