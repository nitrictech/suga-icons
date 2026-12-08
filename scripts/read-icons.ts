import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { IconSize } from "../src/render-icon";

export const ICONS_DIR: string = join(import.meta.dirname, "..", "icons");

/**
 * The sizes icons are drawn for. Each is an odd number of pixels, so a 1px
 * stroke on an icon's centre line fills one whole pixel column or row.
 */
export const SIZES: readonly IconSize[] = [11, 15, 19];

/**
 * The 15px set lives in icons/. Some icons are also drawn for 11px and 19px.
 * Those live in a folder named for the size and take its suffix on their
 * component name: icons/small/plus.svg becomes PlusSmall.
 */
export const VARIANTS: Readonly<
  Record<Exclude<IconSize, 15>, { folder: string; suffix: string }>
> = {
  11: { folder: "small", suffix: "Small" },
  19: { folder: "large", suffix: "Large" },
};

// Every icon file opens with exactly this line for its size, so stroke and
// size defaults can't drift between icons. renderIcon applies the same
// defaults.
export const svgOpen = (size: IconSize): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">`;

const SHAPE =
  /^ {2}<(path|rect|circle|ellipse|line|polyline|polygon)((?: [a-z-]+="[^"]*")+)\/>$/;
const ATTRIBUTE = / ([a-z-]+)="([^"]*)"/g;

export type Shape = {
  tag: string;
  attributes: Record<string, string>;
};

export type Icon = {
  /** The file name without `.svg`, such as `message-circle`. */
  file: string;
  size: IconSize;
  /**
   * The source's path under icons/ without `.svg`: `plus` for 15px,
   * `small/plus` for 11px. The component module and subpath export use it
   * too.
   */
  path: string;
  name: string;
  shapes: Shape[];
};

/**
 * `arrow-up-right` becomes `ArrowUpRight` and `link-2` becomes `Link2`.
 * Other sizes take their size's suffix: `plus` at 11px becomes `PlusSmall`.
 */
export function componentName(file: string, size: IconSize): string {
  const name = file
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
  return size === 15 ? name : `${name}${VARIANTS[size].suffix}`;
}

/**
 * Parses an icon file. The format is strict, one self-closing shape per line
 * inside the standard opening tag, so the generator never has to guess.
 */
export function parseIcon(file: string, size: IconSize, source: string): Icon {
  const path = size === 15 ? file : `${VARIANTS[size].folder}/${file}`;
  const lines = source.trimEnd().split(/\r?\n/);
  if (lines[0] !== svgOpen(size)) {
    throw new Error(
      `${path}.svg: the first line must be the standard ${size}px <svg> tag`,
    );
  }
  if (lines.at(-1) !== "</svg>") {
    throw new Error(`${path}.svg: the last line must be </svg>`);
  }
  const shapes = lines.slice(1, -1).map((line, index) => {
    const match = SHAPE.exec(line);
    if (!match) {
      throw new Error(
        `${path}.svg line ${index + 2}: expected one self-closing shape, got: ${line}`,
      );
    }
    const [, tag, attributes] = match;
    return {
      tag,
      attributes: Object.fromEntries(
        [...attributes.matchAll(ATTRIBUTE)].map(([, key, value]) => [
          key,
          value,
        ]),
      ),
    };
  });
  return { file, size, path, name: componentName(file, size), shapes };
}

/**
 * Every icon at every size, ordered by file name and then size. SIZES is in
 * size order and the sort is stable, so sorting by file name keeps each
 * icon's sizes in order.
 */
export function readIcons(): Icon[] {
  return SIZES.flatMap((size) => {
    const dir =
      size === 15 ? ICONS_DIR : join(ICONS_DIR, VARIANTS[size].folder);
    return readdirSync(dir)
      .filter((entry) => entry.endsWith(".svg"))
      .map((entry) => {
        const file = entry.slice(0, -".svg".length);
        return parseIcon(file, size, readFileSync(join(dir, entry), "utf8"));
      });
  }).sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}
