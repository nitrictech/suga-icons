import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { componentName, readIcons, VARIANTS } from "../scripts/read-icons";

const readme = readFileSync(
  join(import.meta.dirname, "..", "README.md"),
  "utf8",
);
const icons = readIcons();

test.each([11, 19] as const)("the README lists every %ipx icon", (size) => {
  // A list item such as "- Small: Clock, GitBranch, ..." that may wrap.
  const item = new RegExp(
    `^- ${VARIANTS[size].suffix}: ([^]*?)(?=\\r?\\n(?:- |\\r?\\n))`,
    "m",
  ).exec(readme);
  const listed = item?.[1].split(",").map((name) => name.trim());
  expect(listed).toEqual(
    icons
      .filter((icon) => icon.size === size)
      .map((icon) => componentName(icon.file, 15)),
  );
});
