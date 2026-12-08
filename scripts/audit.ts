// Draws a review sheet of icons as Chromium renders them at 1x.
//
//   bun run audit                      every icon
//   bun run audit -- --only bot,send   just these files, at every size
//
// Writes audit/sheet.png: each icon at 1x, at 1.25x and at 2x, then its 1x
// and 1.25x pixels zoomed 8 times, so blur and stray pixels are easy to spot.
// 1.25x is 125% display scaling, where no stroke lands on whole pixels; it
// shows how soft an icon goes there. An icon's 11px and 19px versions sit
// beside its 15px one. `bun run sharpness` does the measuring; this is for
// looking.
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { ICONS_DIR, readIcons } from "./read-icons";

const onlyArgument = process.argv.indexOf("--only");
const only =
  onlyArgument === -1 ? null : process.argv[onlyArgument + 1].split(",");
const icons = readIcons().filter((icon) => !only || only.includes(icon.file));

const entries = icons.map((icon) => ({
  name: icon.name,
  size: icon.size,
  svg: readFileSync(join(ICONS_DIR, `${icon.path}.svg`), "utf8"),
}));

const page = `<!doctype html>
<style>
  body { margin: 16px; font: 12px system-ui; color: #000; background: #fff; }
  main { display: grid; grid-template-columns: repeat(4, max-content); gap: 16px 32px; }
  figure { margin: 0; display: grid; grid-template-columns: repeat(5, max-content); gap: 8px; align-items: center; }
  figcaption { grid-column: 1 / -1; font-weight: 600; }
  canvas.zoom { image-rendering: pixelated; outline: 1px solid #ddd; }
</style>
<main></main>
<script>
  const entries = ${JSON.stringify(entries)};
  const load = (svg) => new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
  // The size may be a fraction, as at 1.25x; the canvas takes the next whole
  // pixel, as a browser gives the icon's box.
  const raster = (image, size) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.ceil(size);
    canvas.getContext("2d").drawImage(image, 0, 0, size, size);
    return canvas;
  };
  window.drawn = (async () => {
    for (const entry of entries) {
      const figure = document.createElement("figure");
      const caption = document.createElement("figcaption");
      caption.textContent = entry.name;
      const image = await load(entry.svg);
      const twoX = image.cloneNode();
      twoX.style.width = twoX.style.height = entry.size * 2 + "px";
      const zoom = (canvas) => {
        canvas.className = "zoom";
        canvas.style.width = canvas.style.height = canvas.width * 8 + "px";
        return canvas;
      };
      const fractional = entry.size * 1.25;
      figure.append(
        caption,
        raster(image, entry.size),
        raster(image, fractional),
        twoX,
        zoom(raster(image, entry.size)),
        zoom(raster(image, fractional)),
      );
      document.querySelector("main").append(figure);
    }
  })();
</script>`;

const browser = await chromium.launch();
try {
  const tab = await browser.newPage({
    deviceScaleFactor: 1,
    viewport: { width: 1800, height: 800 },
  });
  await tab.setContent(page);
  await tab.evaluate("window.drawn");
  mkdirSync("audit", { recursive: true });
  await tab.screenshot({ path: join("audit", "sheet.png"), fullPage: true });
  console.log(`Wrote audit/sheet.png with ${icons.length} icons`);
} finally {
  await browser.close();
}
