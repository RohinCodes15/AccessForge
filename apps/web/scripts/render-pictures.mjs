// Renders the site's small 3D pictures from the same models as its live streets, into
// public/pictures. Run it from apps/web after changing a model: node scripts/render-pictures.mjs
// It needs a computer with a graphics chip. Name pictures to render only those.

import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { build } from "vite";

const OUT = "public/pictures";
/** Next finds the picture for shared links here by its name. */
const SHARE_OUT = "src/app/opengraph-image.jpg";
const GPU = ["--use-angle=metal", "--enable-gpu"];
const wanted = process.argv.slice(2);

const work = await mkdtemp(join(tmpdir(), "af-pictures-"));
await build({
  configFile: false,
  logLevel: "error",
  publicDir: false,
  define: { "process.env.NODE_ENV": '"production"' },
  resolve: { alias: { "@": resolve("src") } },
  build: {
    outDir: work,
    lib: {
      entry: resolve("scripts/pictures/index.ts"),
      formats: ["iife"],
      name: "pictures",
      fileName: () => "pictures.js",
    },
  },
});
const browser = await chromium.launch({ channel: "chromium", args: GPU });
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.addScriptTag({ content: await readFile(join(work, "pictures.js"), "utf8") });
  const names = await page.evaluate(() => window.pictures.NAMES);
  await mkdir(OUT, { recursive: true });
  for (const name of names.filter((name) => !wanted.length || wanted.includes(name))) {
    const data = await page.evaluate((name) => window.pictures.take(name), name);
    const bytes = Buffer.from(data.split(",")[1], "base64");
    await writeFile(name === "share" ? SHARE_OUT : join(OUT, `${name}.webp`), bytes);
    console.log(name, `${Math.round(bytes.length / 1024)} KB`);
  }
} finally {
  await browser.close();
  await rm(work, { recursive: true });
}
