import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const REPORT_ID = "9b647da6-eae7-47f5-9e14-e5331217cffa";
const MAX_EDGE = 1280;
const MODEL_TIMEOUT_MS = 30_000;
// An EXIF block as phones write it; the text stands in for the GPS fields.
const EXIF = Buffer.from("Exif\0\0MM\0*GPSLatitude 37.5485", "latin1");
const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  contextOptions: { reducedMotion: "reduce" },
});

/** A large JPEG from the page's own encoder, with an EXIF segment put back in. */
async function photoWithLocation(page: import("@playwright/test").Page): Promise<Buffer> {
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1800;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#998877";
    context.fillRect(0, 0, 2400, 1800);
    context.fillStyle = "#222";
    context.fillRect(900, 200, 300, 1500);
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  const jpeg = Buffer.from(encoded, "base64");
  const header = Buffer.from([0xff, 0xe1, 0, EXIF.length + 2]);
  return Buffer.concat([jpeg.subarray(0, 2), header, EXIF, jpeg.subarray(2)]);
}

test("a phone photo is shrunk, loses its location, and can suggest a type on the device", async ({
  page,
}) => {
  const uploads: Buffer[] = [];
  await page.route("**/api/reports/photo", (route) => {
    uploads.push(route.request().postDataBuffer()!);
    return route.fulfill({
      status: 201,
      json: { data: { id: REPORT_ID, state: "unverified" }, error: null, meta: {} },
    });
  });
  const modelRequests: string[] = [];
  page.on("request", (request) => {
    if (/\.(onnx|wasm)$/.test(request.url())) modelRequests.push(request.url());
  });
  await page.goto("/report");
  const original = await photoWithLocation(page);
  expect(original.includes("GPSLatitude")).toBe(true);

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Take a photo" }).click();
  await (await chooser).setFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: original });
  const preview = page.getByAltText("Preview of selected photo");
  await expect(preview).toBeVisible();
  expect(await preview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(MAX_EDGE);
  expect(modelRequests).toEqual([]);

  await page.getByRole("button", { name: "Suggest type and severity" }).click();
  await expect(page.getByText(/Modeled guess|No clear suggestion/)).toBeVisible({
    timeout: MODEL_TIMEOUT_MS,
  });
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
  const origin = new URL(page.url()).origin;
  expect(modelRequests).toHaveLength(2);
  expect(modelRequests.every((url) => url.startsWith(origin))).toBe(true);

  await page.getByRole("radio", { name: "Obstruction", exact: true }).check();
  await page
    .getByRole("group", { name: "Severity (1–5)" })
    .getByLabel("2", { exact: true })
    .check();
  await page.getByLabel("Description", { exact: true }).fill("Fictional pole in the walkway");
  await page.getByLabel("Latitude", { exact: true }).fill("37.5485");
  await page.getByLabel("Longitude", { exact: true }).fill("-121.9886");
  await page.getByRole("button", { name: "Submit report" }).click();
  await expect(page.getByRole("status", { name: "Report submitted" })).toContainText(
    "Only reviewers can open your photo.",
  );

  expect(uploads).toHaveLength(1);
  expect(uploads[0].includes(JPEG_START)).toBe(true); // The photo itself is in what we inspect.
  expect(uploads[0].includes("GPSLatitude")).toBe(false);
  expect(uploads[0].includes("Exif")).toBe(false);
  expect(uploads[0].length).toBeLessThan(original.length);
});
