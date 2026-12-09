// Renders every icon, at every size, as inline SVG in Chromium at 1x and 2x
// and checks that each straight stroke lands on whole pixels, that each
// drawing is centred in its box and that none reaches into the empty pixel
// round the edge.
//
//   bun run sharpness
//
// For every horizontal or vertical stroke at least 2px long, it looks across
// the stroke at its midpoint. The pixels lying wholly inside the stroke must
// render solid. A stroke that straddles two pixel rows has no such pixel and
// fails, as does one the renderer draws faint. Neighbouring shapes don't
// count, so a diagonal's soft edge beside a crisp line is not reported.
//
// At 1x it also finds the first and last pixel column and row each icon
// inks. The drawing must sit exactly in the middle of the box. The only
// icons let off are those in HALF_A_PIXEL_OFF, which may sit half a pixel
// up or left of the middle on the listed axes.
//
// It also measures each outline exactly. No stroke or fill may reach into the
// empty pixel on each side of the box, which a curve can do by bulging past
// its end points, where the grid test doesn't look. A bulge too small to show
// as a dark pixel still renders that edge soft.
// Lists every failure and exits with an error if there are any.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import svgpath from "svgpath";
import { ICONS_DIR, type Icon, readIcons } from "./read-icons";

const MIN_LENGTH = 2;
const CRISP = 0.9;
const CELL = 24;
const COLUMNS = 12;
const SCALES = [1, 2];
// A pixel counts as part of the drawing when it is at least this dark. Faint
// pixels, such as the halo round a line's rounded end, don't.
const INK = 0.375;
// How far, in pixels, an outline may reach into the empty pixel round the edge
// before it is reported.
// Arcs are written to two decimal places, so they can be this far out.
const OVERSHOOT = 0.02;

type Axes = { across?: true; down?: true };

// Icons split in two by a 1px line through their middle. Each is an odd size
// on the listed axis, and at 1x its ink must mirror pixel for pixel about that
// line, so neither half is drawn a pixel bigger than the other.
const MIRRORED_DIVIDERS: Record<string, Axes> = {
  "grid-2x2": { across: true, down: true },
};

// Icons that can't be centred, by file name, at every size they come in. A 1px
// line can't lie in the exact middle of an even-sized box. Plus's bars, an
// arrow's shaft and three evenly spaced rows need an odd size. The toolbar
// letters share the H's odd height so its crossbar sits on the middle row.
// `across` lets the icon sit half a pixel left of the middle and `down` half
// a pixel above it. Every other icon keeps its outline an even size and is
// redrawn so nothing 1px wide needs the middle, as described in the README.
const HALF_A_PIXEL_OFF: Record<string, Axes> = {
  ...MIRRORED_DIVIDERS,
  plus: { across: true, down: true },
  minus: { down: true },
  "arrow-up": { across: true },
  "arrow-down": { across: true },
  "arrow-left": { down: true },
  "arrow-right": { down: true },
  "heading-1": { down: true },
  "heading-2": { down: true },
  "heading-3": { down: true },
  bold: { down: true },
  italic: { down: true },
  underline: { down: true },
  strikethrough: { down: true },
  type: { across: true, down: true },
  list: { down: true },
  "list-checks": { down: true },
  "list-filter": { down: true },
  "list-ordered": { down: true },
  logs: { down: true },
  menu: { down: true },
  "text-quote": { down: true },
};

type Stroke = { horizontal: boolean; at: number; along: number };

