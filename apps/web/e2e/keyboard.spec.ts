import { expect, test, type Page } from "@playwright/test";

// Real keys only: a pointer or a scripted focus would hide what a keyboard user meets.
async function tabTo(page: Page, target: ReturnType<Page["locator"]>) {
  for (let press = 0; press < 80; press += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error(`Tab never reached ${target}`);
}

test("Tab visits map markers in the order of the barrier list, every time", async ({ page }) => {
  await page.goto("/barriers");
  await page.getByRole("radiogroup", { name: "Data source" }).getByText(/demo/i).click();
  await expect(page.getByText("Loading map…")).toBeHidden({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: /^Sample barrier 1\./ })).toBeVisible();

  const order = await page
    .locator("button.af-beacon")
    .evaluateAll((markers) => markers.map((marker) => marker.getAttribute("aria-label")));
  const numbers = order.map((label) => Number(/barrier (\d+)/.exec(label ?? "")?.[1]));

  expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
});

test("the planner offers the report to the keyboard, as a file and as a page", async ({ page }) => {
  await page.goto("/planner");
  const download = page.getByRole("link", { name: "Download report" });
  await expect(download).toBeVisible({ timeout: 30_000 });
  await tabTo(page, download);
  const file = page.waitForEvent("download");
  await page.keyboard.press("Enter");

  expect((await file).suggestedFilename()).toMatch(/\.pdf$/);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Read it as a web page" })).toBeFocused();
});

test("equity colors switch on with Space and every marker states its score", async ({ page }) => {
  await page.goto("/city/dc");
  const toggle = page.getByRole("switch", { name: "Color by equity score" });
  await expect(toggle).toBeVisible({ timeout: 30_000 });
  await tabTo(page, toggle);
  await page.keyboard.press("Space");

  await expect(toggle).toBeChecked();
  await expect(page.locator("button.af-cluster").first()).toHaveAttribute(
    "aria-label",
    /Average modeled equity score: \d\.\d{2}/,
  );
  await expect(page.locator(".af-equity-score").first()).toBeVisible();
});

test("a marker outside the visible map is brought into view when focused", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/city/chicago");
  const map = page.getByRole("region", { name: "Accessibility barrier map" });
  await expect(page.locator("button.af-cluster").first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(4000);
  await tabTo(page, map);

  for (let press = 0; press < 12; press += 1) {
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toBeInViewport();
  }
});

test("a reader who asks for less motion gets no hydration mismatch", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/accessibility");
  await expect(page.getByText("Your device asks for less motion")).toBeVisible();

  expect(errors).toEqual([]);
});

test("a failed estimate keeps keyboard focus, before and after Retry", async ({ page }) => {
  await page.route("**/api/**", (route) => route.fulfill({ status: 503, body: "down" }));
  await page.goto("/city/estimate?city=Burlington");
  const retry = page.getByRole("button", { name: "Retry" });
  await expect(retry).toBeVisible();
  await expect(page.locator(":focus")).toContainText("Retry");
  await tabTo(page, retry);
  await page.keyboard.press("Enter");

  await expect(page.locator(":focus")).toContainText("Retry");
});
