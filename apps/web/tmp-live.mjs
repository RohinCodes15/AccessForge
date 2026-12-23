import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const BASE = "https://accessforge-zeta.vercel.app";
const cities = "dc seattle fremont chicago columbus paterson pittsburgh st-louis teaneck".split(" ");
const pages = ["/", "/accessibility", "/barriers", "/credits", "/pilot", "/planner", "/report", "/report/track", "/routes", "/trips", "/verify", "/whats-new", "/city/estimate", "/nope-404",
  "/city/estimate?city=Burlington,+Vermont", ...cities.map((c) => `/city/${c}`), ...cities.map((c) => `/reports/${c}.html`)];
const browser = await chromium.launch();
const bad = [];
let scanned = 0;
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  const page = await (await browser.newContext({ viewport, reducedMotion: "reduce" })).newPage();
  let where = "";
  page.on("pageerror", (e) => bad.push(`${viewport.width}${where} pageerror ${e.message.slice(0, 60)}`));
  const scan = async (name) => {
    const { violations } = await new AxeBuilder({ page }).analyze(); scanned += 1;
    for (const v of violations) bad.push(`${viewport.width}${name} ${v.impact}:${v.id} ${v.nodes.length} ${v.nodes[0].target.join(" ")}`);
  };
  for (where of pages) {
    await page.goto(BASE + where); await page.waitForTimeout(/city|planner|barriers|routes/.test(where) ? 8000 : 2000); await scan(where);
    if (where.endsWith("html")) { const styled = await page.evaluate(() => getComputedStyle(document.querySelector(".page")).borderStyle); if (styled === "none") bad.push(`${where} unstyled`); }
  }
  if (viewport.width === 1280) {
    where = "/"; await page.goto(BASE + "/"); await page.waitForTimeout(3000);
    await page.getByRole("button", { name: "More" }).click(); await page.waitForTimeout(800); await scan("menu");
    await page.keyboard.press("Escape"); await page.keyboard.press("Control+k"); await page.waitForTimeout(800); await scan("palette");
    await page.goto(BASE + "/city/dc"); await page.waitForTimeout(9000); await page.getByText("Color by equity score").click(); await page.waitForTimeout(1500); await scan("equity");
  }
  await page.close();
}
await browser.close();
console.log("scans", scanned, "problems", bad.length); console.log(bad.join("\n"));
