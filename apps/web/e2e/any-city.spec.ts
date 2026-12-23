import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const BOISE = {
  data: {
    city_name: "Boise, Ada County, Idaho, United States",
    barriers: [
      {
        id: "node/1",
        barrier_type: "obstruction",
        lat: 43.615,
        lon: -116.202,
        reasons: ["wheelchair=no"],
      },
    ],
  },
};

test("searching a city the site lacks shows an estimate", async ({ page }) => {
  await page.route("**/api/cities/estimate**", (route) => route.fulfill({ json: BOISE }));
  await page.goto("/");

  const search = page.getByRole("searchbox", { name: "Find your city" });
  await search.fill("Boise");
  await search.press("Enter");

  await expect(page.getByRole("heading", { level: 1, name: "Boise, Idaho" })).toBeVisible();
  await expect(page.getByText("Estimate", { exact: true })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("words that only name a place can still be estimated", async ({ page }) => {
  await page.route("**/api/cities/estimate**", (route) => route.fulfill({ json: BOISE }));
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Find your city" }).fill("harborview");

  await page.getByRole("option", { name: /Estimate “harborview”/ }).click();

  await expect(page).toHaveURL(/\/city\/estimate\?city=harborview/);
});

test("the equity switch recolours a city's barriers", async ({ page }) => {
  await page.goto("/city/chicago");
  const marker = page.locator(".af-beacon[data-equity], .af-cluster[data-equity]").first();
  await expect(marker).toBeAttached({ timeout: 30_000 });
  const colour = () =>
    marker.evaluate((element) => getComputedStyle(element).getPropertyValue("--beacon"));
  const before = await colour();

  await page.getByText("Color by equity score").click();

  await expect(page.getByRole("list", { name: "Equity score colors" })).toBeVisible();
  expect(await colour()).not.toBe(before);
});
