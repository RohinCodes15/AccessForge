import { expect, test, type Page } from "@playwright/test";

/** Long, and has the footer with links to every page. */
const LONG_PAGE = "/whats-new";
/** How long the new page is watched, in case something moves it after it has come up. */
const WATCH_MS = 600;

/**
 * Follows the first link to `href` from the very bottom of the page. Returns how far down the new
 * page ever stood, from the first frame it shows.
 */
const followFromBottom = (page: Page, href: string) =>
  page.evaluate(
    async ([href, watchMs]) => {
      const frame = () => new Promise<number>(requestAnimationFrame);
      // Next keeps a page that was left, hidden.
      const title = () =>
        [...document.querySelectorAll("main h1")].find((heading) => heading.getClientRects().length)
          ?.textContent;
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
      await frame();
      if (window.scrollY === 0) throw new Error("The page is too short to test with");
      const before = title();
      document.querySelector<HTMLElement>(`a[href="${href}"]`)!.click();
      while (location.pathname !== href || !title() || title() === before) await frame();
      let lowest = window.scrollY;
      for (const start = performance.now(); performance.now() - start < watchMs; await frame())
        lowest = Math.max(lowest, window.scrollY);
      return lowest;
    },
    [href, WATCH_MS] as const,
  );

test("every link in the footer opens its page at the top", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(LONG_PAGE);
  const links = await page
    .locator('footer a[href^="/"]')
    .evaluateAll((all) => [...new Set(all.map((link) => link.getAttribute("href")!))]);
  const others = links.filter((href) => href !== LONG_PAGE);
  expect(others.length).toBeGreaterThan(8);

  for (const href of others) {
    await page.goto(LONG_PAGE);
    expect.soft(await followFromBottom(page, href), href).toBe(0);
  }
});

test("a city opens at the top, from the home page and from another city", async ({ page }) => {
  await page.goto("/");
  expect(await followFromBottom(page, "/city/dc")).toBe(0);
  expect(await followFromBottom(page, "/city/seattle")).toBe(0);
});

test("a page that is missing says so at the top", async ({ page }) => {
  await page.goto(LONG_PAGE);
  await page.evaluate(() => {
    // No link on the site leads to a missing page, so the router is asked for one.
    const next = (window as unknown as { next: { router: { push: (href: string) => void } } }).next;
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    next.router.push("/city/nowhere");
  });

  await expect(page.getByRole("heading", { level: 1, name: "not on our map" })).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
