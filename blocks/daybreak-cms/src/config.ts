/**
 * The few things to change when making this page your own.
 */

/** How many days "How it went" looks back over. */
export const RESULT_DAYS = 30

/** The most rows asked for from each database. */
export const POST_LIMIT = 80
/** Results feed the analytics view, which sums every post; 999 is the most Notion gives a page. */
export const RESULT_LIMIT = 999

/** The dashed levels on the analytics charts: what a normal month looks like, and what to aim for. */
export const IMPRESSION_MARKS = [
  { value: 5000, label: "Normal month, 5k" },
  { value: 20000, label: "Target, 20k" },
]
export const ENGAGEMENT_MARKS = [
  { value: 2, label: "Normal month, 2%" },
  { value: 5, label: "Target, 5%" },
]
