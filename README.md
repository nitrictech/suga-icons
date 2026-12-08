# Suga Icons

Icons for React, drawn on a 15px pixel grid so they stay sharp and centred at
15px on 1x screens.

Most icon sets are drawn on a 24px grid with 2px strokes. Shown at 16px they
shrink to two-thirds: strokes come out about 1.33px wide and land between
pixels, so each line renders as two faint rows instead of one solid one, and
joins look brighter where those faint edges overlap. Every icon here is drawn
at the size it is shown instead: straight strokes are 1px wide and centred on
half pixels, so they fill whole pixel rows.

The canvas is 15px, not 16px, because a 1px stroke needs an odd canvas. The
middle of a 16px box falls between two pixels, so a stroke down the middle of
an icon either blurs across both or sits half a pixel off centre. The middle
of a 15px box is the middle of a pixel, so that stroke fills it exactly and
every icon is centred in its box.

## Install

```sh
npm install @nitric/suga-icons
```

React 19 or later is required.

## Use

```tsx
import { Bot, Send } from "@nitric/suga-icons";

<Send />                          // 15px, coloured by the surrounding text
<Bot aria-hidden={false} aria-label="Assistant" />
```

Each icon renders an `<svg>` at 15 by 15 and takes its colour from
`currentColor`. Icons are `aria-hidden` by default; pass `aria-hidden={false}`
and an `aria-label` when an icon carries meaning on its own. Any other SVG prop
is passed through.

Keep icons at 15px and leave `strokeWidth` alone. Other sizes and stroke widths
work, but they move strokes off the pixel grid, which is the blur these icons
exist to avoid. A class that sizes the icon to 16px, such as `size-4`, does
that too. For smaller and larger icons, use the
[versions drawn for those sizes](#small-and-large-icons). At 30px (2x screens)
every stroke still lands on whole device pixels.

An icon is centred exactly in a box whose width and height are odd, such as a
29px button. In an even one, such as 28px, there is an odd number of pixels to
share between the two sides, so the browser places the icon half a pixel to
one side. Every icon moves the same way, so icons in a row stay aligned with
each other.

Each icon is its own module and the package has no side effects, so bundlers
include only the icons you import. To import a single icon directly:

```ts
import { Bot } from "@nitric/suga-icons/icons/bot";
```

The source SVGs ship too, at `@nitric/suga-icons/svg/<name>.svg`.

## Small and large icons

A 15px icon shown at another size stops being sharp. Shrunk to 11px or less,
its strokes thin to well under a pixel and render faint and grey. Enlarged to
19px, its strokes become about 1.27px wide and land between pixels. So some
icons also come drawn separately at 11px and 19px, each with true 1px strokes
on that size's own pixel grid, matching the weight of the 15px set.

Each size has its own export, named with `Small` or `Large` as a suffix, so one
file can use all three:

```tsx
import { Plus, PlusLarge, PlusSmall } from "@nitric/suga-icons";

<PlusSmall />  // 11 by 11
<Plus />       // 15 by 15
<PlusLarge />  // 19 by 19
```

They render an `<svg>` at their own size and otherwise behave like the 15px
icons. To import one directly, put the size in the path:
`@nitric/suga-icons/icons/small/plus`, and
`@nitric/suga-icons/svg/small/plus.svg` for the source.

- Use small icons in very small spots, such as inside a badge or a small
  circle.
- Use large icons where an icon sits alone and a 15px one looks undersized,
  such as in a tile or an empty state, and for controls on phones.
- Use 15px icons everywhere else.

Each icon is for its own size only. Like the 15px ones, a small or large icon
stays sharp at 2x its size and blurs at any other size, so don't scale
`PlusLarge` down to 15px or `Plus` up to 19px; use the version drawn for that
size. Only some icons have small and large versions:

- Small: Clock, EllipsisVertical, GitBranch, Plus, Refresh, Square, User,
  Webhook, Wrench, X
- Large: Archive, CalendarClock, ChevronLeft, FilePen, FileText, Globe, Inbox,
  Library, MessageCircle, MessageSquareOff, Monitor, Pencil, PencilLine, Plus,
  RefreshCcw, Search, Settings, ShieldCheck, Sliders, SmilePlus, Upload, User,
  X

## Drawing an icon

Icons live in `icons/` as SVG files, one per icon. The file name is the icon's
name in kebab case (`message-circle.svg` becomes `MessageCircle`). Small and
large versions live in `icons/small/` and `icons/large/` under the same file
name as the 15px icon (`icons/small/plus.svg` becomes `PlusSmall`); every one
needs a 15px version and must read as the same icon. Run `bun run generate` to
rebuild the React components from them.

- Draw in the 15 by 15 view box and leave one empty pixel on every side:
  stroke centres stay inside 1.5 to 13.5 (1.5 to 9.5 at 11px, 1.5 to 17.5 at
  19px).
- Centre the drawing in the box. The middle is 7.5 (5.5 at 11px, 9.5 at 19px),
  which is the centre of a pixel, so a stroke on an icon's centre line, such as
  Plus's bars or an arrow's shaft, fills that pixel exactly. Draw every icon
  an odd number of pixels wide and an odd number tall, so the empty space is
  the same on the left as on the right and the same above as below.
- A full-size icon spans 1.5 to 13.5 whatever its shape, so a circle, a
  rounded square and Settings's gear all read the same size side by side.
- Put horizontal and vertical lines on `.5` coordinates. Give stroked
  rectangles `.5` corners and whole-number sizes, and stroked circles a radius
  that puts their edges on `.5`.
- Prefer horizontals, verticals and 1:1 or 2:1 diagonals; other angles blur.
- Round caps and joins, and a corner radius of 1.5 to 2.5 on containers (2 to
  2.5 at 19px).
- Draw a small or large version for its size rather than scaling the 15px one:
  keep the strokes 1px and snap every line back onto the grid. At 11px,
  simplify where detail would merge, such as GitBranch's smaller nodes.
- Each file starts with the standard `<svg>` line and has one self-closing
  shape per line. The generator rejects anything else.

`bun run test` checks the grid rules in the source at every size.
`bun run sharpness` renders every icon at every size in Chromium at 1x and 2x
and fails if any straight stroke doesn't come out solid, if a drawing isn't
exactly in the middle of its box, or if it inks the outermost pixel, which a
curve can do by bulging past its end points; CI runs both.
`bun run audit -- --only bot,send` writes `audit/sheet.png` for review,
showing each icon at 1x, 1.25x and 2x and with its 1x and 1.25x pixels zoomed,
with its small and large versions beside it. `bun run preview` serves a
searchable gallery of every icon.
Icons are sharp at whole-number pixel ratios (1x, 2x, 3x). At fractional
ratios, such as 125% or 150% display scaling, and under a CSS transform that
moves them by part of a pixel, strokes stop landing on whole pixels.

## Releasing

Publishing a GitHub release named `vX.Y.Z` runs `.github/workflows/publish.yml`,
which publishes that version to npm through trusted publishing; the repo holds
no npm token. The job waits in the `npm` environment until a required reviewer
approves it from the workflow run in GitHub Actions. Mark the release as a
prerelease to publish under the `next` tag instead of `latest`.

## License

MIT
