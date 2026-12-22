import { expect, test, type Page } from "@playwright/test";

const CITY_SIGNS = [
  { name: /^Washington, DC/, href: "/city/dc" },
  { name: /^Seattle, WA/, href: "/city/seattle" },
  { name: /^Fremont, CA/, href: "/city/fremont" },
];
/** The cards on the first screen; every city has another one further down. */
const cards = (page: Page) => page.getByRole("navigation", { name: "Featured cities" });
const MAP_LOAD_TIMEOUT_MS = 20_000;

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test.describe(`home page at ${viewport.width}px`, () => {
    test.use({ viewport });

    test("shows the search box and every city sign without scrolling", async ({ page }) => {
      await page.goto("/");

      await expect(page.getByRole("searchbox", { name: "Find your city" })).toBeInViewport({
        ratio: 1,
      });
      for (const { name } of CITY_SIGNS)
        await expect(cards(page).getByRole("link", { name })).toBeInViewport({ ratio: 1 });
    });

    for (const { name, href } of CITY_SIGNS) {
      test(`the sign opens ${href}`, async ({ page }) => {
        await page.goto("/");
        await cards(page).getByRole("link", { name }).click();
        await expect(page).toHaveURL(href);
      });
    }

    test("searching opens the matching city", async ({ page }) => {
      await page.goto("/");
      await page.getByRole("searchbox", { name: "Find your city" }).fill("union station");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL("/city/dc");
    });
  });
}

test.describe("a featured city on a wide screen", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("shows its live map the first time it is pointed at, clear of its name", async ({
    page,
  }) => {
    await page.goto("/");
    const card = cards(page)
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: /^Fremont, CA/ }) });
    await card.getByRole("link").hover();

    // The pointer never moves again: loading the map must not take it off the card.
    const map = card.locator(".maplibregl-map");
    await expect
      .poll(() => map.evaluate((element) => element.checkVisibility({ opacityProperty: true })), {
        timeout: MAP_LOAD_TIMEOUT_MS,
      })
      .toBe(true);
    const credit = (await card.locator(".maplibregl-ctrl-attrib").boundingBox())!;
    const name = (await card.getByText("Fremont, CA", { exact: true }).boundingBox())!;
    expect(credit.y + credit.height).toBeLessThanOrEqual(name.y);
  });
});
