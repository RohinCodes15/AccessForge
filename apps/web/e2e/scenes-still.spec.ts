import { expect, test } from "@playwright/test";
import {
  expectAccessible,
  openBarrier,
  openRoute,
  openTrips,
  openVerify,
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

    test("the route keeps its flat street and works by keyboard", async ({ page }) => {
      const hasThree = watchThree(page);
      const scene = await openRoute(page);
      const pictures = scene.locator("img");
      await expect(pictures).toHaveCount(2);
      for (const picture of await pictures.all()) {
        await picture.scrollIntoViewIfNeeded();
        await expect
          .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
          .toBeGreaterThan(0);
      }
      await expect(scene.locator(".af-route-line")).toBeVisible();
      await expectAccessible(page);

      const after = scene.getByRole("radio", { name: "After repairs" });
      await after.focus();
      await page.keyboard.press("ArrowLeft");
      await expect(scene.getByRole("radio", { name: "Before repairs" })).toBeChecked();
      await expect(scene.getByText("No modeled route for this selection.")).toBeVisible();
      await expect(scene.locator(".af-route-line")).toHaveCount(0);
      await expectAccessible(page);
      await page.keyboard.press("ArrowRight");
      await expect(after).toBeChecked();

      const second = scene.getByRole("button", { name: /^Barrier 2/ });
      await tabOnTo(page, second);
      await page.keyboard.press("Enter");
      await expect(second).toHaveAttribute("aria-pressed", "true");
      await tabOnTo(page, scene.getByRole("button", { name: "Play the trip again" }));
      await tabOnTo(page, scene.locator("summary", { hasText: "Text directions" }));
      await page.keyboard.press("Enter");
      await expect(scene.getByText("Arrive at B.")).toBeVisible();
      expect(await hasThree()).toBe(false);
    });

    test("the report stands at its stored stage and the stages filter the list", async ({
      page,
    }) => {
      const stages = await openVerify(page);
      const token = page.getByTestId("verification-token").first();
      const items = page.getByRole("button", { name: /^View details for/ });
      // The page opens on pending reports; pressing that stage again lists them all.
      const pending = stages.getByRole("button", { name: "Pending" });
      await expect(pending).toHaveAttribute("aria-pressed", "true");
      await expect(items).toHaveCount(1);
      await pending.focus();
      await page.keyboard.press("Enter");
      await expect(items).toHaveCount(3);
      await expect(token).toHaveCount(0);

      await items.nth(0).focus();
      await page.keyboard.press("Enter");
      await expect(token).toHaveAttribute("data-stage-index", "0");
      await token.evaluate((element) => element.setAttribute("data-same", ""));
      await items.nth(1).focus();
      await page.keyboard.press("Enter");
      // The same token went on from there; a new one would start again at the first stage.
      await expect(token).toHaveAttribute("data-same", "");
      await expect(token).toHaveAttribute("data-stage-index", "2");
      // It stands by its own stage, not merely says so.
      const stage = stages.getByRole("listitem").nth(2);
      await expect
        .poll(async () => {
          const [at, by] = [(await token.boundingBox())!, (await stage.boundingBox())!];
          return width < 400
            ? Math.abs(at.y + at.height / 2 - by.y - by.height / 2)
            : Math.abs(at.x + at.width / 2 - by.x - by.width / 2);
        })
        .toBeLessThan(6);
      await expectAccessible(page);

      await token.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("group", { name: "Barrier facts" })).toBeFocused();
      await expect(token).toHaveAttribute("data-stage-index", "2");

      await stages.getByRole("button", { name: "Repair planned", exact: true }).click();
      await expect(items).toHaveCount(1);
      await expectAccessible(page);
    });
  });
}
