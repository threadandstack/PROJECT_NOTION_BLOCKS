# Weave's visual style

Weave borrows Daybreak's look: a photograph with a few quiet things resting on
it. This note is Daybreak's, adjusted for a page whose job is long writing. It
says what things are made of, so anything new looks like it belongs. The
values live as variables at the top of `src/index.css`; use the variable, never
a one-off number.

## The idea

- **The photograph is the page.** Nothing covers it that doesn't have to. On
  Weave it is held further back than on Daybreak (a darker, even shade),
  because the words run down the middle.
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

Type: Crimson Pro (`--font-serif`) for the piece itself (its title, its
standfirst, its writing) and for titles in the library. Inter (`--font-sans`)
for everything else.

No small capitals and no wide-spaced labels above things. The name of a shelf
is a plain heading; the name of a detail is an icon and plain words (the
`.label` class). Nothing on the page is smaller than 13px.

## Less on the page

- **While writing, only the writing.** A piece's details stay out of sight
  until the Details button is pressed.
- **A shelf shows a few pieces** and offers the rest. Archived pieces are
  folded away entirely.
- **A row is two lines:** the title, then one quiet line of facts (where it
  stands, how long, when). Every row starts with its kind's icon.
- **No explaining sentences** where a label or a placeholder will do.

## The writing itself

- **A line of about 75 characters.** The writing is set at 21px in a column
  704px wide (19px on a phone). The typography guidance gives 45 to 90
  characters a line and the research says not past about 70 to 75; measure
  before widening the column or shrinking the type.
- **Words forward, marks back.** In Write, a heading's hashes, a link's
  address, the stars round bold words and Notion's block tags are drawn in a
  quiet colour. They are never hidden, resized or made bold: the words drawn
  behind the field must sit exactly under the field's own, so only colour may
  differ (`src/Editor.tsx`, `src/marks.ts`).
- **Focus** sets back every line but the one being written, and pauses while
  text is selected. It dims; it does not hide.
- **The shade over the photograph is never lighter than 61%** where words
  rest on it. That is what the off-white text needs to reach 4.5 to 1 on a
  pure white picture. Check the sum of the two shade layers before lightening
  either.

## Glass

Glass is dark, part see-through, and blurs what is behind it. There are three
weights. Pick by what the thing is for, not by how it looks.

| Weight | For | Background | Blur | Corner |
| --- | --- | --- | --- | --- |
| **Pane** | The sheet the piece is written on: one, and only on the writing surface | `--glass-pane` | `--blur-pane` | `--radius-pane` |
| **Sheet** | The lit buttons along the top | `--glass-sheet` | `--blur-sheet` | `--radius-sheet` |
| **Chip** | A pill you press: a status, a date, a choice | `--glass-chip` | none inside a pane; `--blur-chip` on the photograph | `--radius-chip` |

All three share:

- a hairline edge, `1px solid var(--glass-line)`;
- a thin light line along the top, `--glass-shine`, on panes and sheets;
- a soft drop shadow, `--lift-pane` or `--lift-sheet`. Chips have none.

The photograph should still be recognisably there behind the pane: it is a
window, not a wall.

## As few rectangles as possible

A visible box is the last resort, not the default. Before putting something in
a pane, ask whether it can rest straight on the photograph.

- **Numbers and words rest on the photograph.** A total, a label, a short
  comparison: set them on the photograph with the text shadow, and separate
  groups with space or one hairline, not a border round each.
- **A pane is for what can't be read without one:** a field you type in, a
  chart with gridlines, a table, a list that drops open.
- **Never a pane inside a pane,** and never glass over glass. Inside the
  writing pane the fields have no boxes and the pills are bare until chosen.
- **The library has no pane at all.** A shelf is a heading and a hairline; a
  piece is one row. The details beside the writing rest on the photograph.
- **Line things up instead of boxing them.** Two columns that start on the
  same line read as one layout; two boxes at different heights read as clutter.

## Icons

One set, drawn for this page (`src/icons.tsx`): solid, filled shapes on a
20-unit grid with the same rounded corners, in the colour of the words beside
them. Each kind of piece (blog, build, event) has one icon and keeps it everywhere. The
small marks inside controls (a chevron, a plus, the arrow that leaves the
page) are plain lines, because a filled version of those is the same shape.

## Pills

