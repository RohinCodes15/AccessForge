import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const ID = "9b647da6-eae7-47f5-9e14-e5331217cffa";
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const READY = { timeout: 45_000 };
const HELD_MS = 400;

// Only a browser with a graphics chip draws the ride.
test.use({ channel: "chromium" });

const crossing = (node_id: string) => ({
  node_id,
  barrier_ids: [`barrier-${node_id}`],
  alone_reachable: false,
  location: `Corner ${node_id}`,
});

async function openTrip(page: Page) {
  await page.route(`**/api/trips/${ID}`, (route) =>
    route.fulfill({
      json: {
        data: {
          id: ID,
          start_name: "Station",
          end_name: "Library",
          purpose: "education",
          supports: 0,
          field_nominated: false,
          created_at: "2026-11-18T12:00:00Z",
          events: [],
          analysis: {
            baseline_reachable: false,
            combined_reachable: true,
            length_m: 640,
            edge_ids: [],
            crossings: [crossing("a"), crossing("b")],
            coverage_gap_edge_ids: [],
            attribution: [],
            coverage_note: "Widths are not evaluated.",
          },
        },
      },
    }),
  );
  await page.goto(`/trips?trip=${ID}`);
  await page.getByRole("heading", { name: "What would unlock this trip?" }).waitFor();
  await ride(page).scrollIntoViewIfNeeded();
}
const ride = (page: Page) =>
  page.getByRole("region", { name: "What would unlock this trip?" }).locator("canvas");
const pause = (page: Page) => page.getByRole("button", { name: "Pause the trip", exact: true });
const play = (page: Page) => page.getByRole("button", { name: "Play the trip", exact: true });

test.describe("the ride of a community trip", () => {
  test.slow();

  test("stops at the first crossing, goes on once repaired, and can be held", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await openTrip(page);
    await expect(page.getByText(/It is the first of 2 on the way/)).toBeVisible();
    // It ends by itself, and then offers to start over.
    await expect(play(page)).toBeVisible(READY);

    await page.getByText("After repairs", { exact: true }).click();
    await pause(page).click();
    await expect(play(page)).toBeVisible();
    // The page around the picture settles first.
    await page.waitForTimeout(HELD_MS);
    const held = await ride(page).screenshot();
    await page.waitForTimeout(HELD_MS);
    expect((await ride(page).screenshot()).equals(held)).toBe(true);

    await play(page).click();
    await expect.poll(async () => (await ride(page).screenshot()).equals(held), READY).toBe(false);
    await expect(play(page)).toBeVisible(READY);
    await expect(page.getByText(/gets through in the model, past 2 repairs/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const results = await new AxeBuilder({ page }).include("main").withTags(WCAG_TAGS).analyze();
    expect(results.violations.map(({ id }) => id)).toEqual([]);
  });

  test("is one still picture with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openTrip(page);

    await expect(ride(page)).toHaveAttribute("data-street", "still", READY);
    await expect(pause(page).or(play(page))).toHaveCount(0);
  });
});
