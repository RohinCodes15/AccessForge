import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SECTION = 'section[aria-labelledby="steps-heading"]';
/** The smallest window that holds a whole step is 528 px high. */
const HOLD_A_STEP = [
  { width: 1440, height: 780 },
  { width: 1280, height: 600 },
  { width: 1024, height: 720 },
  { width: 768, height: 1024 },
  { width: 390, height: 664 },
];
const TOO_SHORT = { width: 1280, height: 500 };

const section = (page: Page) => page.locator(SECTION);
const step = (page: Page, name: string) =>
  section(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, level: 3 }) });
const press = async (page: Page, ...keys: string[]) => {
  for (const key of keys) await page.keyboard.press(key);
};
const expectNoViolations = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .include(SECTION)
    .withTags(WCAG_TAGS)
    .analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
};

// Without a graphics chip the city at the top would take most of the browser's time.
test.beforeEach(({ page }) => page.route("**/city-models/*.json", (route) => route.abort()));

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test.describe(`motion: ${reducedMotion}`, () => {
    test.use({ reducedMotion });

    test("one report goes all the way by keyboard alone, and each step passes axe", async ({
      page,
    }) => {
      await page.goto("/");
      const button = (name: string) => section(page).getByRole("button", { name });

      await test.step("report", async () => {
        await button("1 Report").focus();
        await press(page, "Enter", "Tab", "Tab", "Tab");
        await expect(button("Take the photo")).toBeFocused();
        await press(page, "Enter", "Enter");
        await expect(section(page).getByText(/marked unverified/)).toBeVisible();
        await expect(step(page, "Report")).toHaveCSS("opacity", "1");
        await expectNoViolations(page);
      });

      await test.step("verify", async () => {
        await press(page, "Tab");
        await expect(button("Next: Verify")).toBeFocused();
        await press(page, "Enter", "Tab");
        await expect(button("Verify report")).toBeFocused();
        await press(page, "Enter");
        await expect(section(page).getByText(/Missing curb ramp: verified/)).toBeVisible();
        await expect(step(page, "Verify")).toHaveCSS("opacity", "1");
        await expect(step(page, "Report")).toHaveCSS("opacity", "0");
        await expectNoViolations(page);
      });

      await test.step("plan", async () => {
        await press(page, "Tab", "Tab", "Enter", "Tab");
        const slider = section(page).getByRole("slider", { name: "Repair budget" });
        await expect(slider).toBeFocused();
        await press(page, "End");
        await expect(slider).toHaveAttribute("aria-valuetext", "$10,000, 2 of 2 trips open");
        await expect(step(page, "Plan")).toHaveCSS("opacity", "1");
        await expectNoViolations(page);
      });
    });
  });
}

for (const viewport of HOLD_A_STEP) {
  test.describe(`${viewport.width} by ${viewport.height}`, () => {
    test.use({ viewport });

    test("every step fits into the window with all that can be used", async ({ page }) => {
      await page.goto("/");
      for (const name of ["Report", "Verify", "Plan"]) {
        await section(page)
          .getByRole("button", { name: `${name}`, exact: false })
          .first()
          .click();
        await expect(step(page, name)).toHaveCSS("opacity", "1");
        for (const control of await step(page, name)
          .locator("button:visible, a:visible, input:visible")
          .all())
          await expect(control).toBeInViewport({ ratio: 1 });
      }
    });

    test("a finished step shows the way on, clear of everything else", async ({ page }) => {
      await page.goto("/");
      const button = (name: string) => section(page).getByRole("button", { name });
      for (const { name, acts, next } of [
        { name: "Report", acts: ["Take the photo", "Drop the pin"], next: "Next: Verify" },
        { name: "Verify", acts: ["Verify report"], next: "Next: Plan" },
      ]) {
        await button(name).first().click();
        await expect(step(page, name)).toHaveCSS("opacity", "1");
        // By key: a click that is tried again scrolls the page, and the step out of view.
        for (const act of acts) await button(act).press("Enter");
        await expect(button(next)).toBeInViewport({ ratio: 1 });
        const link = step(page, name).getByRole("link");
        await expect(link).toBeInViewport({ ratio: 1 });
        // It springs up to its full size first.
        await expect
          .poll(async () => {
            const [way, other] = [await button(next).boundingBox(), await link.boundingBox()];
            return way!.width > 100 && way!.x + way!.width <= other!.x;
          })
          .toBe(true);
        await button(next).press("Enter");
      }
      await expect(step(page, "Plan")).toHaveCSS("opacity", "1");
    });
  });
}

test.describe("a window too short to hold a step", () => {
  test.use({ viewport: TOO_SHORT });

  test("shows all three one beside the other, and does not stop the page", async ({ page }) => {
    await page.goto("/");
    await section(page).scrollIntoViewIfNeeded();

    const tops: number[] = [];
    for (const name of ["Report", "Verify", "Plan"]) {
      const heading = page.getByRole("heading", { name, level: 3, exact: true });
      await expect(step(page, name)).toHaveCSS("opacity", "1");
      tops.push((await heading.boundingBox())!.y);
    }
    expect(new Set(tops.map(Math.round)).size).toBe(1);
    await expect(section(page).locator("[data-paced]")).toHaveCount(0);
  });
});
