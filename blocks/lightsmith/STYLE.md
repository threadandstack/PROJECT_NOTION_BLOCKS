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

**The words must pass where the photograph is bright.** Every view of this
page is written on, and the page scrolls, so words can sit anywhere over the
photograph. Two shades darken it:

- The first is on every photograph (`.content .backdrop-shade`): about 43%
  through the middle, a little more at the top and the foot. On a dark
  photograph that is all there is, so the picture shows.
- The second is shown only as far as it is needed. The page reads the
  photograph itself, small (`shade.ts`), in four bands from top to foot, and
  gives each band what the smallest words (`--ink-faint`) need to reach 4.5
  to 1 on the brightest thing in that band (`backdrop.ts`). At its fullest
  the two shades come to about 71%.

Measured on a pure white photograph: the shade settles at about 68%, where
`--ink-faint` is 4.5 to 1, `--ink-soft` 5.2 and `--ink` 6.0. With the second
shade at its fullest: 5.0, 5.8 and 6.7. The standard asks 4.5 for text.
Until the photograph has been read, or if it cannot be, the page goes by the
photograph's dominant colour instead, as Daybreak does.

- Do not lighten the first shade, weaken the second (`SECOND_SHADE`) or set
  text fainter than `--ink-faint` without working the ratios out again. The
  first shade's figures are written twice, in index.css and in `FIRST_SHADE`;
  a test fails if the stylesheet falls below what backdrop.ts counts on.
- Do not put a blanket floor back to be safe. A dark photograph should be
  left lighter; that is what the measuring is for.
- `shade.ts` is shared with Daybreak and Weave and must stay identical in all
  three. What is Lightsmith's own is in `backdrop.ts`.

Ember on a white photograph under that shade is about 3.4 to 1: enough for
an icon, an edge or a large figure, not for small text. A small note in
ember needs a darker ground (a pane) under it.

Type: Crimson Pro (`--font-serif`) for the clock, the greeting and a window's
title, and for one sentence a view at most: Home's is the line at its head. Inter (`--font-sans`) for everything else. A section's name is an icon and
plain words in sentence case (`.board-heading` with a `SectionIcon`): Going
out, In draft, Ideas. No small capitals and no wide-spaced labels anywhere:
they are harder to read and add a second voice to the page.

## Less to read

- **One title a view,** in plain words, and at most one short line under it.
- **A row starts with a mark:** its networks, its status circle, or its kind.
  What the mark says is not written out again in words beside it.
- **Short lists.** Home shows three of anything and leads on to the full view
  with an arrow. A card's words are one line.
- **Nothing under 12px,** and notes under a row are 13px.
- **A long list is capped, with "Show all".** The Scratchpad shows seven rows
  and Analytics five posts; the rest is one press away and never further.
- **Said once.** A period, a status or a unit is stated once a view, not on
  every figure and panel. Analytics says "Last 12 months" beside its title
  and every number on the view is for that period.
- **What every use needs stays in view; the rest opens on request.** In the
  composer that is the words and the channels. A first comment, a picture and
  a time each open from one labelled control, one level deep, and a field that
  already holds something is always shown.
- **A figure can be its own switch.** Analytics has three figures and one
  chart: pressing a figure shows its year. The chosen one is marked by a line
  under it (position), never by colour alone. Charts use length and position.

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

## As few rectangles as possible

A visible box is the last resort, not the default. Before putting something in
a pane, ask whether it can rest straight on the photograph.

- **Numbers and words rest on the photograph.** A total, a label, a short
  comparison: set them on the photograph with the text shadow, and separate
  groups with space or one hairline, not a border round each.
- **A pane is for what can't be read without one:** a field you type in, a
  chart with gridlines, a table, a list that drops open.
- **Never a pane inside a pane,** and never glass over glass.
- **Line things up instead of boxing them.** Two columns that start on the
  same line read as one layout; two boxes at different heights read as clutter.

## Icons

One set, drawn for this page (`src/icons.tsx`): solid, filled shapes on a
20-unit grid with the same rounded corners, in the colour of the words beside
them. Each thing the page counts has one icon and keeps it everywhere. The
small marks inside controls (a chevron, a plus, the arrow that leaves the
page) are plain lines, because a filled version of those is the same shape.

## Pills

The pill (`.chip`) is the one control. A value you can change is a pill; a
value you can't is plain text.

- **Pressed to change.** A status pill steps to the next status. A choice pill
  lays its other options out beside it. A date pill opens the device's own
  date picker.
- **Empty.** A pill with nothing chosen has a dashed edge and faint text
  (`.is-empty`): "Add a date", "None".
- **Adding is not choosing.** A control that adds a field (First comment,
  Picture, Time in the composer) is plain words with a plus, never a pill, so
  it cannot be read as a channel that is switched off.
- **Hover and press** lighten the glass: `--glass-chip-hover`,
  `--glass-chip-press`.
- No dropdown menus, no form fields with borders, no checkboxes.

## Motion

One set of variables, used by every transition and animation. Never a raw
time or curve in a rule, and never `transition: all`: name the properties.

| Variable | Value | For |
|---|---|---|
| `--time-quick` | 0.15s | A press, a hover, a colour change |
| `--time-move` | 0.24s | Something changing place or size |
| `--time-enter` | 0.3s | A view, a list or a chart arriving. Nothing in the interface is longer |
| `--time-photo` | 1.2s | The photograph only: it is scenery, not interface |
| `--time-turn` | 0.9s | One turn of the waiting arrows, for as long as the wait lasts |
| `--ease-out` | fast, then settling | Everything |

