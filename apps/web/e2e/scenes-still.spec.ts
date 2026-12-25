import { expect, test } from "@playwright/test";
import {
  expectAccessible,
  openBarrier,
  openRoute,
  openTrips,
  tabOnTo,
  watchThree,
  WIDTHS,
} from "./scenes";

// What stands in for the 3D scenes in a browser without WebGL.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: unknown[]
    ) {
      return String(args[0]).includes("webgl") ? null : getContext.apply(this, args as never);
    } as typeof getContext;
  });
});

for (const width of WIDTHS) {
  test.describe(`without WebGL at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("the trip banner keeps its flat street and never loads the 3D library", async ({
      page,
    }) => {
      const hasThree = watchThree(page);
      const form = await openTrips(page);
      const types = form.getByRole("group", { name: "Landmark types" });

      await types.getByRole("button", { name: "Essential services" }).focus();
      await page.keyboard.press("ArrowRight");
      await expect(types.getByRole("button", { name: "Public transit" })).toBeFocused();
      await expect(form.getByRole("radio", { name: "Connect to public transit" })).toBeChecked();
      await expect(form.locator("canvas")).toHaveAttribute("data-street", "drawing");
      await expectAccessible(page);
      expect(await hasThree()).toBe(false);
    });

    test("the barrier details show a still picture without controls", async ({ page }) => {
      const hasThree = watchThree(page);
      const cutaway = await openBarrier(page);

      const picture = cutaway.getByRole("img", { name: /^Illustrative curb cutaway for/ });
      await expect(picture).toBeVisible();
      await expect
        .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
        .toBeGreaterThan(0);
      await expect(cutaway.getByRole("button")).toHaveCount(0);
      await expectAccessible(page);
      expect(await hasThree()).toBe(false);
    });

    test("the route works by keyboard and needs no 3D at all", async ({ page }) => {
      const scene = await openRoute(page);
      const before = scene.getByRole("button", { name: "Before repairs" });
      const pictures = scene.locator("img");
      await expect(pictures).toHaveCount(2);
      for (const picture of await pictures.all()) {
        await picture.scrollIntoViewIfNeeded();
        await expect
          .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
          .toBeGreaterThan(0);
      }
      await expectAccessible(page);

      await before.focus();
      await page.keyboard.press("Space");
      await expect(before).toHaveAttribute("aria-pressed", "true");
      await expect(scene.getByText("No modeled route for this selection.")).toBeVisible();
      await expectAccessible(page);

      await tabOnTo(page, scene.getByRole("button", { name: "After repairs" }));
      await page.keyboard.press("Enter");
      await tabOnTo(page, scene.locator("summary", { hasText: "Text directions" }));
      await page.keyboard.press("Enter");
      await expect(scene.getByText("Arrive at B.")).toBeVisible();
      await tabOnTo(page, scene.getByRole("button", { name: "Play the trip again" }));
    });
  });
}
