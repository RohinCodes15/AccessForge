import { expect, test } from "@playwright/test";

test("the planner shows who a plan reaches and hands out the report", async ({ page }) => {
  await page.goto("/planner");

  await expect(page.getByText("New wheelchair trips (modeled)")).toBeVisible({ timeout: 30_000 });
  const link = page.getByRole("link", { name: "Download report" });
  const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
});
