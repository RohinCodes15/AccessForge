import { expect, test, type Page } from "@playwright/test";

const DESKTOP = { width: 1440, height: 900 };
/** Longer than any glide needs to come to rest. */
const REST_MS = 1_500;
/** One scroll plays each of these to the end of its section. They follow one another. */
const STORIES = ["block-story-heading", "story-heading", "steps-heading"] as const;
/** Longer than the longest of them plays. */
const PLAYED = { timeout: 25_000 };
/** What a hard flick on a trackpad sends, one step a frame: 3500 px in about a second. */
const FLICK = Array.from({ length: 60 }, (_, step) => Math.round(250 * Math.exp(-step / 14)));

const scrolled = (page: Page) => page.evaluate(() => window.scrollY);
const jumpTo = async (page: Page, y: number) => {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
  await page.waitForTimeout(100);
};
/** Where the page stands at the start of a story, and once the whole section has been seen. */
const placeOf = (page: Page, heading: string) =>
  page.locator(`section[aria-labelledby="${heading}"]`).evaluate((section) => {
    const { top } = section.querySelector("[data-paced]")!.getBoundingClientRect();
    const { bottom } = section.getBoundingClientRect();
    return { from: top + window.scrollY, end: bottom + window.scrollY - window.innerHeight };
  });
const expectAt = (page: Page, y: number, options?: { readonly timeout: number }) =>
  expect.poll(async () => Math.abs((await scrolled(page)) - y), options).toBeLessThan(2);
/**
 * Turns the wheel from inside the page, so that a slow test browser cannot stretch it. Returns how
 * many seconds it took.
 */
const turnWheel = (page: Page, steps: readonly number[]) =>
  page.evaluate(async (deltas) => {
    const startedAt = performance.now();
    for (const [turn, deltaY] of deltas.entries()) {
      const event = new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true });
      // A busy page gets to a real wheel's events late, but each still has the right time.
      Object.defineProperty(event, "timeStamp", { value: startedAt + turn * 16 });
      document.body.dispatchEvent(event);
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
    return (performance.now() - startedAt) / 1000;
  }, steps);
const open = async (page: Page, path = "/") => {
  await page.goto(path);
  await expect(page.locator("html.lenis")).toBeAttached();
  await page.mouse.move(DESKTOP.width / 4, DESKTOP.height / 2);
};

test.use({ viewport: DESKTOP });
// Without a graphics chip the city at the top would take most of the browser's time.
test.beforeEach(({ page }) => page.route("**/city-models/*.json", (route) => route.abort()));

for (const path of ["/", "/whats-new"]) {
  test(`the wheel glides down ${path} in many small steps`, async ({ page }) => {
    await open(page, path);
    await page.evaluate(() => {
      const places: number[] = [];
      Object.assign(window, { places });
      window.addEventListener("scroll", () => places.push(window.scrollY));
    });

    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(REST_MS);

    const places = await page.evaluate(() => (window as unknown as { places: number[] }).places);
    expect(places.length).toBeGreaterThan(8);
    expect(places).toEqual(places.toSorted((a, b) => a - b));
    expect(places.at(-1)).toBeCloseTo(400, -1);
  });
}

for (const heading of STORIES) {
  test(`one scroll plays all of "${heading}", and nothing skips it`, async ({ page }) => {
    test.setTimeout(60_000);
    await open(page);
    const { from, end } = await placeOf(page, heading);
    await jumpTo(page, from - DESKTOP.height);

    await turnWheel(page, FLICK);
    await page.waitForTimeout(REST_MS);
    const early = await scrolled(page);
    expect(early).toBeLessThan(end - 100);

    await turnWheel(page, FLICK);
    await turnWheel(
      page,
      FLICK.map((delta) => -delta),
    );
    const later = await scrolled(page);
    expect(later).toBeGreaterThan(early);
    expect(later).toBeLessThan(end - 100);

    await expectAt(page, end, PLAYED);
    await page.waitForTimeout(REST_MS);
    await expectAt(page, end);
  });
}

