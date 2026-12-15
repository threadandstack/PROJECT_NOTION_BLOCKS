# Lightsmith

A custom page for writing social posts, seeing how each network will show
them, sending them, and seeing how they did.

It is its own thing. It borrows Daybreak's look (the photograph and the
glass) but shares no code with it, and neither page knows about the other.

## What it needs

- **A posts database** with a title, a Status select, a Channels multi-select,
  a text column for the words, and a date to publish at. The names of the
  Status options are in `src/posts.ts`; change them there to match yours.
- **For Story Builder**, two more columns on the posts database: a Campaign
  select and a Story order number.
- **Something that publishes.** The page never talks to a social network. It
  sets Status to one of the publish options and a separate worker does the
  sending. Without that worker the page still writes and previews; the publish
  buttons just set a status nobody acts on.
- **A results database** (optional) with impressions and an engagement rate
  per published post.
- **A snapshots database** (optional) with dated copies of each post's
  figures, tied to the post by its Buffer id. It draws a published post's
  growth since it went out. Without it, that line simply isn't shown.
- **A videos database** (optional) with a title and a Status. The names of
  its Status options are in `src/videoPlan.ts`; change them to match yours.

## What it does and doesn't do

- Words are saved a moment after you stop typing. A new post is made on its
  first save, as a draft.
- Sending takes two presses: one to choose how, one to confirm.
- The page opens on Home: one sentence on what is in motion, then what needs
  a look, what is going out, what is in draft and a line to add an idea on;
  beside them, how the last 30 days moved against the 30 before, the weeks as
  a line, and the newest published posts. Each heading leads on to the full
  view, and the logo leads back.
- Along the top are New post, Home, the scratchpad, the content board, Story
  builder, the videos and the analytics; the list of published posts sits under the
  analytics. Where Daybreak has the weather, this has the last 30 days of
  results; press it for the analytics too.
- The content board is what is being drafted, on hold, going out and just
  published, a column each.
- Story builder gathers posts into campaigns and keeps each in the order it
  should be read. A campaign is a name shared by its posts; a post's place is
  a number on its own row, so the order can be sorted by in Notion too. Up to
  two campaigns sit side by side, with the posts in none beside them. Drag a
  post to its place, within a campaign or across; the buttons under a post
  (Earlier, Later, To another campaign, Take out) do the same without
  dragging. It never sends a post or changes its status.
- Videos are planned here and written in their own Notion pages. Add an idea
  by name; press a video's circle to move it on a step (idea, planned, script,
  shoot, edit, done); press its row to open its page. Cancelled and held
  videos are left off, and the page never archives one.
- The scratch pad holds ideas, which are only a name. Type one and press
  Enter; "Start drafting" moves an idea on to the board and opens it.
- Writing fills the page: the words on the left, the likenesses on the right,
  nothing in a window.
- A published post is read, not edited: its likeness on the left and its own
  results on the right. A post chosen from the analytics opens the same way,
  from the words the analytics hold if it was not written here. Under its
  figures is a line of how it grew since it went out, once there are two days
  of snapshots to join.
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
| `src/Views.tsx` | The board, the scratch pad and the published list. |
| `src/Published.tsx` | A published post beside its own results. |
| `src/Home.tsx`, `src/glance.ts` | Home, and the sentences and weeks behind it. |
| `src/Growth.tsx`, `src/snapshots.ts` | A post's growth line, and how snapshots become it. |
| `src/StoryBuilder.tsx`, `src/story.ts` | Story builder, and the rules for a campaign's order. |
| `src/Videos.tsx`, `src/videoPlan.ts` | The videos view, its statuses and their order. |
| `src/App.tsx` | The page: the logo, the places along the top and the results. |
| `src/Logo.tsx` | The logo at the top left. Swap it for your own. |
| `src/rows.ts` | Every call to Notion. |
| `src/config.ts` | How far back results look, and how many rows are asked for. |
| `STYLE.md` | The glass, pills, icons and motion shared with Daybreak, and the rule of few rectangles. |

## Picture upload

A custom page cannot upload files yet, so pictures go by way of a webhook on the
worker. [UPLOADS.md](UPLOADS.md) says how that works and exactly what to remove
when the SDK can upload.
