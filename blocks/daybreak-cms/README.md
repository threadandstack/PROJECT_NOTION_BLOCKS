# Daybreak CMS

A custom page for writing social posts, seeing how each network will show
them, sending them, and seeing how they did.

It is its own thing. It borrows Daybreak's look (the photograph and the
glass) but shares no code with it, and neither page knows about the other.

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

## What it does and doesn't do

- Words are saved a moment after you stop typing. A new post is made on its
  first save, as a draft.
- Sending takes two presses: one to choose how, one to confirm.
- The whole page is the writing surface: the words on the left, the
  likenesses on the right, nothing in a window. It opens on a blank post.
- The post lists are menus along the top, as on Daybreak. Where Daybreak has
  the weather, this has the last 30 days of results; press it for the
  analytics.
- The analytics view fills the page in place of the writing surface: totals
  to date, impressions, engagement and posts by month for the last 12 months,
  posts by channel, and the most seen posts. The dashed levels on the charts
  are set in `src/config.ts`.
- A custom page cannot open another Notion page in its place, so there are no
  buttons to other pages: move between them with Notion's sidebar.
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
| `src/Composer.tsx` | The writing surface. |
| `src/Dashboard.tsx` | The analytics view and its charts. |
| `src/analytics.ts` | The sums behind the analytics, with no SDK in them. |
| `src/App.tsx` | The page: the logo, the menus and the results. |
| `src/Logo.tsx` | The logo at the top left. Swap it for your own. |
| `src/rows.ts` | Every call to Notion. |
| `src/config.ts` | How far back results look, and how many rows are asked for. |
| `STYLE.md` | The glass, pills and motion shared with Daybreak. |