test("the next scroll goes on to the next section, and one back to the start", async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  const [first, second, third] = [
    await placeOf(page, STORIES[0]),
    await placeOf(page, STORIES[1]),
    await placeOf(page, STORIES[2]),
  ];

  await test.step("on to the next story", async () => {
    await jumpTo(page, first.end);
    await turnWheel(page, FLICK);
    await expectAt(page, second.end, PLAYED);
  });

  await test.step("back to the start, and to the one before", async () => {
    await turnWheel(
      page,
      FLICK.map((delta) => -delta),
    );
    await expectAt(page, second.from);
    await page.waitForTimeout(500);
    await turnWheel(
      page,
      FLICK.map((delta) => -delta),
    );
    await expectAt(page, first.from);
  });

  await test.step("out of the last one", async () => {
    await jumpTo(page, third.end);
    await turnWheel(page, FLICK);
    await page.waitForTimeout(REST_MS);
    await expectAt(page, third.end + DESKTOP.height);
  });
});

test("all of a story has happened once its scroll is over", async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  const { from, end } = await placeOf(page, "steps-heading");
  await jumpTo(page, from);
  await turnWheel(page, FLICK);
  await expectAt(page, end, PLAYED);

  await expect(page.getByRole("button", { name: "3 Plan" })).toHaveAttribute(
    "aria-current",
    "step",
  );
  await expect(page.getByText("$8,971 spent, 2 of 2 trips open.")).toBeVisible();
});

test("someone who never lets go of the wheel is not held for long", async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  const { end } = await placeOf(page, "steps-heading");
  await jumpTo(page, end - 200);

  await turnWheel(page, Array<number>(300).fill(120));

  expect(await scrolled(page)).toBeGreaterThan(end + 400);
});

test("a key stops a story, and the next scroll plays the rest", async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  const { from, end } = await placeOf(page, "steps-heading");
  await jumpTo(page, from);
  await turnWheel(page, FLICK);

  await page.keyboard.press("Shift");
  const stopped = await scrolled(page);
  await page.waitForTimeout(REST_MS);
  await expectAt(page, stopped);
  expect(stopped).toBeLessThan(end - 200);

  await turnWheel(page, FLICK);
  await expectAt(page, end, PLAYED);
});

test("keys and jumps have the last word in the middle of a glide", async ({ page }) => {
  await open(page);
  const { from } = await placeOf(page, "block-story-heading");

  await test.step("a page down goes a whole page down, in the story too", async () => {
    await jumpTo(page, from + 300);
    await turnWheel(page, FLICK.slice(0, 10));
    const before = await scrolled(page);
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(REST_MS);
    expect(await scrolled(page)).toBeGreaterThan(before + 600);
  });

  await test.step("the end is the end", async () => {
    await turnWheel(page, FLICK.slice(0, 10));
    await page.keyboard.press("End");
    await expect
      .poll(() => page.evaluate(() => document.body.scrollHeight - innerHeight - scrollY))
      .toBeLessThan(2);
  });

  await test.step("a scenario that was chosen stays chosen", async () => {
    const scenario = page.getByRole("radio", { name: "Fix one corner" });
    await scenario.evaluate((radio) => radio.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(100);
    await turnWheel(page, FLICK.slice(0, 10));
    await scenario.evaluate((radio: HTMLElement) => radio.click());
    await page.waitForTimeout(REST_MS);
    await expect(scenario).toBeChecked();
  });
});

test("an open dialog keeps the wheel to itself", async ({ page }) => {
  await open(page);
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.hover();

  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(500);

  expect(await scrolled(page)).toBe(0);

  await page.keyboard.press("Escape");
  const { from } = await placeOf(page, "steps-heading");
  await jumpTo(page, from);
  await page.keyboard.press("ControlOrMeta+k");
  await dialog.hover();
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(500);
  await expectAt(page, from);
});

test("gliding goes on after leaving the page and coming back", async ({ page }) => {
  await open(page);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(REST_MS);

  await page.getByRole("link", { name: "Repair planner" }).first().click();
  await expect(page).toHaveURL("/planner");
  // The planner has a map that answers to the wheel, so nothing glides there.
  await expect(page.locator("html.lenis")).not.toBeAttached();

  await page.goBack();
  await expect(page.locator("html.lenis")).toBeAttached();
  await expect.poll(() => scrolled(page)).toBeGreaterThan(300);
  const before = await scrolled(page);
  await turnWheel(page, [300]);
  await expect.poll(() => scrolled(page)).toBeGreaterThan(before + 250);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("leaves the wheel to the browser", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("html.lenis")).not.toBeAttached();
    await page.mouse.move(DESKTOP.width / 4, DESKTOP.height / 2);
    await page.mouse.wheel(0, 3000);
    await expect.poll(() => scrolled(page)).toBe(3000);
  });
});
