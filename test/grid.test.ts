import { readdirSync } from "node:fs";
import svgpath from "svgpath";
import { describe, expect, test } from "vitest";
import { ICONS_DIR, readIcons, type Shape, SIZES } from "../scripts/read-icons";
import type { IconSize } from "../src/render-icon";

// Stroke centres must stay inside 1.5 to size - 1.5, which leaves one empty
// pixel on every side. A 1px stroke centred on 1.5 fills pixel 1, so a 16px
// icon drawn edge to edge covers pixels 1 to 14, an even width that sits
// exactly in the middle of the box. The few icons that are only a line on
// their own middle, such as Plus, are an odd width instead and stop at
// size - 2.5, covering pixels 1 to 13.
const bounds = (size: IconSize) => ({ min: 1.5, max: size - 1.5 });

const onHalfPixel = (value: number) =>
  Math.abs((((value % 1) + 1) % 1) - 0.5) < 1e-6;
const isWhole = (value: number) => Math.abs(value - Math.round(value)) < 1e-6;
const isStroked = (shape: Shape) => shape.attributes.stroke !== "none";

type Point = [x: number, y: number];
type Segment = { command: string; from: Point; to: Point };

function pathSegments(d: string): Segment[] {
  const segments: Segment[] = [];
  let subpathStart: Point = [0, 0];
  svgpath(d)
    .abs()
    .iterate((segment, _index, x, y) => {
      const command = segment[0];
      const from: Point = [x, y];
      const values = segment.slice(1).map(Number);
      let to: Point;
      if (command === "H") to = [values[0], y];
      else if (command === "V") to = [x, values[0]];
      else if (command === "Z") to = subpathStart;
      else to = [values.at(-2) ?? x, values.at(-1) ?? y];
      if (command === "M") subpathStart = to;
      segments.push({ command, from, to });
    });
  return segments;
}

function problems(shape: Shape, size: IconSize): string[] {
  const found: string[] = [];
  const { min, max } = bounds(size);
  const n = (key: string) => Number(shape.attributes[key]);
  const checkInside = (label: string, ...values: number[]) => {
    if (!isStroked(shape)) return;
    for (const value of values) {
      if (value < min - 1e-6 || value > max + 1e-6) {
        found.push(`${label} reaches ${value}, outside ${min} to ${max}`);
      }
    }
  };

  if (shape.tag === "path") {
    for (const { command, from, to } of pathSegments(shape.attributes.d)) {
      checkInside(`${command} segment`, ...to);
      if (!isStroked(shape) || !["L", "H", "V", "Z"].includes(command))
        continue;
      const [x1, y1] = from;
      const [x2, y2] = to;
      if (y1 === y2 && x1 !== x2 && !onHalfPixel(y1)) {
        found.push(`horizontal line at y=${y1} is not on a half pixel`);
      }
      if (x1 === x2 && y1 !== y2 && !onHalfPixel(x1)) {
        found.push(`vertical line at x=${x1} is not on a half pixel`);
      }
    }
  }

  if (shape.tag === "rect" && isStroked(shape)) {
    const [x, y, width, height] = [n("x"), n("y"), n("width"), n("height")];
    checkInside("rect", x, y, x + width, y + height);
    if (!onHalfPixel(x) || !onHalfPixel(y))
      found.push(`rect at ${x},${y} is not on half pixels`);
    if (!isWhole(width) || !isWhole(height)) {
      found.push(`rect size ${width}x${height} is not whole pixels`);
    }
  }

  if (shape.tag === "circle" && isStroked(shape)) {
    const [cx, cy, r] = [n("cx"), n("cy"), n("r")];
    checkInside("circle", cx - r, cx + r, cy - r, cy + r);
    if (!onHalfPixel(cx - r) || !onHalfPixel(cy - r)) {
      found.push(`circle at ${cx},${cy} r=${r} has edges off half pixels`);
    }
  }

  if (shape.tag === "ellipse" && isStroked(shape)) {
    const [cx, cy, rx, ry] = [n("cx"), n("cy"), n("rx"), n("ry")];
    checkInside("ellipse", cx - rx, cx + rx, cy - ry, cy + ry);
    if (!onHalfPixel(cx - rx) || !onHalfPixel(cy - ry)) {
      found.push(
        `ellipse at ${cx},${cy} rx=${rx} ry=${ry} has edges off half pixels`,
      );
    }
  }

  return found;
}

const icons = readIcons();

describe.each(icons)("$path", (icon) => {
  test("file name is kebab case", () => {
    expect(icon.file).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  test("strokes sit on the pixel grid", () => {
    expect(icon.shapes.flatMap((shape) => problems(shape, icon.size))).toEqual(
      [],
    );
  });
});

// Compares the shapes as written, so the same picture written two different
// ways is not caught.
test("no two icons of one size share a drawing", () => {
  const firstWithDrawing = new Map<string, string>();
  const duplicates: string[] = [];
  for (const icon of icons) {
    const drawing = `${icon.size}px ${JSON.stringify(icon.shapes)}`;
    const first = firstWithDrawing.get(drawing);
    if (first) duplicates.push(`${first} and ${icon.path}`);
    else firstWithDrawing.set(drawing, icon.path);
  }
  expect(duplicates).toEqual([]);
});

test("every folder in icons/ is a size that gets read", () => {
  const folders = readdirSync(ICONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => Number(entry.name));
  expect(folders.sort()).toEqual(SIZES.filter((size) => size !== 16));
});

test.each(icons.filter((icon) => icon.size !== 16))(
  "$path has a 16px version",
  (icon) => {
    expect(
      icons.some((other) => other.size === 16 && other.file === icon.file),
    ).toBe(true);
  },
);
