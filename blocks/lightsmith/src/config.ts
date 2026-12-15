/**
 * The few things to change when making this page your own.
 */

/** How many days "How it went" looks back over. */
export const RESULT_DAYS = 30

/** The most rows asked for from each database. */
export const POST_LIMIT = 80
/** Results feed the analytics view, which sums every post; 999 is the most Notion gives a page. */
export const RESULT_LIMIT = 999

/** Snapshots asked for when a published post is opened: one post's own, so a few months of daily ones. */
export const SNAPSHOT_LIMIT = 300
/** Videos asked for. */
export const VIDEO_LIMIT = 200

/** The dashed levels on the analytics charts: what a normal month looks like, and what to aim for. */
export const IMPRESSION_MARKS = [
  { value: 5000, label: "Normal month, 5k" },
  { value: 20000, label: "Target, 20k" },
]
export const ENGAGEMENT_MARKS = [
  { value: 2, label: "Normal month, 2%" },
  { value: 5, label: "Target, 5%" },
]

/**
 * Where pictures are sent: the address of the worker's postMedia webhook (see
 * src/media.ts). THE ORIGINAL AUTHOR'S: it must be blank in a template, and a
 * reader sets their own from `ntn workers webhooks list`. Blank means the page
 * offers no upload and pictures are added in Notion.
 */
export const MEDIA_WEBHOOK: string = "https://36611786708.webhook.notionusercontent.com/webhooks/worker/bbd9bf1d-df73-40f6-991f-470984d40eaa/01a0ac0b-fb08-7215-9c3b-81857332266c/K_CjnRvLg_eZ2ERU/postMedia"
