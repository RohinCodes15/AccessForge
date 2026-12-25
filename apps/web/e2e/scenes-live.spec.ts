import { expect, test } from "@playwright/test";
import { expectAccessible, openBarrier, openTrips, tabOnTo, watchThree, WIDTHS } from "./scenes";

// The 3D scenes themselves. They are drawn only on a graphics chip, which the other tests go
// without, so these start a browser that uses the one of this computer.
test.use({
  channel: "chromium",
  launchOptions: { args: ["--use-angle=metal", "--enable-gpu"] },
});
test.skip(process.platform !== "darwin", "Needs a Mac's graphics chip");

const SCENE_MS = 20_000;
/** Longer than it takes to put away a scene that is out of view. */
const PUT_AWAY_MS = 600;

for (const width of WIDTHS) {
  test.describe(`in 3D at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("the trip banner swaps in its street after the page has loaded", async ({ page }) => {
      const hasThree = watchThree(page);
      const form = await openTrips(page);
      const canvas = form.locator("canvas");
      await expect(canvas).toHaveAttribute("data-street", /moving|still/, { timeout: SCENE_MS });
      expect(await hasThree()).toBe(true);

      const types = form.getByRole("group", { name: "Landmark types" });
      const services = types.getByRole("button", { name: "Essential services" });
      await services.focus();
      await page.keyboard.press("End");
      const community = types.getByRole("button", { name: "Community" });
      await expect(community).toBeFocused();
      await expect(community).toHaveAttribute("aria-pressed", "true");
      await expectAccessible(page);
    });

    test("the barrier's block turns by keyboard, button and drag", async ({ page }) => {
      const cutaway = await openBarrier(page);
      const stage = cutaway.getByRole("group", { name: /^Illustrative 3D curb cutaway/ });
      await expect(stage).toBeVisible({ timeout: SCENE_MS });
      const yaw = async () => Number(await stage.getAttribute("data-yaw"));
      const start = await yaw();
      const picture = () => stage.locator("canvas").screenshot();
      await expectAccessible(page);

      // The page keeps the focus in the list; the details come before it.
      await page.getByRole("group", { name: "Barrier facts" }).focus();
      await tabOnTo(page, stage);
      const before = await picture();
      await page.keyboard.press("ArrowRight");
      expect(await yaw()).toBeGreaterThan(start);
      await expect.poll(async () => before.equals(await picture())).toBe(false);

      await tabOnTo(page, cutaway.getByRole("button", { name: "Rotate cutaway left" }));
      await page.keyboard.press("Enter");
      expect(await yaw()).toBe(start);
      await page.keyboard.press("Enter");
      const reset = cutaway.getByRole("button", { name: "Reset cutaway view" });
      await tabOnTo(page, reset);
      await page.keyboard.press("Space");
      expect(await yaw()).toBe(start);
      await expect(reset).toBeFocused();

      // Going on scrolls the block out of the panel; going back must still find it.
      const stages = page.getByRole("group", { name: /^Verification progress/ });
      await tabOnTo(page, stages);
      await stages.evaluate((element) => element.scrollIntoView({ block: "start" }));
      await page.waitForTimeout(PUT_AWAY_MS);
      await page.keyboard.press("Shift+Tab");
      await expect(reset).toBeFocused();
      await expect(stage.locator("canvas")).toHaveAttribute("data-street", /moving|still/, {
        timeout: SCENE_MS,
      });

      await stage.evaluate((element) => element.scrollIntoView({ block: "center" }));
      const { x, y } = (await stage.boundingBox())!;
      await page.mouse.move(x + 60, y + 80);
      await page.mouse.down();
      await page.mouse.move(x + 120, y + 80, { steps: 4 });
      await page.mouse.up();
      expect(await yaw()).toBeGreaterThan(start);
      await expectAccessible(page);
    });

    test("the scenes stand still for people who ask for less motion", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const form = await openTrips(page);
      await expect(form.locator("canvas")).toHaveAttribute("data-street", "still", {
        timeout: SCENE_MS,
      });
    });
  });
}
