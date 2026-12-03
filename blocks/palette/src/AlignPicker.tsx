import { ALIGN_X, ALIGN_Y, type AlignX, type AlignY } from "./palette"

type Props = {
  x: AlignX
  y: AlignY
  disabled: boolean
  onChange: (next: { x: AlignX; y: AlignY }) => void
}

const WORDS: Record<AlignX | AlignY, string> = {
  left: "left",
  centre: "centre",
  right: "right",
  top: "Top",
  middle: "Middle",
  bottom: "Bottom",
}

/**
 * Where a swatch's name and hex sit: a 3×3 grid of dots standing for the
 * swatch, as design tools draw it. The chosen spot is filled in.
 */
export function AlignPicker({ x, y, disabled, onChange }: Props) {
  return (
    <div className="align-picker" role="radiogroup" aria-label="Text position in each swatch">
      {ALIGN_Y.map((row) =>
        ALIGN_X.map((column) => {
          const chosen = row === y && column === x
          const label = `${WORDS[row]} ${WORDS[column]}`
          return (
            <button
              key={`${row}-${column}`}
              type="button"
              role="radio"
              aria-checked={chosen}
              aria-label={label}
              title={label}
              className={`align-cell ${chosen ? "is-chosen" : ""}`}
              disabled={disabled}
              onClick={() => !chosen && onChange({ x: column, y: row })}
            >
              <span className="align-dot" aria-hidden="true" />
            </button>
          )
        })
      )}
    </div>
  )
}
