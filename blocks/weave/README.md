# Weave

A custom page for long-form writing: blog posts, build notes and event
write-ups, each a row in its own database. It opens on everything being
written, and a piece opens into a calm page to write it on.

It is its own thing. It borrows Daybreak's look (the photograph and the
glass) but shares no code with Daybreak or Lightful, and none of the pages
knows about the others.

## What it needs

- **Three databases**: blogs, builds and events. The columns the page uses are
  declared under `weave` in the worker's `src/index.ts`; bind each to your own.
  The names of the stage and status options the page looks for are in
  `src/pieces.ts`; change them there to match yours. A pill's choices are read
  from your database, so they need no changes.
- **A text column for the writing on each of the three**, named "Weave draft".
  A custom page cannot read or write a page's body, so the writing is kept
  here, as Markdown. A text column holds about 200,000 characters, which is a
  long piece; past that the page says so and stops saving the writing.
- **The Daybreak photos database** (optional), so this page shows the same
  photograph as your other Daybreak pages. Without it the page uses the ten
  photographs it carries.

## What it does and doesn't do

- **The library** is the opening screen: what is being written first, the
  fullest drafts at the top, then ideas, then what is out, newest first. Along
  the top are New piece and the three kinds, to show one at a time.
- **New piece** asks which kind, makes the row and opens it with the title
  ready to type in.
- **The writing surface** is one sheet: title, standfirst, the writing. The
  piece's details sit beside it as pills and lines. Everything is saved a
  moment after you stop typing, and only what changed is written.
- **Markdown is typed as Markdown.** "Read" shows the piece as it will read:
  headings, bold, italic, lists, quotes, links, code. The reading is drawn by
  a small reader in `src/markdown.ts`; it knows no tables, images or nested
  lists, and shows those as the text they are. A link is shown and not
  followed, because a custom page may only open addresses it was granted.
- **Word count and reading time** are worked out as you write. Where the
  database has a Reading time column, the page offers to fill it in.
- **The page never archives or deletes a piece.**
- A custom page cannot open another Notion page in its place. "Open in Notion"
  asks Notion to open the piece's own page.

## The writing and the page's body

The writing lives in the draft column. Two webhooks on the worker carry it to
and from the body of the piece's page:

- **Set in the page** replaces the body with the draft.
- **Bring in from the page** replaces the draft with the body, for a piece
  that was written in Notion.

Each takes two presses, and the second says what will be replaced. The page
cannot hear how it went (a webhook's reply is closed to a custom page), so it
says only that it asked.

Both are **off until you set them up**: with the addresses in `src/config.ts`
blank, the buttons are not shown and a line says the writing stays in the
draft column. To switch them on:

1. Share the worker's Notion connection with the three databases.
2. Set `WEAVE_DATABASE_IDS` in the worker's environment to the ids of the
   three databases, separated by commas. A page anywhere else is refused, and
   with nothing listed everything is refused.
3. Set `WEAVE_WEBHOOK_ORIGIN` (or `MEDIA_WEBHOOK_ORIGIN`, if Lightful's
   picture upload already set it) to the origin of the worker's webhooks, so
   the page is allowed to call them.
4. Put the two addresses from `ntn workers webhooks list` in `src/config.ts`.
   Keep them out of a public repository: the address is the only thing that
   lets a request in.

Safeguards in the worker: an empty draft never replaces a body; a body with
child pages or databases in it is not replaced (Notion refuses rather than
delete them); a body too long to bring in whole is not brought in.

**Not yet run against Notion:** both webhooks, and saving a draft longer than
2,000 characters from the page (it is written as several pieces of text in
one column, which the SDK's types allow). The local dev shell keeps writes in
memory only, so it shows that saving and making a piece work on the page, not
that Notion accepts them.

## Why not the shared text editor

`.agents/skills/text-editor` is a Notion-style editor for short rich text
that is saved, with its formatting, to a text property: a callout's sentence,
a caption. Weave's writing is long, is Markdown, and is carried into a page's
body as Markdown, so formatting held as rich-text marks would have to be
turned back into Markdown on every save. The writing is therefore a plain
field that grows with what is in it. There is no form anywhere on the page.

## Where things are

| File | What it holds |
| --- | --- |
| `src/pieces.ts` | The three kinds and their details, option names, the library's order, word count, reading time, cutting text for Notion. No React, no SDK. |
| `src/markdown.ts` | The small Markdown reader. No React, no SDK. |
| `src/Reading.tsx` | Draws what the reader gives back. |
| `src/Library.tsx` | The opening screen. |
| `src/Writer.tsx` | The writing surface and the details beside it. |
| `src/App.tsx` | The page: the logo, the menu along the top, the photograph. |
| `src/body.ts` | Asks the worker to carry writing to or from a page's body. |
| `src/config.ts` | The webhook addresses, how many rows are asked for, reading speed. |
| `src/pool.ts`, `src/photos.ts`, `src/sun.ts` | The photograph. The first two are the same files as Lightful's, and a test holds them so. |
| `src/Logo.tsx` | The logo at the top left. Swap it for your own. |
| `src/rows.ts` | Every call to Notion. |
| `STYLE.md` | The glass, pills, icons and motion borrowed from Daybreak. |

The worker's side is in the repository's `src/index.ts` (the last two
sections) and `src/weave-body.ts`.

## Previewing locally

```bash
ntn workers customblocks dev -- \
  --bind-data-source weave.blogs=weave_blogs.json \
  --bind-data-source weave.builds=weave_builds.json \
  --bind-data-source weave.events=weave_events.json
```

The sample pieces in `data/weave_*.json` are invented.