function straightStrokes(icon: Icon): Stroke[] {
  const strokes: Stroke[] = [];
  const add = (x1: number, y1: number, x2: number, y2: number) => {
    if (y1 === y2 && Math.abs(x2 - x1) >= MIN_LENGTH) {
      strokes.push({ horizontal: true, at: y1, along: (x1 + x2) / 2 });
    }
    if (x1 === x2 && Math.abs(y2 - y1) >= MIN_LENGTH) {
      strokes.push({ horizontal: false, at: x1, along: (y1 + y2) / 2 });
    }
  };
  for (const { tag, attributes } of icon.shapes) {
    if (attributes.stroke === "none") continue;
    if (tag === "path") {
      svgpath(attributes.d)
        .abs()
        .iterate((segment, _index, x, y) => {
          const [command, ...values] = segment;
          const [a, b] = values.map(Number);
          if (command === "H") add(x, y, a, y);
          if (command === "V") add(x, y, x, a);
          if (command === "L") add(x, y, a, b);
        });
    }
    if (tag === "rect") {
      const [x, y, width, height, rx] = ["x", "y", "width", "height", "rx"].map(
        (key) => Number(attributes[key] ?? 0),
      );
      // Only the straight part between the rounded corners.
      add(x + rx, y, x + width - rx, y);
      add(x + rx, y + height, x + width - rx, y + height);
      add(x, y + rx, x, y + height - rx);
      add(x + width, y + rx, x + width, y + height - rx);
    }
  }
  return strokes;
}

const icons = readIcons().map((icon) => ({
  name: icon.name,
  file: icon.file,
  size: icon.size,
  svg: readFileSync(join(ICONS_DIR, `${icon.path}.svg`), "utf8").replace(
    "<svg ",
    '<svg style="display:block" ',
  ),
  strokes: straightStrokes(icon),
}));

const page = icons
  .map((icon, index) => {
    const left = (index % COLUMNS) * CELL;
    const top = Math.floor(index / COLUMNS) * CELL;
    return `<div style="position:absolute;left:${left}px;top:${top}px">${icon.svg}</div>`;
  })
  .join("");

