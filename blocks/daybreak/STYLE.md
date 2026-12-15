# Daybreak's visual style

Daybreak is a photograph with a few quiet things resting on it. This note says
what those things are made of, so anything new looks like it belongs. The
values live as variables at the top of `src/index.css`; use the variable, never
a one-off number.

## The idea

- **The photograph is the page.** Nothing covers it that doesn't have to, and
  the middle of it is left alone.
- **Calm over clever.** If a feature needs a badge, a counter or a colour to
  get noticed, it probably doesn't belong on this page.
- **One material.** Everything that floats is glass. Everything that doesn't
  float is plain text on the photograph.

## Text on the photograph

Text sits straight on the photograph in warm off-white, with a soft shadow so
it reads on any picture.

| Use | Variable |
| --- | --- |
| Main text | `--ink` |
| Secondary text | `--ink-soft` |
| Labels, hints, credits | `--ink-faint` |
| The one accent: urgent and overdue | `--ember` |

Ember is the only colour. It means "this needs you today" and nothing else.

Type: Crimson Pro (`--font-serif`) for the clock, the greeting and a window's
title. Inter (`--font-sans`) for everything else. A section's name is an icon and
plain words in sentence case (the `.heading` class): Today, This week, Task.
No small capitals and no wide-spaced labels anywhere: they are harder to read
and add a second voice to the page.

## Glass

Glass is dark, part see-through, and blurs what is behind it. There are three
weights. Pick by what the thing is for, not by how it looks.

| Weight | For | Background | Blur | Corner |
| --- | --- | --- | --- | --- |
| **Pane** | A window you read and work in: the reader | `--glass-pane` | `--blur-pane` | `--radius-pane` |
| **Sheet** | A list that drops open: menus, the This week panel | `--glass-sheet` | `--blur-sheet` | `--radius-sheet` |
| **Chip** | A pill you press: a status, a date, a choice | `--glass-chip` | none inside a pane; `--blur-chip` on the photograph | `--radius-chip` |

All three share:

- a hairline edge, `1px solid var(--glass-line)`;
- a thin light line along the top, `--glass-shine`, on panes and sheets;
- a soft drop shadow, `--lift-pane` or `--lift-sheet`. Chips have none.

When a pane is open, the photograph behind it dims slightly (`--veil`). It
should still be recognisably there: the pane is a window, not a wall.

## Pills

The pill (`.chip`) is the one control. A value you can change is a pill; a
value you can't is plain text.

- **Pressed to change.** A status pill steps to the next status. A choice pill
  lays its other options out beside it. A date pill opens the device's own
  date picker.
- **Empty.** A pill with nothing chosen has a dashed edge and faint text
  (`.is-empty`): "Add a date", "None".
- **Hover and press** lighten the glass: `--glass-chip-hover`,
  `--glass-chip-press`.
- No dropdown menus, no form fields with borders, no checkboxes.

## Motion

Things glide and settle. There are four speeds and no others:

| Speed | Variable | For |
| --- | --- | --- |
| Quick, 0.15s | `--time-quick` | A control answering a press or the pointer |
| Open, 0.2s | `--time-open` | A menu, pane or sheet arriving |
| Glide, 0.3s | `--time-glide` | A larger move, eased with `--ease-glide` |
| Ambient, 1.2s | `--time-ambient` | The photograph and its colours changing: scenery, so it may be slow |

Nothing a person causes takes longer than 0.3s; the usability research puts
most interface motion between 0.1 and 0.4s and says too long is the commoner
fault. Name the properties that move (never `transition: all`), and move
`transform` and `opacity` where there is a choice.

- **A pill changing its word:** the old word slides out to the right as the new
  one comes in from the left, together, like one strip moving through the pill.
  The pill keeps the width of its longest word so it never jumps.
- **A pane or sheet opening:** fades in and rises a few pixels.
- **The photograph changing:** a slow cross-fade.
- **A press is felt:** a pill or a menu button gives a little (scale 0.97).
- Nothing bounces, flashes or spins for show. With "reduce motion" on, nothing
  on the page moves at all; a catch-all rule at the foot of the stylesheet
  sees to anything new.
- **A nought is not news.** A count shows only when there is something to
  count. The page is glanced at, so anything on it that says nothing is noise.

## On a phone

- Notion's own floating bar (menu, Ask AI, new page) owns the bottom of the
  screen. The foot of the page stays above it.
- One column: the time, then the tasks.
- Menus stay on one line and slide sideways.
- Anything pressable is at least 44px tall.
- The photo credit shrinks to the photographer's name beside the
  next-photograph arrows.

## Rules from the design review (13 December 2026)

The bar Brendan set: arguably one of the best designs ever created. These came
out of four rounds of research, critique and fixing on that day. The sources
are in the Design Resources database in Notion.

- **Design for the worst photograph.** Judge words against a pure white
  picture, not a kind one. Main text reaches 4.5 to 1 there; large text and
  parts of controls 3 to 1. Compute it; do not trust the eye.
- **Two shades, the second one measured.** The first is for every
  photograph. The second is shown only where the photograph is bright behind
  the words: the page reads the picture itself (`shade.ts`, the same file in
  every Daybreak page) and sets a share for the left, the right, the top and
  the foot (`pales.ts`). A dark picture with a bright sky is darkened at the
  top and nowhere else. The dominant colour is only the stand-in until the
  picture has been read.
- **A shade ends where the words end.** Fade it by the column's width in
  pixels, not by a share of the window, or long lines outrun it on a narrow
  window.
- **Glanceable.** The time, then today's tasks, then everything else. Nothing
  on the page asks for attention, repeats what he knows, or reports a nought.
- **Headings are an icon and plain words.** No small capitals above things.
- **Lists start each row with an icon** for its kind, and show a few rows
  before "and N more".
- **Nothing under 12px.** Fields are 16px on a touch screen so the phone does
  not zoom.
- **Hover only where there is a pointer** (`@media (hover: hover)`); a touch
  screen leaves hover stuck on.
- **A focus ring is never cut off.** A row that scrolls sideways leaves room
  above and below for it.
- **Corners nest:** an outer radius is the inner radius plus the padding
  between them.
- **Text wraps evenly:** `balance` on headings, `pretty` on sentences.
- **Waiting, empty and failed are designed too.** Words that only say "wait"
  hold back 0.8s (`.is-waiting`), so a quick load never flashes them. An
  empty place says in one sentence what belongs there and where to start. A
  failed read says what to do about it. A failed write keeps what was typed.
- **Lists that scroll keep their scrolling to themselves**
  (`overscroll-behavior: contain`).

Known and not yet met: the photograph is judged in 24 parts, each by its
brighter tenth, so a bright patch smaller than that behind a line can still be
missed. The faintest ink is judged as the softer one is, so on pure white it
falls a little short of 4.5 to 1.

## Very wide windows

- Past 2560px across, the page stops stretching. The words keep to a stage of
  that width in the middle and the photograph carries on to both edges. The
  same rule, `--stage` and `--wing`, is in Lightsmith and the writing page.
- Daybreak's two shades are drawn from the stage's sides, not the window's,
  and ease off across the wings without clearing. `STAGE` in `pales.ts` is
  the same figure, so the photograph is read behind where the words are.
- The photograph is asked for at the window's width, in steps of 640px from
  2400 up to 5120 (`photoWidth` in `photos.ts`, the same in all three pages).
  It is still cropped from its centre: an ultra-wide window shows under half
  its height.