- **A list arrives as one thing.** Rows may trail each other by a few
  hundredths of a second, but the last has started within 0.11s.
- **A press is felt:** chips and buttons shrink to 0.97 while held.
- **Reduced motion** is one rule at the foot of the stylesheet that stills
  every animation and transition, so a new one cannot forget it. Movement
  made in code checks `prefersStill()`.
- **A pill changing its word:** the old word slides out to the right as the new
  one comes in from the left, together, like one strip moving through the pill.
  The pill keeps the width of its longest word so it never jumps.
- **A pane or sheet opening:** fades in and rises a few pixels.
- **The photograph changing:** a slow cross-fade.
- Nothing bounces, flashes or spins for show. Everything respects the
  "reduce motion" setting.

## On a phone

- Notion's own floating bar (menu, Ask AI, new page) owns the bottom of the
  screen. The foot of the page stays above it.
- One column: the time, then the tasks.
- Menus stay on one line and slide sideways; the row fades at its right edge
  so it reads as going on. From 901 to 1080px the views take a line of their
  own, so they never wrap to a second.
- Anything pressable is at least 44px tall on a touch screen, and at least
  24px with a pointer. That includes the buttons that move a post in Story
  builder, which are the way to reorder without dragging.
- Story builder's campaigns sit side by side and slide, one to a screen with
  the edge of the next showing. Things compared side by side on a desk are
  not stacked on a phone.
- The photo credit shrinks to the photographer's name beside the
  next-photograph arrows.

## Coming and going

- A view fades out, then the next fades in and rises a few pixels. Its parts
  follow one after another, no more than a quarter of a second apart in all.
- A chart draws itself once: columns grow from the baseline, a line runs left
  to right, a bar fills from its start, and a headline figure counts up.
- Nothing bounces, loops or moves again once settled. A reader who has asked
  their device for less motion gets none of it.

## Everything you can press answers the pointer

If a thing can be pressed, hovering it shows so, and always in the same way: a
soft wash with rounded ends behind the whole row or card, never an underline.
The whole row is the target, not only its words. Keyboard focus gets the same
wash. A thing that cannot be pressed does not change under the pointer.

## Corners

A shape inside another never has the rounder corner. Where there is padding
between them the inner radius is the outer one less the padding (a menu sheet
is 16px with 6px of padding, so its rows are 10px, `--radius-row`). Where
two edges meet they share one radius. The network previews keep the corners
of the networks they imitate.

## Choosing, deleting and moving

- A row the page can delete is marked with `pickable` (through `picks.ts`):
  ideas, drafts, held and failed posts, and videos. A post handed to the
  scheduler or already published is not: deleting its row would not stop it
  going out, so the page does not offer it.
- Delete is Notion's archive, and the page offers Undo. `pick.ts`, `Picker.tsx`
  and `pick.css` are shared with Daybreak and Weave and stay identical; how a
  chosen row looks here is set in `index.css`.
- On the content board a card drags into Drafting or On hold. The other columns
  say why they won't take it, under their heading, for a few seconds. If the
  dragged card is one of several chosen, they all move.
- Every drag has a button that does the same: a card shows "To drafting" or
  "To on hold" under it on hover, on focus, and always on a touch screen.
- A move shows at once. If Notion refuses it, the card goes back and the notice
  says so.

## Choosing, deleting and moving

- **Everything a person made can be removed where it is seen.** Rows are
  chosen by drawing a box, Ctrl or Shift click, press and hold, or Delete on a
  focused row (`Picker.tsx`, the same file in every Daybreak page). Delete is
  Notion's archive and always offers Undo. Records of what went out are not
  deletable from the page.
- **Every drag has a way to do the same without dragging**: a "To on hold"
  control on a board card, Earlier, Later and Move on a Story builder slot.
- **Story builder is blocks, not rows.** A campaign is a block with its posts
  as slots. Its name is edited in place; renaming writes the new name to every
  post in it, because the page cannot rename a select option. Removing a
  campaign takes its posts out of it and deletes none. The order of campaigns
  is kept in this browser (localStorage), since Notion has nowhere to hold it.

## Periods, the calendar and what has been sent

Added 14 December 2026, after looking at what a scheduling product does well
and what it does badly.

- **A switch is a row of words with a line under the chosen one.** The same
  mark the figures use: position, not colour. It is used for the period on
  Analytics and for Board, Calendar and Sent.
- **A period is said once,** with what it is set against: "Last 30 days,
  against the 30 days before". The chart, the figures and the best posts all
  cover that period and nothing else.
- **A change on a small number is a difference, not a percentage.** Below ten
  posts or a hundred impressions the page says "+3", not "up 43%". A rate
  moves in points ("+0.4 pts"). Nothing before means nothing is said.
- **The best posts are shown as the posts:** their words, their picture,
  their network and day. They are ranked by the figure that is chosen.
- **Sent shows each post whole,** under the day it went out, with only the
  figures that have something to say. A zero is left out, not printed.
- **The calendar is a month, Monday first.** A post going out is filled, one
  that has gone is plain, a draft with a day pencilled in is outlined: three
  shapes, not three colours. On a phone it is a list of the days with
  something on them.
- **A sent post can be used again** from wherever it is seen. Its words and
  channels start a new draft; its pictures are not carried over.
- **Not here, on purpose:** posting goals and streaks, prompts to post more,
  banners, an approvals stage, export.
