import { KindIcon } from "./icons"
import type { Kind, Library as Shelves, Piece } from "./pieces"
import { countWords, dayText, KINDS, pieceName, whereText } from "./pieces"
import type { Row } from "./rows"

/**
 * The opening screen: everything being written, across the three databases.
 * It rests straight on the photograph: a shelf is a heading and a hairline,
 * and a piece is one row of it, pressed anywhere to open.
 */

const SHELVES: { key: keyof Shelves<unknown>; label: string; empty?: string }[] = [
  { key: "writing", label: "Being written", empty: "Nothing in progress." },
  { key: "ideas", label: "Ideas" },
  { key: "out", label: "Out" },
  { key: "archived", label: "Archived" },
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
  return (
    <div className="view">
      <header className="view-head">
        <h1 className="view-title">{only ? KINDS[only].plural : "Library"}</h1>
      </header>

      {SHELVES.map((shelf) => {
        const pieces = shelves[shelf.key]
        if (pieces.length === 0 && !shelf.empty) return null
        return (
          <section key={shelf.key} className="shelf" aria-label={shelf.label}>
            <h2 className="shelf-heading">
              {shelf.label}
              {pieces.length > 0 && <span className="shelf-count">{pieces.length}</span>}
            </h2>
            {pieces.length === 0 ? (
              <p className="quiet">{quiet ?? shelf.empty}</p>
            ) : (
              <ul className="shelf-rows">
                {pieces.map((piece) => {
                  const words = countWords(piece.draft)
                  return (
                    <li key={`${piece.kind}:${piece.id}`}>
                      <button type="button" className="piece" onClick={() => onOpen(piece)}>
                        <span className="piece-kind" title={KINDS[piece.kind].label}>
                          <KindIcon kind={piece.kind} />
                        </span>
                        <span className="piece-name">
                          <span className="piece-title">{pieceName(piece)}</span>
                          {piece.standfirst && <span className="piece-standfirst">{piece.standfirst}</span>}
                        </span>
                        <span className="piece-where">{whereText(piece)}</span>
                        <span className="piece-words">{words > 0 ? `${withCommas(words)} ${words === 1 ? "word" : "words"}` : "–"}</span>
                        <span className="piece-date">{dayText(piece.date, now) || "–"}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
