import { expect, test, type Page } from "@playwright/test";

const MAP_LOAD_TIMEOUT_MS = 20_000;
/** Longer than the flight, so a camera that carried on would have moved by then. */
const PAST_FLIGHT_MS = 2500;
/** After that the camera must be at rest. */
const STILL_MS = 1000;

type Interruption = "scroll" | "drag" | "skip";

// Headless Chromium draws WebGL in software; a small map keeps enough frames in a 2 s flight.
test.use({ viewport: { width: 640, height: 640 } });

const skipButton = (page: Page) => page.getByRole("button", { name: "Skip animation" });

/**
 * Opens the city and interrupts the camera the moment it takes off. It runs in the page because a
 * click sent from outside can reach a slow machine only after the flight has landed.
 */
async function openAndInterrupt(page: Page, interruption: Interruption): Promise<void> {
  await page.addInitScript((kind) => {
    const interrupt = (skip: HTMLButtonElement) => {
      if (kind === "skip") return skip.click();
      const canvas = document.querySelector<HTMLElement>(".maplibregl-canvas")!;
      const box = canvas.getBoundingClientRect();
      const at = (step: number) => ({
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons: 1,
        clientX: box.x + box.width / 2 + step * 15,
        clientY: box.y + box.height / 2 + step * 5,
      });
      if (kind === "scroll") {
        canvas.dispatchEvent(new WheelEvent("wheel", { ...at(0), deltaY: 40 }));
        return;
      }
      canvas.dispatchEvent(new MouseEvent("mousedown", at(0)));
      for (const step of [1, 2, 3, 4]) canvas.dispatchEvent(new MouseEvent("mousemove", at(step)));
      canvas.dispatchEvent(new MouseEvent("mouseup", { ...at(4), buttons: 0 }));
    };
    new MutationObserver((_, observer) => {
      const skip = [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Skip animation",
      );
      if (!skip) return;
      observer.disconnect();
      document.documentElement.dataset.interrupted = kind;
      interrupt(skip);
    }).observe(document, { childList: true, subtree: true });
  }, interruption);
  await page.goto("/city/dc");
  await expect(page.locator(`html[data-interrupted="${interruption}"]`)).toBeAttached({
    timeout: MAP_LOAD_TIMEOUT_MS,
  });
  await expect(skipButton(page)).toBeHidden();
}

async function expectCityLoaded(page: Page): Promise<void> {
  await expect(page.getByText("Showing 40 of 40 imported barriers.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^View details for/ })).toHaveCount(40);
  // Each barrier has a marker of its own or is counted in a group's number.
  await expect
    .poll(async () => {
      const grouped = await page.locator(".af-cluster").allTextContents();
      const alone = await page.locator("[data-barrier-id]").count();
      return grouped.reduce((sum, count) => sum + Number(count), alone);
    })
    .toBe(40);
  await page.getByRole("tab", { name: "Places" }).click();
  for (const place of ["Healthcare", "Schools", "Groceries"])
    await expect(
      page.getByRole("button", { name: new RegExp(`^${place} ?, [1-9]\\d* in this view`) }),
    ).toBeVisible({ timeout: MAP_LOAD_TIMEOUT_MS });
}

for (const gesture of ["scroll", "drag"] as const) {
  test(`a ${gesture} mid-flight stops the camera there and the city still loads`, async ({
    page,
  }) => {
    await openAndInterrupt(page, gesture);

    // All 40 share one group only from far out; at the landing they split into several.
    const group = page.getByRole("button", { name: /^40 barriers close together/ });
    await expect(group).toBeVisible();
    await page.waitForTimeout(PAST_FLIGHT_MS);
    const stopped = await group.boundingBox();
    await page.waitForTimeout(STILL_MS);
    expect(await group.boundingBox()).toEqual(stopped);
    await expectCityLoaded(page);
  });
}

test("Skip animation lands at once with the city loaded", async ({ page }) => {
  await openAndInterrupt(page, "skip");

  await expect(page.getByRole("button", { name: /^40 barriers close together/ })).toHaveCount(0);
  await expectCityLoaded(page);
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("the city opens on the landing view without a flight", async ({ page }) => {
    await page.goto("/city/dc");

    await expectCityLoaded(page);
    await expect(skipButton(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^40 barriers close together/ })).toHaveCount(0);
  });
});