const browser = await chromium.launch();
const soft: string[] = [];
const offCentre: string[] = [];
const asymmetric: string[] = [];
const overshoot: string[] = [];
try {
  const decoder = await browser.newPage();

  await decoder.setContent(`<body style="margin:0">${page}</body>`);
  const outlines = await decoder.evaluate(() =>
    [...document.querySelectorAll("svg")].map((svg) => {
      const outline = {
        left: Infinity,
        top: Infinity,
        right: -Infinity,
        bottom: -Infinity,
      };
      for (const shape of svg.querySelectorAll<SVGGraphicsElement>("*")) {
        const box = shape.getBBox();
        // A stroke reaches half its width past the line it follows.
        const reach = shape.getAttribute("stroke") === "none" ? 0 : 0.5;
        outline.left = Math.min(outline.left, box.x - reach);
        outline.top = Math.min(outline.top, box.y - reach);
        outline.right = Math.max(outline.right, box.x + box.width + reach);
        outline.bottom = Math.max(outline.bottom, box.y + box.height + reach);
      }
      return outline;
    }),
  );
  icons.forEach((icon, index) => {
    const { left, top, right, bottom } = outlines[index];
    const inside =
      Math.min(left, top) >= 1 - OVERSHOOT &&
      Math.max(right, bottom) <= icon.size - 1 + OVERSHOOT;
    if (inside) return;
    overshoot.push(
      `${icon.name}: its outline runs from ${left.toFixed(2)} to ${right.toFixed(2)} across and ${top.toFixed(2)} to ${bottom.toFixed(2)} down`,
    );
  });
  console.log(
    `${icons.length - overshoot.length}/${icons.length} outlines leave an empty pixel on every side`,
  );
  for (const scale of SCALES) {
    const tab = await browser.newPage({
      deviceScaleFactor: scale,
      viewport: { width: COLUMNS * CELL, height: 400 },
    });
    await tab.setContent(
      `<body style="margin:0;background:#fff;color:#000">${page}</body>`,
    );
    const png = (await tab.screenshot({ fullPage: true })).toString("base64");
    await tab.close();

    // Decode in the browser so no PNG library is needed.
    const { width, darkness } = await decoder.evaluate(async (data: string) => {
      const response = await fetch(`data:image/png;base64,${data}`);
      const bitmap = await createImageBitmap(await response.blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("No 2D canvas");
      context.drawImage(bitmap, 0, 0);
      const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height);
      const darkness: number[] = [];
      for (let i = 0; i < pixels.data.length; i += 4) {
        darkness.push(1 - pixels.data[i] / 255);
      }
      return { width: bitmap.width, darkness };
    }, png);

    let crisp = 0;
    let total = 0;
    icons.forEach((icon, index) => {
      const originX = (index % COLUMNS) * CELL;
      const originY = Math.floor(index / COLUMNS) * CELL;
      for (const { horizontal, at, along } of icon.strokes) {
        const centre = ((horizontal ? originY : originX) + at) * scale;
        const across = Math.floor(
          ((horizontal ? originX : originY) + along) * scale,
        );
        // A 1px stroke is `scale` device pixels wide.
        const inside: number[] = [];
        for (
          let p = Math.ceil(centre - scale / 2);
          p + 1 <= centre + scale / 2;
          p++
        ) {
          inside.push(
            horizontal
              ? darkness[p * width + across]
              : darkness[across * width + p],
          );
        }
        const score = inside.length ? Math.min(...inside) : 0;
        total++;
        if (score >= CRISP) {
          crisp++;
          continue;
        }
        const where = horizontal
          ? `horizontal y=${at} at x=${along}`
          : `vertical x=${at} at y=${along}`;
        soft.push(
          `${scale}x  ${icon.name}: ${where} is ${(score * 100).toFixed(0)}% solid`,
        );
      }
    });
    console.log(`${scale}x: ${crisp}/${total} straight strokes crisp`);

    if (scale !== 1) continue;
    let reflections = 0;
    icons.forEach((icon, index) => {
      const originX = (index % COLUMNS) * CELL;
      const originY = Math.floor(index / COLUMNS) * CELL;
      const pixelAt = (x: number, y: number) =>
        darkness[(originY + y) * width + originX + x];
      let left: number = icon.size;
      let top: number = icon.size;
      let right = -1;
      let bottom = -1;
      for (let y = 0; y < icon.size; y++) {
        for (let x = 0; x < icon.size; x++) {
          if (pixelAt(x, y) < INK) continue;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
      for (const axis of ["across", "down"] as const) {
        if (!MIRRORED_DIVIDERS[icon.file]?.[axis]) continue;
        reflections++;
        let changed = 0;
        for (let y = top; y <= bottom; y++) {
          for (let x = left; x <= right; x++) {
            const reflected =
              axis === "across"
                ? pixelAt(left + right - x, y)
                : pixelAt(x, top + bottom - y);
            if (pixelAt(x, y) !== reflected) changed++;
          }
        }
        if (changed > 0) {
          asymmetric.push(
            `${icon.name}: reflecting ${axis} changes ${changed} pixels`,
          );
        }
      }
      // How far the middle of the ink is from the middle of the box.
      const across = (left + right + 1 - icon.size) / 2;
      const down = (top + bottom + 1 - icon.size) / 2;
      const allowed = HALF_A_PIXEL_OFF[icon.file] ?? {};
      const inPlace = (offset: number, mayBeOff?: true) =>
        offset === 0 || (mayBeOff === true && offset === -0.5);
      if (inPlace(across, allowed.across) && inPlace(down, allowed.down)) {
        return;
      }
      offCentre.push(
        `${icon.name}: columns ${left} to ${right} are ${across}px off centre, rows ${top} to ${bottom} are ${down}px off`,
      );
    });
    console.log(
      `1x: ${icons.length - offCentre.length}/${icons.length} drawings centred (${Object.keys(HALF_A_PIXEL_OFF).length} named icons may sit half a pixel up or left)`,
    );
    console.log(
      `1x: ${reflections - asymmetric.length}/${reflections} reflections match pixel for pixel`,
    );
  }
} finally {
  await browser.close();
}

if (soft.length) {
  console.log(`\n${soft.length} soft strokes:\n${soft.join("\n")}`);
}
if (offCentre.length) {
  console.log(
    `\n${offCentre.length} drawings off centre:\n${offCentre.join("\n")}`,
  );
}
if (overshoot.length) {
  console.log(
    `\n${overshoot.length} outlines reach into the empty pixel round the edge:\n${overshoot.join("\n")}`,
  );
}
if (asymmetric.length) {
  console.log(
    `\n${asymmetric.length} asymmetric reflections:\n${asymmetric.join("\n")}`,
  );
}
if (soft.length || offCentre.length || overshoot.length || asymmetric.length)
  process.exit(1);
