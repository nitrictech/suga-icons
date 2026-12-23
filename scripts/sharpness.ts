// Renders every icon, at every size, as inline SVG in Chromium at 1x and 2x
// and checks the weight of straight lines, the centring of the drawing
// and the empty pixel around it.
//
//   bun run sharpness
//
// Sample across straight strokes and filled bars. Whole pixels inside the
// line must render solid. A centred 1.5px bar shares its weight evenly
// between two rows at 1x and has two solid rows and two half rows at 2x.
//
// At both scales the first and last inked rows and columns must leave equal
// margins. Check the vector bounds too, since a small offset can disappear
// when the browser rounds to device pixels.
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
const COVERAGE_TOLERANCE = 0.1;
const CELL = 24;
const COLUMNS = 12;
const SCALES = [1, 2];
// A pixel counts as part of the drawing when it is at least this dark. Faint
// pixels, such as the halo round a line's rounded end, don't.
const INK = 0.375;
// Allow for arcs written to two decimal places.
const OUTLINE_TOLERANCE = 0.02;

// Equal margins alone wouldn't catch a divider shifted inside its frame.
const MIRRORED = new Set(["grid-2x2", "plus", "plus-bold", "minus", "menu"]);

type Stroke = {
  horizontal: boolean;
  at: number;
  along: number;
  thickness: number;
};

function straightStrokes(icon: Icon): Stroke[] {
  const strokes: Stroke[] = [];
  const add = (x1: number, y1: number, x2: number, y2: number) => {
    if (y1 === y2 && Math.abs(x2 - x1) >= MIN_LENGTH) {
      strokes.push({
        horizontal: true,
        at: y1,
        along: (x1 + x2) / 2,
        thickness: 1,
      });
    }
    if (x1 === x2 && Math.abs(y2 - y1) >= MIN_LENGTH) {
      strokes.push({
        horizontal: false,
        at: x1,
        along: (y1 + y2) / 2,
        thickness: 1,
      });
    }
  };
  for (const { tag, attributes } of icon.shapes) {
    if (tag === "path" && attributes.stroke !== "none") {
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
      if (attributes.stroke === "none") {
        const horizontal = width > height;
        const length = Math.max(width, height);
        if (length - 2 * rx < MIN_LENGTH || width === height) continue;
        // Use the first whole pixel past the rounded end, away from joins.
        strokes.push({
          horizontal,
          at: horizontal ? y + height / 2 : x + width / 2,
          along: Math.ceil((horizontal ? x : y) + rx) + 0.5,
          thickness: Math.min(width, height),
        });
        continue;
      }
      // Only the straight part between the rounded corners.
      add(x + rx, y, x + width - rx, y);
      add(x + rx, y + height, x + width - rx, y + height);
      add(x, y + rx, x, y + height - rx);
      add(x + width, y + rx, x + width, y + height - rx);
    }
  }
  // Plus is a single filled path. Measure each arm away from the joint.
  if (icon.file === "plus") {
    const at = icon.size / 2;
    for (const along of [at - 1.5, at + 1.5]) {
      strokes.push({ horizontal: true, at, along, thickness: 1.5 });
      strokes.push({ horizontal: false, at, along, thickness: 1.5 });
    }
  }
  return strokes;
}