The pill (`.chip`) is the one control. A value you can change is a pill; a
value you can't is plain text.

- **Pressed to change.** A choice pill lays its other options out beside it;
  pressing one chooses it and folds them away. A pill with several answers
  (Topics, Change) shows them all, lit or not. A date pill opens the device's
  own date picker.
- **Chosen.** The lit pill (`.is-on`) is the one in force.
- **A line to type on** (`.detail-line`) is for short text: no box, one
  hairline that brightens in use.
- **Empty.** A pill with nothing chosen has a dashed edge and faint text
  (`.is-empty`): "Add a date", "None".
- **Hover and press** lighten the glass: `--glass-chip-hover`,
  `--glass-chip-press`.
- No dropdown menus, no form fields with borders, no checkboxes, and no
  `<form>` elements: Notion's sandbox blocks form submission.

## Motion

Things glide and settle. There are four speeds and no others:

| Speed | Variable | For |
| --- | --- | --- |
| Quick, 0.15s | `--time-quick` | A control answering a press or the pointer |
| Open, 0.2s | `--time-open` | A sheet arriving; a line dimming in Focus |
| Glide, 0.3s | `--time-glide` | A larger move, eased with `--ease-glide` |
| Ambient, 1.2s | `--time-ambient` | The photograph and its colours changing: scenery, so it may be slow |

Nothing a person causes takes longer than 0.3s. Name the properties that move
(never `transition: all`), and move `transform` and `opacity` where there is a
choice. A pill or a top button gives a little when pressed (scale 0.97).

- **A pane or sheet opening:** fades in and rises a few pixels.
- **The photograph changing:** a slow cross-fade.
- Nothing bounces, flashes or spins for show. With "reduce motion" on, nothing
  on the page moves at all; a catch-all rule at the foot of the stylesheet
  sees to anything new.

## On a phone

- Notion's own floating bar (menu, Ask AI, new page) owns the bottom of the
  screen. The foot of the page stays above it.
- One column: the writing, then its details.
- Anything pressable is at least 44px tall.

## Coming and going

- A view fades out, then the next fades in and rises a few pixels. Its parts
  follow one after another, no more than a quarter of a second apart in all.
- Nothing bounces, loops or moves again once settled. A reader who has asked
  their device for less motion gets none of it.

## Everything you can press answers the pointer

If a thing can be pressed, hovering it shows so, and always in the same way: a
soft wash with rounded ends behind the whole row or pill, never an underline.
The whole row is the target, not only its words. Keyboard focus gets the same
wash. A thing that cannot be pressed does not change under the pointer.

## Rules from the design review (13 December 2026)

The bar Brendan set: arguably one of the best designs ever created. These came
out of four rounds of research, critique and fixing on that day. The sources
are in the Design Resources database in Notion.

- **Design for the worst photograph.** Judge words against a pure white
  picture. All text, down to dates, counts and placeholders, reaches 4.5 to 1
  there. Compute it; do not trust the eye.
- **Two shades, the second one measured.** The first (never lighter than 61%)
  is for every photograph. The second is shown only as far as the photograph
  is bright behind the words: the page reads the picture itself (`shade.ts`,
  the same file in every Daybreak page) and sets `--pale` (`pale.ts`). The
  dominant colour is only the stand-in until the picture has been read.
- **Only the writing while writing.** Details open on request and carry their
  own way out on a phone.
- **Words forward, marks back.** In Write, Markdown and Notion marks are drawn
  quiet; only colour may differ from the text, never size or weight, or the
  caret drifts. Those marks are deliberately below 4.5 to 1.
- **Notion's blocks are drawn, never shown as tags** in Read.
- **Headings are an icon and plain words.** No small capitals above things.
- **Nothing under 12px.** Fields are 16px on a touch screen.
- **Hover only where there is a pointer** (`@media (hover: hover)`).
- **A focus ring is never cut off** by a row that scrolls sideways.
- **Waiting, empty and failed are designed too.** Words that only say "wait"
  hold back 0.8s (`.is-waiting`), so a quick load never flashes them. An
  empty place says in one sentence what belongs there and where to start. A
  failed read says what to do about it. A failed write keeps what was typed.
- **Text wraps evenly:** `balance` on headings, `pretty` on sentences.

Not yet done: a picture's long address still fills lines in Write; an untitled
piece shows two large empty placeholders; no typewriter scrolling.
