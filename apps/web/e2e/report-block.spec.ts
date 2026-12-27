import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const ID = "9b647da6-eae7-47f5-9e14-e5331217cffa";
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const READY = { timeout: 45_000 };

// Only a browser with a graphics chip draws the block.
test.use({ channel: "chromium" });

async function track(page: Page, state: string) {
  await answer(page, state);
  await page.goto(`/report/track?id=${ID}`);
  await block(page).scrollIntoViewIfNeeded();
}
const answer = (page: Page, state: string) =>
  page.route(`**/api/reports/${ID}`, (route) =>
    route.fulfill({ json: { data: { id: ID, type: "missing_curb_ramp", state } } }),
  );
const block = (page: Page) => page.getByRole("figure");
const canvas = (page: Page) => block(page).locator("canvas");

test.describe("the live block of a tracked report", () => {
  test.slow();

  test("plays to the stored stage, rests, and plays on when the status changes", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    page.on("console", (message) => {
      if (message.type() === "error" && /3D|WebGL/.test(message.text()))
        errors.push(message.text());
    });
    await track(page, "unverified");
    // It rests after one play: beside the street of the header, a second endless loop would be felt.
    await expect(canvas(page)).toHaveAttribute("data-street", "still", READY);
    await canvas(page).evaluate((element) => element.setAttribute("data-mark", "first"));
    const before = await canvas(page).screenshot();

    await answer(page, "resolved");
    await page.getByRole("button", { name: "Refresh status" }).click();

    await expect(block(page)).toContainText("Repaired, and checked.");
    await expect(canvas(page)).toHaveAttribute("data-mark", "first");
    await expect.poll(async () => (await canvas(page).screenshot()).equals(before)).toBe(false);
    const results = await new AxeBuilder({ page }).include("main").withTags(WCAG_TAGS).analyze();
    expect(results.violations.map(({ id }) => id)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("can be turned with the keyboard", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await track(page, "confirmed");
    await expect(canvas(page)).toHaveAttribute("data-street", "still", READY);
    const before = await canvas(page).screenshot();

    await page.getByRole("button", { name: "Turn the block right" }).press("Enter");

    await expect.poll(async () => (await canvas(page).screenshot()).equals(before)).toBe(false);
    // Nothing plays with reduced motion, so there is nothing to play again.
    await expect(page.getByRole("button", { name: /Play the story again/ })).toHaveCount(0);
  });

  test("fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await track(page, "repair_planned");
    await expect(canvas(page)).toHaveAttribute("data-street", "still", READY);

    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sideways).toBe(0);
    const picture = (await canvas(page).boundingBox())!;
    const button = (await page.getByRole("button", { name: /Turn the block left/ }).boundingBox())!;
    expect(button.y).toBeGreaterThanOrEqual(picture.y + picture.height - 1);
  });
});
