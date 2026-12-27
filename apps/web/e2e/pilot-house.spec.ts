import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const READY = { timeout: 45_000 };
/** The evening plays for just under five seconds. */
const EVENING_MS = 5500;

// Only a browser with a graphics chip draws the house.
test.use({ channel: "chromium" });

const house = (page: Page) => page.locator("canvas[data-street]");

async function openPilot(page: Page, by_state: Readonly<Record<string, number>>) {
  const total = Object.values(by_state).reduce((sum, count) => sum + count, 0);
  const summary = { total, by_state, by_type: {}, first_report_at: null, last_report_at: null };
  await page.route("**/api/reports/summary", (route) =>
    route.fulfill({ json: { data: summary, error: null, meta: {} } }),
  );
  await page.goto("/pilot");
}

test.describe("the apartment house of the pilot page", () => {
  test.slow();

  test("lights windows for reports, rests by itself, and plays again when asked", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await openPilot(page, {});
    await expect(house(page)).toHaveAttribute("data-street", "moving", READY);
    await page.waitForTimeout(EVENING_MS);
    const dark = await house(page).screenshot();
    expect(await house(page).screenshot()).toEqual(dark);

    await openPilot(page, { confirmed: 30, unverified: 20, resolved: 10 });
    await expect(house(page)).toHaveAttribute("data-street", "moving", READY);
    await page.waitForTimeout(EVENING_MS);
    const lit = await house(page).screenshot();
    expect(lit).not.toEqual(dark);

    await page.getByRole("button", { name: "Play the evening again" }).click();
    await page.waitForTimeout(400);
    expect(await house(page).screenshot()).not.toEqual(lit);
    expect(errors).toEqual([]);
  });

  test("fits a narrow phone, passes axe, and stands still with reduced motion", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openPilot(page, { confirmed: 3 });

    await expect(house(page)).toHaveAttribute("data-street", "still", READY);
    await expect(page.getByRole("button", { name: "Play the evening again" })).toHaveCount(0);
    await expect(
      page.getByText("Every lit or outlined window is one report.").last(),
    ).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(violations).toEqual([]);
  });
});
