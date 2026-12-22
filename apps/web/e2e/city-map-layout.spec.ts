import { expect, test } from "@playwright/test";

const MAP_LOAD_TIMEOUT_MS = 30_000;

for (const { width, height, isBeside } of [
  { width: 1440, height: 900, isBeside: true },
  { width: 1024, height: 900, isBeside: false },
  { width: 390, height: 844, isBeside: false },
]) {
  test(`city map and barrier details fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/city/seattle");
    await expect(page.getByText("Loading map…")).toBeHidden({ timeout: MAP_LOAD_TIMEOUT_MS });

    await page
      .getByRole("button", { name: /^View details for/ })
      .first()
      .click();
    const panel = page.getByRole("region", { name: /^Project Sidewalk label/ });
    await expect(panel).toBeVisible();
    // It springs in a little past its place, so it is measured at rest.
    await panel.evaluate((el) => Promise.all(el.getAnimations().map(({ finished }) => finished)));

    const map = (await page
      .getByRole("region", { name: "Accessibility barrier map" })
      .boundingBox())!;
    const box = (await panel.boundingBox())!;
    if (isBeside) expect(box.x).toBeGreaterThanOrEqual(map.x + map.width);
    else {
      expect(Math.round(box.y + box.height)).toBe(height);
      expect(box.height).toBeLessThanOrEqual(height / 2 + 1);
    }
    const facts = panel.getByRole("group", { name: "Barrier facts" });
    expect(await facts.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    // Nothing in the page is cut off at either side.
    const cut = await page.locator("main").evaluate((main) =>
      [...main.querySelectorAll("*")]
        .filter((el) => !el.closest(".maplibregl-map, .sr-only"))
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 2 && (r.left < 0 || r.right > window.innerWidth + 1)),
    );
    expect(cut).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  });
}
