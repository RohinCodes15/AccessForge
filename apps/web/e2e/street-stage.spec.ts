import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const READY = { timeout: 20_000 };
const STORY = 'section[aria-labelledby="block-story-heading"]';
const stage = (page: Page) => page.locator(`${STORY} canvas`);
const controls = (page: Page) => page.locator(STORY);
const passage = (page: Page, name: string) => page.getByRole("heading", { name, level: 3 });
// The site draws the street in 3D only on a graphics chip, so these tests need one too.
// They take turns, and without a trace: recording every frame of a 3D scene stalls the browser.
test.describe.configure({ mode: "default" });
test.skip(process.platform !== "darwin", "Needs a browser that draws on a graphics chip");
test.use({
  trace: "off",
  channel: "chromium",
  launchOptions: { args: ["--use-angle=metal", "--enable-gpu"] },
});

/** Where the phone of "how it works" stands in its picture. */
const phoneIn = async (canvas: Locator) => {
  const { width, height } = (await canvas.boundingBox())!;
  return { x: width * 0.36, y: height * 0.5 };
};
const openStreet = async (page: Page) => {
  await page.goto("/");
  await page
    .getByRole("heading", { name: "Three small barriers can end a trip" })
    .scrollIntoViewIfNeeded();
  await expect(stage(page)).toHaveAttribute("data-street", /moving|still/, READY);
};

test("the street loads in 3D and the story still plays by scrolling", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  await openStreet(page);

  await passage(page, "48 people reconnected").scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 700);

  await expect(page.getByText("$8,971", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the wheel over the street scrolls the page", async ({ page }) => {
  await openStreet(page);
  await stage(page).hover();
  const before = await page.evaluate(() => window.scrollY);

  await page.mouse.wheel(0, 100);

  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 90);
});

test("its controls work by keyboard and pass axe", async ({ page }) => {
  await openStreet(page);
  const surprise = controls(page).getByRole("button", { name: "Surprise me" });

  await surprise.focus();
  await page.keyboard.press("Enter");
  await expect(surprise).toBeFocused();

  const results = await new AxeBuilder({ page }).include(STORY).withTags(WCAG_TAGS).analyze();
  expect(results.violations.map(({ id }) => id)).toEqual([]);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("shows a still street that can only be turned", async ({ page }) => {
    await openStreet(page);

    await expect(stage(page)).toHaveAttribute("data-street", "still");
    await expect(
      controls(page).getByRole("button", { name: "Turn the street left" }),
    ).toBeVisible();
    await expect(
      controls(page).getByRole("button", { name: /Pause the street|Surprise me/ }),
    ).toHaveCount(0);
  });
});

test("without a graphics chip the flat drawing tells the story", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await page
    .getByRole("heading", { name: "Three small barriers can end a trip" })
    .scrollIntoViewIfNeeded();

  await expect(stage(page)).toHaveAttribute("data-street", "drawing");
  await expect(page.getByRole("button", { name: "Surprise me" })).toHaveCount(0);
});

