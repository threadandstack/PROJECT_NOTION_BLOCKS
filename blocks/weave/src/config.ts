/**
 * The few things to change when making this page your own.
 */

/** The most rows asked for from each database. */
export const PIECE_LIMIT = 200

/** How fast a reader reads, in words a minute, for the reading time. */
export const READING_SPEED = 230

/**
 * Where the page asks for writing to be carried between a piece's draft
 * column and its page body: the addresses of the worker's weaveSet and
 * weavePull webhooks (see src/body.ts). THE ORIGINAL AUTHOR'S: they must be
 * blank in a template, and a reader sets their own from
 * `ntn workers webhooks list`. Blank means the page offers neither, and the
 * writing simply stays in the draft column.
 */
export const SET_WEBHOOK: string = ""
export const PULL_WEBHOOK: string = ""
