# Suga Icons

React icons drawn for 16px, with dedicated 12px and 20px versions of some
icons. Every drawing is centred in its view box and checked at 1x and 2x.

Most straight lines are 1px strokes that fill a whole row or column at 1x.
The exact middle of an even-sized icon falls between pixels. For lines that
run through it, such as the arms of `Plus`, we use a 1.5px filled bar.
At 1x the two middle pixels each get 75% coverage. At 2x the two middle
pixels are solid with a half-covered pixel on either side.

## Install

```sh
npm install @nitric/suga-icons
```

React 19 or later is required.

## Use

```tsx
import { Bot, Send } from "@nitric/suga-icons";

<Send />                          // 16px, coloured by the surrounding text
<Bot aria-hidden={false} aria-label="Assistant" />
```

Each icon renders an `<svg>` at 16 by 16 and takes its colour from
`currentColor`. Icons are `aria-hidden` by default. Pass `aria-hidden={false}`
and an `aria-label` when an icon carries meaning on its own. Any other SVG prop
is passed through.

Use each icon at its native size and leave `strokeWidth` alone. It changes
strokes but has no effect on filled shapes. For 12px and 20px, use the
[versions drawn for those sizes](#12px-and-20px-icons).

For a 16px icon in a square button, 24px and 32px leave 4px and 8px on
each side. Both gaps stay whole device pixels at 1.25x and 1.75x. A 28px
button leaves 6px per side, which becomes 7.5 or 10.5 device pixels.
Rounding that gap can make a centred icon look half a pixel off.

Each icon is its own module and the package has no side effects, so bundlers
include only the icons you import. You can also import a single icon directly.

```ts
import { Bot } from "@nitric/suga-icons/icons/bot";
```

The source SVGs ship too, at `@nitric/suga-icons/svg/<name>.svg`.

## 12px and 20px icons

Scaling a 16px icon to 12px makes a 1px stroke only 0.75px wide. At 20px it
becomes 1.25px wide. The dedicated drawings keep the same line weights at
each size.

Each size has its own export. The 12px and 20px versions have a size suffix.

```tsx
import { Plus, Plus12, Plus20 } from "@nitric/suga-icons";

<Plus12 />  // 12 by 12
<Plus />    // 16 by 16
<Plus20 />  // 20 by 20
```

They render an `<svg>` at their own size and otherwise behave like the 16px
icons. For direct imports, use `@nitric/suga-icons/icons/12/plus` for the
component and `@nitric/suga-icons/svg/12/plus.svg` for the source.

For a heavier plus in a button, use `PlusBold` at 16px or `PlusBold20` at
20px. These have 2px bars and share the regular plus's centre and dimensions.

- Use 12px icons in very small spots, such as inside an 18px circle or a 16px
  badge.
- Use 20px icons where an icon sits alone and a 16px one looks undersized, such
  as in a 40px tile or a 56px empty state, and for controls shown at 20px on
  phones.
- Use 16px icons everywhere else.

The following icons have size-specific versions.

- 12px: Clock, EllipsisVertical, GitBranch, Plus, Refresh, Square, User,
  Webhook, Wrench, X
- 20px: Archive, CalendarClock, ChevronLeft, FilePen, FileText, Globe, Inbox,
  Library, MessageCircle, MessageSquareOff, Monitor, Pencil, PencilLine, Plus,
  PlusBold, RefreshCcw, Search, Settings, ShieldCheck, Sliders, SmilePlus,
  Upload, User, X

## Drawing an icon

Icons live in `icons/` as SVG files, one per icon. The file name is the icon's
name in kebab case (`message-circle.svg` becomes `MessageCircle`). 12px and
20px versions live in `icons/12/` and `icons/20/` under the same file name as
the 16px icon (`icons/12/plus.svg` becomes `Plus12`). Every one needs a 16px
version and must read as the same icon. Run `bun run generate` to rebuild the
React components from them.

- Leave at least one empty pixel on every side. Keep 1px stroke centres
  between 1.5 and 14.5 (1.5 to 10.5 at 12px, 1.5 to 18.5 at 20px).
- Centre the outline and the visible pixels on both axes at 8 (6 at 12px,
  10 at 20px). Keep symmetric features equal on each side of that centre.
  Give icons that share an outline, such as the circle icons, the same size.
- Put horizontal and vertical 1px strokes on `.5` coordinates. Give stroked
  rectangles `.5` corners and whole-number sizes, and stroked circles a radius
  that puts their edges on `.5`.
- For a line on the centre axis, use `fill="currentColor" stroke="none"`
  and centre a 1.5px bar on a whole number. For example, a vertical bar at
  8 runs from 7.25 to 8.75. Use the same weight for parallel rows, as in
  `Menu`. Draw crossing arms as one filled path as in `Plus`, or use a 2px
  bar for a heavy mark as in `PlusBold`.
- Prefer horizontals, verticals and 1:1 or 2:1 diagonals.
- Round caps and joins, and a corner radius of 1.5 to 2.5 on containers (2 to
  2.5 at 20px).
- Draw each size on its own grid. At 12px, simplify where detail would merge,
  as with GitBranch's smaller nodes.
- Each file starts with the standard `<svg>` line and has one self-closing
  shape per line. The generator rejects anything else.

`bun run test` checks the stroke grid in the source at every size.
`bun run sharpness` checks the SVG bounds and renders every icon in Chromium
at 1x and 2x. It checks for equal margins, a clear border, the expected pixel
coverage of straight lines and symmetry of marks such as `Plus` and `Grid2x2`.
CI runs both.

`bun run audit -- --only bot,send` writes `audit/sheet.png` for review,
showing each icon at 1x, at 1.25x and at 2x, with its 1x and 1.25x pixels
zoomed and its 12px and 20px versions beside it. Fractional display scaling
(such as 125%) and CSS transforms can move edges between device pixels.
`bun run preview` serves a searchable gallery of every icon.

## Releasing

Publishing a GitHub release named `vX.Y.Z` runs `.github/workflows/publish.yml`,
which publishes that version to npm through trusted publishing; the repo holds
no npm token. The job waits in the `npm` environment until a required reviewer
approves it from the workflow run in GitHub Actions. Mark the release as a
prerelease to publish under the `next` tag instead of `latest`.

## License

MIT
