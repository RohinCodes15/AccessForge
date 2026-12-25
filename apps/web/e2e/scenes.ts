import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import corridorPlan from "../src/test/corridor-plan.json" with { type: "json" };
import corridorRoute from "../src/test/corridor-route.json" with { type: "json" };

// Opens the three 3D scenes with small, fixed data. scenes-still.spec.ts looks at them without
// WebGL, scenes-live.spec.ts with a graphics chip.

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const LOAD_MS = 30_000;
export const WIDTHS = [320, 1280] as const;

const LANDMARKS = [
  { key: "osm:node/11", name: "Station" },
  { key: "osm:way/22", name: "Library" },
];

export async function openTrips(page: Page): Promise<Locator> {
  await page.route("**/api/trips", (route) =>
    route.fulfill({
      json: { data: { landmarks: LANDMARKS, trips: [] }, meta: { page: 1, limit: 20, total: 0 } },
    }),
  );
  await page.goto("/trips");
  for (const [label, { name }] of [
    ["Start landmark", LANDMARKS[0]],
    ["End landmark", LANDMARKS[1]],
  ] as const) {
    await page.getByRole("combobox", { name: label }).fill(name);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
  }
  await expect(page.getByTestId("illustrative-route")).toBeVisible();
  return page.locator("form", { has: page.getByRole("heading", { name: "Nominate a trip" }) });
}

export async function openRoute(page: Page): Promise<Locator> {
  await page.route("**/api/planning/plans?*", (route) =>
    route.fulfill({ json: { data: corridorPlan } }),
  );
  await page.route("**/api/routing/**", (route) =>
    route.fulfill({ json: { data: corridorRoute } }),
  );
  await page.goto("/routes");
  await page.getByRole("button", { name: "Check route" }).click();
  const scene = page.getByRole("region", { name: "Route visualization" });
  await expect(scene).toBeVisible({ timeout: LOAD_MS });
  return scene;
}

/** The second barrier is an uneven slab, opened from the list as a keyboard visitor would. */
export async function openBarrier(page: Page): Promise<Locator> {
  await page.goto("/barriers");
  await page.getByRole("radiogroup", { name: "Data source" }).getByText(/demo/i).click();
  const open = page.getByRole("button", { name: "View details for Sample barrier 2" });
  await expect(open).toBeVisible({ timeout: LOAD_MS });
  await open.focus();
  await page.keyboard.press("Enter");
  const cutaway = page.getByRole("region", { name: "Illustrative curb cutaway" });
  await expect(cutaway).toBeVisible();
  return cutaway;
}

export async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

/** Tabs on from what has the focus until the target has it, and checks that it shows. */
export async function tabOnTo(page: Page, target: Locator, most = 12): Promise<void> {
  for (let presses = 0; presses < most; presses += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) break;
  }
  await expect(target).toBeFocused();
  expect(await target.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe(
    "none",
  );
}

const REPORT_STATES = ["unverified", "repair_planned", "rejected"];

/** The review page with one report at each of three stages, none of them real. */
export async function openVerify(page: Page): Promise<Locator> {
  const reports = REPORT_STATES.map((state, index) => ({
    id: `9b647da6-eae7-47f5-9e14-e5331217cff${index}`,
    type: "obstruction",
    description: `Test report ${index}`,
    severity: 3,
    state,
    location: { longitude: -121.9886 + index * 0.002, latitude: 37.5485 },
    created_at: "2026-11-16T12:00:00Z",
    evidence: [],
  }));
  await page.route("**/api/reviewer/session", (route) =>
    route.fulfill({ status: 401, json: { data: null, error: null, meta: null } }),
  );
  await page.route(/\/api\/reports(\/|\?|$)/, (route) => {
    const url = new URL(route.request().url());
    const one = reports.find(({ id }) => url.pathname.endsWith(id));
    const state = url.searchParams.get("state");
    const data = one ?? reports.filter((report) => !state || report.state === state);
    const meta = { page: 1, limit: 20, total: one ? 1 : (data as unknown[]).length };
    return route.fulfill({ json: { data, error: null, meta } });
  });
  await page.goto("/verify");
  const stages = page.getByRole("group", { name: "List reports by stage" });
  await expect(stages).toBeVisible({ timeout: LOAD_MS });
  return stages;
}

/** Notes whether the 3D library was downloaded. */
export function watchThree(page: Page): () => Promise<boolean> {
  const scripts: Promise<boolean>[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() !== "script") return;
    scripts.push(
      response.text().then(
        (body) => body.includes("WebGLRenderer"),
        () => false,
      ),
    );
  });
  return async () => (await Promise.all(scripts)).includes(true);
}
