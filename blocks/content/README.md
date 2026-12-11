# Content

A custom page in the Daybreak family: the same photograph and glass, for
writing social posts, seeing how each network will show them, sending them,
and seeing how they did.

It stands on its own. Nothing here imports from another block, and it works
whether or not the Daybreak page is set up.

## What it needs

- **A posts database** with a title, a Status select, a Channels multi-select,
  a text column for the words, and a date to publish at. The names of the
  Status options are in `src/posts.ts`; change them there to match yours.
- **Something that publishes.** The page never talks to a social network. It
  sets Status to one of the publish options and a separate worker does the
  sending. Without that worker the page still writes and previews; the publish
  buttons just set a status nobody acts on.
- **A results database** (optional) with impressions and an engagement rate
  per published post.
- **Addresses for the other pages** (optional), in `src/config.ts`. A page
  with no address there is looked for by name in a links database instead.

## What it does and doesn't do

- Words are saved a moment after you stop typing. A new post is made on its
  first save, as a draft.
- Sending takes two presses: one to choose how, one to confirm.
- A post can be edited until it has been handed to the publishing worker.
- The previews are likenesses of each network's feed, drawn plainly. Character
  limits are the published ones; where a feed cuts a post off is approximate.
- Pictures are attached in Notion. The page can't upload files, and it can't
  read or write a post's page body, only its properties.

## Where things are

| File | What it holds |
| --- | --- |
| `src/posts.ts` | Statuses, network limits, what may be sent, the results summary. No React, no SDK. |
| `src/Previews.tsx` | The network likenesses. |
| `src/Composer.tsx` | The writing screen. |
| `src/App.tsx` | The page: the lists, the results, the switcher. |
| `src/rows.ts` | Every call to Notion. |
| `src/config.ts` | The page's name, its siblings, how far back results look. |
| `STYLE.md` | The glass, pills and motion shared with Daybreak. |