/** Notes, in every frame from the first one on, each flat drawing that can be seen. */
const watchForFlatDrawings = (page: Page) =>
  page.addInitScript(() => {
    const seen = new Set<string>();
    Object.assign(window, { flatDrawings: seen });
    const FLAT = '[data-stand-in], section[aria-labelledby="steps-heading"] li > div:first-child';
    requestAnimationFrame(function look() {
      for (const drawing of document.querySelectorAll(FLAT))
        if (drawing.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
          seen.add(`${location.pathname}: ${drawing.closest("section, header, form")?.className}`);
      requestAnimationFrame(look);
    });
  });
const flatDrawings = (page: Page) =>
  page.evaluate(() => [...(window as unknown as { flatDrawings: Set<string> }).flatDrawings]);

test("no page shows a flat drawing first and its 3D scene after", async ({ page }) => {
  test.setTimeout(90_000);
  await watchForFlatDrawings(page);
  const street = page.locator("main header canvas").filter({ visible: true });
  const go = (path: string) =>
    page.locator(`footer a[href="${path}"]`).filter({ visible: true }).click();
  const isDrawn = () => expect(street).toHaveAttribute("data-street", "moving", READY);

  await page.goto("/report");
  await isDrawn();
  await go("/planner");
  await page.waitForURL("**/planner");
  await isDrawn();
  await page.goBack();
  await page.waitForURL("**/report");
  await isDrawn();
  expect(await flatDrawings(page)).toEqual([]);

  await page.goto("/");
  for (const name of ["block-story", "story", "steps", "pitch"]) {
    const scene = page.locator(`section[aria-labelledby="${name}-heading"]`);
    await scene.scrollIntoViewIfNeeded();
    await expect(scene.locator("canvas").first()).toHaveAttribute("data-street", "moving", READY);
  }
  expect(await flatDrawings(page)).toEqual([]);
});

/** Every other place where a page draws one of the site's 3D scenes. */
const SCENES = [
  { what: "the one-ramp trip", path: "/", within: 'section[aria-labelledby="story-heading"]' },
  { what: "how it works", path: "/", within: 'section[aria-labelledby="steps-heading"]' },
  { what: "the home page's end", path: "/", within: 'section[aria-labelledby="pitch-heading"]' },
  { what: "a page header", path: "/planner", within: "main header" },
  {
    what: "the planner's story",
    path: "/planner",
    within: 'section[aria-labelledby="planner-network-heading"]',
  },
  { what: "the trip form", path: "/trips", within: "form" },
  {
    what: "the accessibility promises",
    path: "/accessibility",
    within: 'section[aria-labelledby="promises-heading"]',
  },
] as const;

for (const { what, path, within } of SCENES) {
  test(`${what} is drawn in 3D and passes axe`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    page.on("console", (message) => {
      if (message.type() === "error" && /3D street|WebGL/.test(message.text()))
        errors.push(message.text());
    });
    // Without a catalog the trips page shows its form with examples, whatever the database holds.
    if (path === "/trips")
      await page.route(/\/api\/.*trips/, (route) => route.fulfill({ status: 503, body: "{}" }));
    await page.goto(path);
    const scene = page.locator(within).first();
    await scene.scrollIntoViewIfNeeded();

    await expect(scene.locator("canvas").first()).toHaveAttribute("data-street", "moving", READY);

    const results = await new AxeBuilder({ page }).include(within).withTags(WCAG_TAGS).analyze();
    expect(results.violations.map(({ id }) => id)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("the repairs still decide how far the trip gets", async ({ page }) => {
  await page.goto("/");
  const story = page.locator('section[aria-labelledby="story-heading"]');
  await story.scrollIntoViewIfNeeded();
  await expect(story.locator("canvas")).toHaveAttribute("data-street", "moving", READY);

  const summary = story.locator("figcaption p").first();
  const before = await summary.innerText();

  await story.getByRole("group").getByText("Fix both corners").click();

  // The picture's text alternative is this sentence, so it has to follow the 3D trip.
  await expect(summary).not.toHaveText(before);
  await expect(story.getByRole("img", { name: await summary.innerText() })).toBeAttached();
});

test("the steps can be worked by hand in the picture", async ({ page }) => {
  await page.goto("/");
  const section = page.locator('section[aria-labelledby="steps-heading"]');
  await section.getByRole("button", { name: "1 Report" }).click();
  const canvas = section.locator("canvas");
  await expect(canvas).toHaveAttribute("data-street", "moving", READY);

  // The phone rises first, and then its shutter can be pressed.
  await expect(async () => {
    await canvas.click({ position: await phoneIn(canvas), timeout: 1_000 });
    await expect(section.getByRole("button", { name: "Drop the pin" })).toBeVisible({
      timeout: 500,
    });
  }).toPass(READY);
});

test("someone who never lets the page rest still finds the steps in 3D", async ({ page }) => {
  // The stories before it play to their end first.
  test.setTimeout(120_000);
  await page.goto("/");
  await expect(page.locator("html.lenis")).toBeAttached();
  await page.evaluate(() => {
    const turn = { deltaY: 100, bubbles: true, cancelable: true };
    setInterval(() => document.body.dispatchEvent(new WheelEvent("wheel", turn)), 16);
  });

  const canvas = page.locator('section[aria-labelledby="steps-heading"] canvas');
  await expect(canvas).toBeInViewport({ timeout: 90_000 });

  await expect(canvas).toHaveAttribute("data-street", "moving", READY);
});

test("many pages in one tab never run out of 3D", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (/Too many active WebGL|CONTEXT_LOST/.test(message.text())) warnings.push(message.text());
  });
  await page.goto("/");
  // Twice round: the pages already visited stay in the document, hidden, and must let go of theirs.
  const round = ["/planner", "/routes", "/trips", "/credits", "/accessibility", "/whats-new"];
  for (const path of [...round, ...round]) {
    await page.locator(`footer a[href="${path}"]`).filter({ visible: true }).click();
    await page.waitForURL(`**${path}`);
    const street = page.locator("main header canvas").filter({ visible: true });
    await expect(street).toHaveAttribute("data-street", "moving", READY);
  }
  await expect(page.locator("canvas[data-street=moving]").filter({ visible: false })).toHaveCount(
    0,
  );
  expect(warnings).toEqual([]);
});

test("a page left from its top still has its street on return", async ({ page }) => {
  const street = page.locator("main header canvas").filter({ visible: true });
  const go = (path: string) =>
    page.locator(`header nav a[href="${path}"]`).filter({ visible: true }).first().click();
  await page.goto("/planner");
  await expect(street).toHaveAttribute("data-street", "moving", READY);
  await go("/routes");
  await page.waitForURL("**/routes");
  await expect(street).toHaveAttribute("data-street", "moving", READY);

  await go("/planner");
  await page.waitForURL("**/planner");
  await expect(street).toHaveAttribute("data-street", "moving", READY);

  await page.goBack();
  await page.waitForURL("**/routes");
  await expect(street).toHaveAttribute("data-street", "moving", READY);
});

test("the home city is still there after the Back button", async ({ page }) => {
  const city = page.locator("canvas[data-scene]").filter({ visible: true });
  await page.goto("/");
  await expect(city).toHaveAttribute("data-scene", "moving", READY);
  await page.locator('header nav a[href="/planner"]').filter({ visible: true }).first().click();
  await page.waitForURL("**/planner");

  await page.goBack();
  await page.waitForURL(({ pathname }) => pathname === "/");

  await expect(city).toHaveAttribute("data-scene", "moving", READY);
  // A canvas that lost its context is a white sheet over half the page, and one that was never
  // drawn on still has the size every canvas starts with.
  expect(
    await city.evaluate((canvas: HTMLCanvasElement) => ({
      isLost: canvas.getContext("webgl2")!.isContextLost(),
      isDrawn: canvas.width !== 300,
    })),
  ).toEqual({ isLost: false, isDrawn: true });
});
