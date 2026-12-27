import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { NAV_ITEMS, REPORT_HREF } from "../src/lib/navigation";

const VIEWPORT_WIDTHS = [320, 375, 390, 768, 1024, 1440] as const;
const VIEWPORT_HEIGHT = 800;
/** From here on the bar shows its links, and no menu button. */
const BAR_LINKS_FROM = 1024;
const DESKTOP_WIDTH = 1440;
const MOBILE_WIDTH = 375;
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

for (const width of VIEWPORT_WIDTHS) {
  test.describe(`${width}px viewport`, () => {
    test.use({ viewport: { width, height: VIEWPORT_HEIGHT } });

    for (const item of NAV_ITEMS) {
      test(`${item.href} has no horizontal overflow or axe violations`, async ({ page }) => {
        await page.goto(item.href);

        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
          item.heading ?? item.label,
        );
        expect(await horizontalOverflow(page)).toBe(0);
        // The bar is fixed, so what it cuts off does not count as overflow.
        await expect(page.getByRole("button", { name: "Search pages" })).toBeInViewport({
          ratio: 1,
        });
        if (width < BAR_LINKS_FROM) {
          await expect(page.getByRole("button", { name: "Menu" })).toBeInViewport({ ratio: 1 });
        }
        // Entrance fades blend colours mid-animation; check contrast on the settled page.
        await page.waitForFunction(() =>
          document
            .getAnimations()
            // Scroll-linked headings count as running until the page is scrolled past them.
            .filter((animation) => animation.timeline instanceof DocumentTimeline)
            .every((animation) => animation.playState !== "running"),
        );
        const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
        expect(results.violations.map((violation) => violation.id)).toEqual([]);
      });
    }
  });
}

for (const path of ["/planner", "/routes", "/report", "/verify"]) {
  test(`the wheel scrolls ${path} past the map inside it`, async ({ page }) => {
    await page.goto(path);
    await page.locator(".maplibregl-canvas").hover();
    const start = await page.evaluate(() => window.scrollY);

    await page.mouse.wheel(0, 300);

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(start);
  });
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("says why the map and reports stay on Loading", async ({ page }) => {
    await page.goto("/barriers");

    await expect(
      page.getByText(/maps, reports, and planning tools need JavaScript/i),
    ).toBeVisible();
  });
});

test.describe("desktop navigation", () => {
  test.use({ viewport: { width: DESKTOP_WIDTH, height: VIEWPORT_HEIGHT } });

  test("the bar and its More menu reach every section and mark the current page", async ({
    page,
  }) => {
    // One page load per section, more than the default allows.
    test.slow();
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(page.getByRole("button", { name: "Menu" })).toBeHidden();

    const more = nav.getByRole("button", { name: "More" });
    const openMore = async () => {
      if ((await more.getAttribute("aria-expanded")) === "false") await more.click();
    };

    for (const item of NAV_ITEMS) {
      if (item.href === REPORT_HREF) {
        await page.getByRole("banner").getByRole("link", { name: item.label }).click();
      } else {
        if (!item.isInBar) await openMore();
        // A menu entry is named by its title and then its description.
        await nav.getByRole("link", { name: new RegExp(`^${item.label}`) }).click();
      }

      await expect(page).toHaveURL(item.href);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(item.heading ?? item.label);
      if (item.href !== REPORT_HREF && !item.isInBar) await openMore();
      const current = page.getByRole("banner").locator('[aria-current="page"]');
      await expect(current).toHaveAccessibleName(new RegExp(`^${item.label}`));
    }
  });

  test("skip link is the first tab stop and moves focus to main content", async ({ page }) => {
    await page.goto("/");

    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Skip to main content" });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeInViewport();

    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
  });
});

test.describe("mobile navigation", () => {
  test.use({ viewport: { width: MOBILE_WIDTH, height: VIEWPORT_HEIGHT } });

  test("menu opens, navigates, and closes after choosing a link", async ({ page }) => {
    await page.goto("/");
    const menuButton = page.getByRole("button", { name: "Menu", exact: true });
    const barriersLink = page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Barriers" });
    await expect(barriersLink).toBeHidden();

    await menuButton.click();
    await expect(menuButton).toHaveAttribute("aria-expanded", "true");
    await barriersLink.click();

    await expect(page).toHaveURL("/barriers");
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");
    await expect(barriersLink).toBeHidden();
  });

  test("Escape closes the open menu", async ({ page }) => {
    await page.goto("/");
    const menuButton = page.getByRole("button", { name: "Menu", exact: true });

    await menuButton.click();
    await page.keyboard.press("Escape");

    await expect(menuButton).toHaveAttribute("aria-expanded", "false");
    await expect(menuButton).toBeFocused();
  });
});

test("the browser asks for a page anew, so an update shows on return", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.headers()["cache-control"]).toBe("no-store");
});
