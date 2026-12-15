# Picture upload: how it works today, and what to unhook

Read this before touching picture upload in Lightsmith, and especially when the
custom blocks SDK gains a way to upload files.

## Why it is built the way it is

As of `@notionhq/custom-blocks` 0.10.2 (checked 11 December 2026) a custom page
cannot upload a file. It can only attach a file Notion already hosts. So
Lightsmith sends each picture to a webhook on this repo's worker, and the worker
uploads it to Notion and adds it to the post.

Notion has told the owner that upload from custom blocks is being worked on.
There is no date and **no published design**: nobody here knows what the API
will look like. Everything under "When the SDK can upload" is a guide to what
to look for, not a description of a real API.

## The parts, and what each exists for

| Part | Where | Exists only because the page can't upload? |
| --- | --- | --- |
| The `postMedia` webhook | `src/index.ts`, under "Pictures for posts" | Yes |
| Reading and checking what the page sent | `src/media-upload.ts`, `test/media-upload.test.mjs` | Yes |
| The webhook's address | `MEDIA_WEBHOOK` in `blocks/lightsmith/src/config.ts` | Yes |
| The grant for the webhook's origin | `MEDIA_WEBHOOK_ORIGIN` in the `content` block's `grants`, `src/index.ts` | Yes |
| Sending the picture | `sendPicture` in `blocks/lightsmith/src/media.ts` | Yes |
| Shrinking to 540 KB | `prepare`, `fitWithin`, `SEND_LIMIT`, `SIDES`, `QUALITIES` in `media.ts` | Mostly: see below |
| Waiting for the picture to appear | `Composer.tsx`, where it watches `mediaCount` for up to 45 seconds | Yes |
| The "Add a picture" control, drop and paste | `Composer.tsx` | No: keep it |
| Showing attached pictures | `Previews.tsx`, the `media` property | No: keep it |

Outside the repository:

- **Worker environment**: `NOTION_API_TOKEN` (the worker's own Notion
  connection, which must be shared with the Social Publishing database) and
  `MEDIA_WEBHOOK_ORIGIN`. See them with `ntn workers env list`.
- **Templates repo**: `SYNC.md` in PROJECT_NOTION_BLOCK_TEMPLATES says a
  template must carry an empty `MEDIA_WEBHOOK`.

## Limits that come from the workaround

- A webhook request is refused above roughly 800 KB, so a picture must be at
  most about 560 KB once encoded. The page shrinks every picture to 540 KB as
  a JPEG. That costs quality, and it rules out video and GIFs that move.
- The webhook answers without CORS headers, so the page sends `no-cors` and
  cannot read the reply. It learns the upload worked only by seeing the post's
  picture count rise.
- The webhook's address is in a public repository. Anyone with it could send
  junk; they could not add a picture to a post without that post's page id.

## When the SDK can upload

1. Read the new SDK's docs for files (`docs/pages.md`, "Files, page icons, and
   covers", and the changelog). Look for: a way to turn a `File` or `Blob`
   into something a `files` property write accepts; any size limit; whether a
   new grant or a re-approval is needed.
2. Replace the body of the upload in `Composer.tsx`: instead of `prepare` then
   `sendPicture` then waiting, upload through the SDK and write the result to
   the post's `media` property with `row.update`. The `posts` source already
   has `page.update`. Change `media`'s description in `src/index.ts`, which
   says "Read only".
3. Keep `prepare` only if the SDK has a size limit worth shrinking for;
   otherwise delete it and send the original, so quality and video come back.
4. Delete, in one change: the `postMedia` webhook, `src/media-upload.ts`, its
   test, `sendPicture`, `MEDIA_WEBHOOK`, and the `MEDIA_WEBHOOK_ORIGIN` grant.
   `test/lightsmith.test.mjs` has a guard that `media.ts` makes exactly one
   request, to the webhook: update it to say the page makes none.
5. Ask the owner before removing anything outside the repo: unsetting
   `NOTION_API_TOKEN` and `MEDIA_WEBHOOK_ORIGIN`, and removing the worker's
   connection from Social Publishing. Check nothing else in the worker uses
   the token first.
6. Remove the webhook rule from `SYNC.md` in the templates repo.
7. Update this file, or delete it and say so in the README.

If the new API turns out not to fit (for example it uploads but cannot write
to a `files` property), keep the webhook and record here what was found.
