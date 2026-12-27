import { expect, test, type Page } from "@playwright/test";

const SECTION = 'section[aria-labelledby="promises-heading"]';

// The street is only there on a graphics chip, as in street-stage.spec.ts.
test.describe.configure({ mode: "default" });
test.skip(process.platform !== "darwin", "Needs a browser that draws on a graphics chip");
test.use({
  trace: "off",
  channel: "chromium",
  launchOptions: { args: ["--use-angle=metal", "--enable-gpu"] },
});
const street = (page: Page) => page.locator(`${SECTION} canvas`);

/** How far the focused control reaches under the street, which stays in view, or out of the window. */
const hiddenBy = (page: Page) =>
  page.evaluate((within) => {
    const control = document.activeElement!;
    // A switch is drawn by its label.
    const { top, bottom } = (control.closest("label") ?? control).getBoundingClientRect();
    const street = document.querySelector(`${within} canvas`)!.getBoundingClientRect();
    return Math.round(Math.max(street.bottom - top, bottom - window.innerHeight, 0));
  }, SECTION);

for (const viewport of [
  { width: 390, height: 844 },
  { width: 390, height: 664 },
  { width: 768, height: 1024 },
]) {
  test(`the street never covers the control in use at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/accessibility");
    await expect(street(page)).toHaveAttribute("data-street", "moving", { timeout: 20_000 });
    const controls = page.locator(SECTION).locator("button, input");
    const count = await controls.count();
    expect(count).toBe(11);
    await controls.first().focus();

    for (const key of ["Tab", "Shift+Tab"])
      for (let press = 1; press < count; press += 1) {
        await page.keyboard.press(key);
        await expect.poll(() => hiddenBy(page), { message: `${key} ${press}` }).toBe(0);
      }
    await expect(controls.first()).toBeFocused();
  });
}

test("a sign in the street takes the color away, as its switch does", async ({ page }) => {
  await page.goto("/accessibility");
  const toggle = page.getByRole("switch", { name: "Take the color away" });
  await toggle.focus();
  await expect(street(page)).toHaveAttribute("data-street", "moving", { timeout: 20_000 });
  const { width, height } = (await street(page).boundingBox())!;
  const sign = { x: width * 0.58, y: height * 0.4 };

  // The camera first has to walk there.
  await expect(async () => {
    await street(page).hover({ position: sign });
    await expect(street(page)).toHaveCSS("cursor", "pointer", { timeout: 300 });
  }).toPass();
  await street(page).click({ position: sign });

  await expect(toggle).toBeChecked();
  await expect(street(page)).toHaveCSS("filter", "grayscale(1)");
});

test("the street keeps still under the mouse for people who ask for less motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/accessibility");
  await page.getByRole("switch", { name: "Take the color away" }).focus();
  await expect(street(page)).toHaveAttribute("data-street", "still", { timeout: 20_000 });
  const { width } = (await street(page).boundingBox())!;
  const pictureFrom = async (x: number) => {
    await street(page).hover({ position: { x, y: 12 } });
    return (await street(page).screenshot()).toString("base64");
  };

  expect((await pictureFrom(40)) === (await pictureFrom(width - 40))).toBe(true);
});

test("a window too short for the street shows a picture with each promise", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto("/accessibility");
  const section = page.locator(SECTION);

  await expect(section.locator("canvas")).toBeHidden();
  await expect(section.locator("img")).toHaveCount(5);
  for (const picture of await section.locator("img").all()) {
    await picture.scrollIntoViewIfNeeded();
    await expect.poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(960);
  }
});
