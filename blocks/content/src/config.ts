/**
 * The few things to change when making this page your own.
 */

/** This page's name, shown in the switcher at the top left. */
export const THIS_PAGE = "Content"

/**
 * The other pages in the family, each with its Notion address. A page with no
 * address here is looked for in the database bound to "pages" (a links
 * database) under the same name, and left out if it isn't there either.
 *
 * THESE ADDRESSES ARE THE ORIGINAL AUTHOR'S WORKSPACE: a shared template must
 * ship with every url empty.
 */
export const SIBLINGS: { name: string; url: string }[] = [
  { name: "Daybreak", url: "https://app.notion.com/p/4308863b87d480a4b7f9c5704655f9a2" },
  { name: "Agents", url: "" },
  { name: "Weave", url: "" },
]

/** How many days "How it went" looks back over. */
export const RESULT_DAYS = 30

/** The most rows asked for from each database. */
export const POST_LIMIT = 80
export const RESULT_LIMIT = 60
