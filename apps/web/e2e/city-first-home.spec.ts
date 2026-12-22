import { expect, test } from "@playwright/test";

const CITY_SIGNS = [
  { name: /^Washington, DC/, href: "/city/dc" },
  { name: /^Seattle, WA/, href: "/city/seattle" },
  { name: /^Fremont, CA/, href: "/city/fremont" },
];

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
        await expect(page.getByRole("link", { name })).toBeInViewport({ ratio: 1 });
    });

    for (const { name, href } of CITY_SIGNS) {
      test(`the sign opens ${href}`, async ({ page }) => {
        await page.goto("/");
        await page.getByRole("link", { name }).click();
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
