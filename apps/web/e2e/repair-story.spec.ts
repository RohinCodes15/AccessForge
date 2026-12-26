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

/** Scrolls through the section without a click, and returns the scenarios in the order they played. */
const scrollThrough = async (page: Page, wheel: number) => {
  const played: string[] = [];
  const steps = page.locator('section[aria-labelledby="story-heading"] li[aria-current="step"] h3');
  // One scroll plays the whole story, and the next ones wait until it is over.
  for (let turn = 0; turn < 200; turn += 1) {
    const label = (await steps.textContent()) ?? "";
    if (label !== played.at(-1)) played.push(label);
    if (played.length === 3) break;
    await page.mouse.wheel(0, wheel);
    await page.waitForTimeout(80);
  }
  return played;
};
const SCENARIO_LABELS = ["Today", "Fix one corner", "Fix both corners"];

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

  test("the ride waits until the rider can be seen, lasts, and plays again on return", async ({
    page,
  }) => {
    await page.goto("/");
    /** Puts this share of the street's height above the bottom edge of the window. */
    const showStreet = (share: number) =>
      street(page).evaluate((element, visible) => {
        const { top, height } = element.getBoundingClientRect();
        window.scrollBy({ top: top + height * visible - innerHeight, behavior: "instant" });
      }, share);
    const AT_HOME = 0.27;
    const AT_FIRST_CORNER = 0.38;
    const POLL = { timeout: RIDE_MS, intervals: [100] };

    // The rider's wheels are still below the window.
    await showStreet(0.6);
    await page.waitForTimeout(1_500);
    expect(await riderShare(page)).toBeLessThan(AT_HOME);

    const startedAt = Date.now();
    await showStreet(1.1);
    await expect.poll(() => riderShare(page), POLL).toBeGreaterThan(AT_FIRST_CORNER);
    expect(Date.now() - startedAt).toBeGreaterThan(1_200);

    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect.poll(() => riderShare(page), POLL).toBeLessThan(AT_HOME);
    await showStreet(1.1);
    await expect.poll(() => riderShare(page), POLL).toBeGreaterThan(AT_FIRST_CORNER);
  });

  test("the repair truck never parks over the rider", async ({ page }) => {
    await page.goto("/");
    await street(page).scrollIntoViewIfNeeded();
    await page.waitForTimeout(4_000);

    await choose(page, "Fix one corner");
    const gap = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          // Parked once it has stood still for this many frames.
          const STILL_FRAMES = 3;
          let last = Number.NaN;
          let still = 0;
          const check = () => {
            const truck = document.querySelector("[data-truck]")?.getBoundingClientRect();
            still = truck && truck.right > 0 && truck.left === last ? still + 1 : 0;
            last = truck?.left ?? Number.NaN;
            if (!truck || still < STILL_FRAMES) return void requestAnimationFrame(check);
            const rider = document.querySelector("[data-rider]")!.getBoundingClientRect();
            resolve(truck.left - rider.right);
          };
          check();
        }),
    );
    expect(gap).toBeGreaterThan(0);
  });

  test("scrolling alone plays the whole story, forwards and back", async ({ page }) => {
    await page.goto("/");
    await street(page).scrollIntoViewIfNeeded();
    await page.mouse.move(DESKTOP.width / 2, DESKTOP.height / 2);

    expect(await scrollThrough(page, 100)).toEqual(SCENARIO_LABELS);
    await expect(page.locator("[data-confetti]")).toBeAttached({ timeout: RIDE_MS });
    // The street is wider than its panel, so check the panel.
    await expect(street(page).locator("..")).toBeInViewport({ ratio: 0.99 });

    expect(await scrollThrough(page, -100)).toEqual(SCENARIO_LABELS.toReversed());
  });

  test("someone who keeps scrolling gets past the story", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/");
    await street(page).scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => window.scrollY);

    await page.mouse.move(DESKTOP.width / 2, DESKTOP.height / 2);
    await expect(async () => {
      await page.mouse.wheel(0, 200);
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 1_500);
    }).toPass({ intervals: [50], timeout: 40_000 });
  });

  test("keyboard: arrows change the scenario and Tab leaves for the next section", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("radio", { name: "Today" }).focus();

    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Fix one corner" })).toBeChecked();

    await page.keyboard.press("Tab");
    // Nothing in the scenarios or the picture takes focus, so the next stop is the next section.
    await expect(page.getByRole("button", { name: "1 Report" })).toBeFocused();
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

    await expect.poll(() => riderShare(page), { timeout: AT_ONCE_MS }).toBeGreaterThan(0.75);
    await expect(page.locator("[data-confetti]")).toHaveCount(0);
  });
});

test.describe("phone", () => {
  test.use({ viewport: PHONE });

  test("scrolling alone plays the whole story", async ({ page }) => {
    await page.goto("/");
    await street(page).scrollIntoViewIfNeeded();
    await page.mouse.move(PHONE.width / 2, PHONE.height / 2);

    expect(await scrollThrough(page, 100)).toEqual(SCENARIO_LABELS);
    await expect(page.locator("[data-confetti]")).toBeAttached({ timeout: RIDE_MS });
  });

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