function expectedCoverage(thickness: number, scale: number): number[] {
  if (thickness === 1.5) {
    return scale === 1 ? [0.75, 0.75] : [0.5, 1, 1, 0.5];
  }
  if (!Number.isInteger(thickness) || thickness <= 0) return [];
  return Array<number>(thickness * scale).fill(1);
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
const wrongCoverage: string[] = [];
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
    const bounds = `${icon.name}: outline from ${left.toFixed(2)} to ${right.toFixed(2)} across and ${top.toFixed(2)} to ${bottom.toFixed(2)} down`;
    if (
      Math.min(left, top) < 1 - OUTLINE_TOLERANCE ||
      Math.max(right, bottom) > icon.size - 1 + OUTLINE_TOLERANCE
    ) {
      overshoot.push(bounds);
    }
    if (
      Math.abs(left + right - icon.size) > OUTLINE_TOLERANCE ||
      Math.abs(top + bottom - icon.size) > OUTLINE_TOLERANCE
    ) {
      offCentre.push(bounds);
    }
  });
  console.log(
    `${icons.length - overshoot.length}/${icons.length} outlines leave an empty pixel on every side`,
  );
  console.log(
    `${icons.length - offCentre.length}/${icons.length} outlines centred`,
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
    let centred = 0;
    let reflections = 0;
    let matches = 0;
    icons.forEach((icon, index) => {
      const originX = (index % COLUMNS) * CELL * scale;
      const originY = Math.floor(index / COLUMNS) * CELL * scale;
      const size = icon.size * scale;
      const pixelAt = (x: number, y: number) =>
        darkness[(originY + y) * width + originX + x];
      for (const { horizontal, at, along, thickness } of icon.strokes) {
        const coverage = expectedCoverage(thickness, scale);
        const start = at * scale - coverage.length / 2;
        const across = Math.floor(along * scale);
        total++;
        const where = horizontal
          ? `horizontal y=${at} at x=${along}`
          : `vertical x=${at} at y=${along}`;
        const line = `${scale}x  ${icon.name}: ${thickness}px ${where}`;
        if (!coverage.length || !Number.isInteger(start)) {
          wrongCoverage.push(`${line} is off the pixel grid`);
          continue;
        }
        const actual = coverage.map((_, i) =>
          horizontal ? pixelAt(across, start + i) : pixelAt(start + i, across),
        );
        if (
          actual.every(
            (value, i) => Math.abs(value - coverage[i]) <= COVERAGE_TOLERANCE,
          )
        ) {
          crisp++;
        } else {
          wrongCoverage.push(
            `${line} covers ${actual.map((v) => v.toFixed(2))}, expected ${coverage}`,
          );
        }
      }

      let left = size;
      let top = size;
      let right = -1;
      let bottom = -1;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (pixelAt(x, y) < INK) continue;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
      if (
        right >= 0 &&
        left + right + 1 === size &&
        top + bottom + 1 === size
      ) {
        centred++;
      } else {
        offCentre.push(
          `${scale}x  ${icon.name}: columns ${left} to ${right}, rows ${top} to ${bottom} in a ${size}px box`,
        );
      }
      if (!MIRRORED.has(icon.file)) return;
      // At 2x Chromium antialiases opposite round caps differently.
      const inkAt = (x: number, y: number) =>
        scale === 1 ? pixelAt(x, y) : pixelAt(x, y) >= INK;
      for (const axis of ["across", "down"]) {
        reflections++;
        let changed = 0;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const reflected =
              axis === "across"
                ? inkAt(size - 1 - x, y)
                : inkAt(x, size - 1 - y);
            if (inkAt(x, y) !== reflected) changed++;
          }
        }
        if (changed > 0) {
          asymmetric.push(
            `${scale}x  ${icon.name}: reflecting ${axis} changes ${changed} pixels`,
          );
        } else {
          matches++;
        }
      }
    });
    console.log(`${scale}x: ${crisp}/${total} straight line samples crisp`);
    console.log(`${scale}x: ${centred}/${icons.length} drawings centred`);
    console.log(`${scale}x: ${matches}/${reflections} reflections match`);
  }
} finally {
  await browser.close();
}

if (wrongCoverage.length) {
  console.log(
    `\n${wrongCoverage.length} lines with unexpected coverage:\n${wrongCoverage.join("\n")}`,
  );
}
if (offCentre.length) {
  console.log(
    `\n${offCentre.length} centring failures:\n${offCentre.join("\n")}`,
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
if (
  wrongCoverage.length ||
  offCentre.length ||
  overshoot.length ||
  asymmetric.length
)
  process.exit(1);
