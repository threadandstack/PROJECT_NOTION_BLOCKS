import { useState } from "react"
import { KindIcon } from "./icons"
import type { Kind, Library as Shelves, Piece } from "./pieces"
import { countWords, dayText, KINDS, pieceName, whereText } from "./pieces"
import type { Row } from "./rows"
import { pickable } from "./Picker"

/**
 * The opening screen: everything being written, across the three databases.
 * It rests straight on the photograph: a shelf is a heading and a hairline,
 * and a piece is one row of it, pressed anywhere to open.
 */

/** A shelf shows this many pieces until asked for the rest, so the screen is never a wall of titles. */
/** The shelves whose pieces can be chosen and deleted from the page. */
const REMOVABLE: readonly string[] = ["writing", "ideas"]

const SHELVES: { key: keyof Shelves<unknown>; label: string; first: number; empty?: string }[] = [
  { key: "writing", label: "Being written", first: 8, empty: "Nothing in progress. New piece, above, starts one." },
  { key: "ideas", label: "Ideas", first: 5 },
  { key: "out", label: "Published", first: 5 },
  { key: "archived", label: "Archived", first: 0 },
]

const withCommas = (value: number) => value.toLocaleString("en-GB")

export function Library({
  shelves,
  only,
  now,
  quiet,
  onOpen,
}: {
  shelves: Shelves<Piece<Row>>
  /** The one kind being shown, or nothing for all three. */
  only: Kind | undefined
  now: Date
  /** Said in place of an empty shelf while the pieces are on their way, or can't be reached. */
  quiet: string | null
  onOpen: (piece: Piece<Row>) => void
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  return (
    <div className="view">
      <header className="view-head">
        <h1 className="view-title">{only ? KINDS[only].plural : "Library"}</h1>
      </header>

      {SHELVES.map((shelf) => {
        const all = shelves[shelf.key]
        if (all.length === 0 && !shelf.empty) return null
        const folded = !open[shelf.key] && all.length > shelf.first
        const pieces = folded ? all.slice(0, shelf.first) : all
        return (
          <section key={shelf.key} className="shelf" aria-label={shelf.label}>
            <h2 className="shelf-heading">
              {shelf.label}
              {all.length > 0 && <span className="shelf-count">{all.length}</span>}
            </h2>
            {all.length === 0 ? (
              <p className={quiet === "Fetching…" ? "quiet is-waiting" : "quiet"}>{quiet ?? shelf.empty}</p>
            ) : (
              <ul className="shelf-rows">
                {pieces.map((piece) => {
                  const words = countWords(piece.draft)
                  return (
                    // A piece that is out in the world is not deleted from here: that is done in Notion, on purpose.
                    <li key={`${piece.kind}:${piece.id}`} {...(REMOVABLE.includes(shelf.key) ? pickable(piece.row, "piece") : {})}>
                      <button type="button" className="piece" onClick={() => onOpen(piece)}>
                        <span className="piece-kind" title={KINDS[piece.kind].label}>
                          <KindIcon kind={piece.kind} />
                        </span>
                        <span className="piece-name">
                          <span className="piece-title">{pieceName(piece)}</span>
                          <span className="piece-facts">{[whereText(piece), words > 0 ? `${withCommas(words)} ${words === 1 ? "word" : "words"}` : "", dayText(piece.date, now)].filter(Boolean).join(" · ")}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {(folded || (open[shelf.key] && all.length > shelf.first)) && (
              <button type="button" className="link shelf-more" aria-expanded={!folded} onClick={() => setOpen((current) => ({ ...current, [shelf.key]: folded }))}>
                {folded ? (shelf.first === 0 ? `Show ${all.length}` : `Show all ${all.length}`) : "Show fewer"}
              </button>
            )}
          </section>
        )
      })}
    </div>
  )
}
