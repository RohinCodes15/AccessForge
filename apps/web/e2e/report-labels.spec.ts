import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const REPORT_ID = "9b647da6-eae7-47f5-9e14-e5331217cffa";
const MODEL_TIMEOUT_MS = 30_000;
const MAX_TABS = 60;
/** Past "Remove photo": the labels come right after the photo's own buttons. */
const TABS_TO_CONFIRM = 2;
// A real photo, so the real model labels it. Source and licence: e2e/fixtures/README.md.
const PHOTO = "e2e/fixtures/broken-sidewalk.jpg";

test.use({ contextOptions: { reducedMotion: "reduce" } });

/** Moves with Tab alone until the named control has focus, as a keyboard user would. */
async function tabTo(page: Page, name: string, maxTabs = MAX_TABS) {
  const target = page.getByRole("button", { name, exact: true });
  for (let presses = 0; presses <= maxTabs; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached "${name}"`);
}

async function axeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return violations;
}

for (const width of [390, 1280]) {
  test(`a photo is labelled, confirmed by keyboard and shown unverified on the map at ${width}px`, async ({
    page,
  }) => {
    test.slow(); // The model, two maps and three accessibility checks in one journey.
    await page.setViewportSize({ width, height: 844 });
    let sent = "";
    // Nothing is written to the real service: every reports call is answered here.
    await page.route("**/api/reports**", (route) => {
      const request = route.request();
      if (request.method() === "POST") sent = request.postDataBuffer()!.toString("latin1");
      const field = (name: string) =>
        new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`).exec(sent)?.[1] ?? "";
      const saved = {
        id: REPORT_ID,
        type: field("type"),
        description: null,
        severity: Number(field("severity")),
        state: "unverified",
        location: { longitude: Number(field("longitude")), latitude: Number(field("latitude")) },
        created_at: "2026-12-24T12:00:00Z",
        evidence: [],
      };
      const isList = new URL(request.url()).searchParams.has("page");
      return route.fulfill({
        status: request.method() === "POST" ? 201 : 200,
        json: {
          data: isList ? [saved] : saved,
          error: null,
          meta: { page: 1, limit: 20, total: 1 },
        },
      });
    });
    await page.goto("/report");
    // Choosing a file leaves the focus on the file button, which setInputFiles alone does not.
    await page.getByLabel("Photo (optional)").focus();
    await page.getByLabel("Photo (optional)").setInputFiles(PHOTO);

    await expect(page.getByText("Modeled guess")).toBeVisible({ timeout: MODEL_TIMEOUT_MS });
    await expect(page.locator("input[name=report-type]:checked")).toHaveCount(0);
    expect(await axeViolations(page)).toEqual([]);
    await tabTo(page, "Confirm type and severity", TABS_TO_CONFIRM);
    await page.keyboard.press("Enter");
    const confirmed = page.getByRole("button", { name: "Type and severity confirmed" });
    await expect(confirmed).toBeFocused();
    await expect(page.getByRole("radio", { name: "Broken or uneven surface" })).toBeChecked();
    await expect(page.locator("input[name=report-severity]:checked")).toHaveCount(1);
    expect(await axeViolations(page)).toEqual([]);

    await page.getByLabel("Description", { exact: true }).fill("Fictional pole in the walkway");
    await page.getByLabel("Latitude", { exact: true }).fill("37.5485");
    await page.getByLabel("Longitude", { exact: true }).fill("-121.9886");
    await tabTo(page, "Submit report");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Report submitted" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "See it on the map" })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(new RegExp(`/barriers\\?report=${REPORT_ID}$`));
    const details = page.getByRole("region", { name: `Report ${REPORT_ID}` });
    await expect(details).toContainText("Unverified");
    // The marker itself, named for a screen reader and not hidden behind the details.
    const marker = page.getByRole("button", { name: /^Report .*Status: Unverified/ });
    await expect(marker).toBeVisible({ timeout: MODEL_TIMEOUT_MS });
    await expect
      .poll(() =>
        marker.evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
        }),
      )
      .toBe(true);
    expect(await axeViolations(page)).toEqual([]);

    await details.getByRole("button", { name: "Close barrier details" }).press("Enter");
    const row = page.getByRole("button", { name: `View details for Report ${REPORT_ID}` });
    await expect(row).toBeFocused();
    await expect(page.getByRole("listitem").filter({ has: row })).toContainText("Unverified");
  });
}
