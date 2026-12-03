import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { hexToHsv, hsvToHex, normaliseHex, type Hsv } from "./cardColour"

type HexPickerProps = {
  /** The saved colour, as #RRGGBB. */
  value: string
  /** While dragging: the colour to show on the card, without saving it. */
  onPreview: (hex: string) => void
  /** When a drag or key press ends: the colour to save. */
  onPick: (hex: string) => void
}

/**
 * Any colour, picked by eye: a square for saturation (across) and brightness
 * (up), and a hue strip beneath it. Both work with the pointer and the arrow
 * keys (Shift for bigger steps). The card previews the colour while dragging,
 * and the colour is saved once, when the drag ends.
 */
export function HexPicker({ value, onPreview, onPick }: HexPickerProps) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value))
  const dragging = useRef(false)
  const latest = useRef(value)

  // Follow the saved colour (a preset or a typed hex), but keep the hue the
  // user chose when the colour is grey, where hex alone has no hue.
  useEffect(() => {
    if (dragging.current || (normaliseHex(value) ?? "") === latest.current) return
    const next = hexToHsv(value)
    setHsv((current) => (next.s === 0 || next.v === 0 ? { ...next, h: current.h } : next))
    latest.current = normaliseHex(value) ?? value
  }, [value])

  function show(next: Hsv) {
    setHsv(next)
    latest.current = hsvToHex(next)
    onPreview(latest.current)
  }

  function finish() {
    dragging.current = false
    onPick(latest.current)
  }

  function track(event: PointerEvent<HTMLDivElement>, read: (x: number, y: number) => Hsv) {
    const box = event.currentTarget.getBoundingClientRect()
    const x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width))
    const y = Math.max(0, Math.min(1, (event.clientY - box.top) / box.height))
    show(read(x, y))
  }

  const areaRead = (x: number, y: number): Hsv => ({ h: hsv.h, s: x * 100, v: (1 - y) * 100 })
  const hueRead = (x: number): Hsv => ({ ...hsv, h: x * 360 })

  function pointerHandlers(read: (x: number, y: number) => Hsv) {
    return {
      onPointerDown(event: PointerEvent<HTMLDivElement>) {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        event.currentTarget.focus()
        dragging.current = true
        track(event, read)
      },
      onPointerMove(event: PointerEvent<HTMLDivElement>) {
        if (dragging.current) track(event, read)
      },
      onPointerUp: finish,
      onPointerCancel: finish,
    }
  }

  function nudge(event: KeyboardEvent, change: (step: number) => Partial<Hsv> | null) {
    const step = event.shiftKey ? 10 : 1
    const delta = change(step)
    if (!delta) return
    event.preventDefault()
    const next = { ...hsv, ...delta }
    show({ h: (next.h + 360) % 360, s: clamp(next.s), v: clamp(next.v) })
  }

  const pure = hsvToHex({ h: hsv.h, s: 100, v: 100 })
  const current = hsvToHex(hsv)

  return (
    <div className="hex-picker">
      <div
        className="picker-area"
        style={{ backgroundColor: pure }}
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuetext={`Saturation ${Math.round(hsv.s)}%, brightness ${Math.round(hsv.v)}%`}
        aria-valuenow={Math.round(hsv.s)}
        {...pointerHandlers(areaRead)}
        onKeyDown={(event) =>
          nudge(event, (step) => {
            switch (event.key) {
              case "ArrowLeft":
                return { s: hsv.s - step }
              case "ArrowRight":
                return { s: hsv.s + step }
              case "ArrowUp":
                return { v: hsv.v + step }
              case "ArrowDown":
                return { v: hsv.v - step }
              default:
                return null
            }
          })
        }
        onKeyUp={(event) => event.key.startsWith("Arrow") && onPick(latest.current)}
      >
        <span
          className="picker-thumb"
          style={{ left: `${hsv.s}%`, top: `${100 - hsv.v}%`, background: current }}
          aria-hidden="true"
        />
      </div>
      <div
        className="picker-hue"
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        {...pointerHandlers((x) => hueRead(x))}
        onKeyDown={(event) =>
          nudge(event, (step) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowDown") return { h: hsv.h - step * 2 }
            if (event.key === "ArrowRight" || event.key === "ArrowUp") return { h: hsv.h + step * 2 }
            return null
          })
        }
        onKeyUp={(event) => event.key.startsWith("Arrow") && onPick(latest.current)}
      >
        <span className="picker-thumb" style={{ left: `${(hsv.h / 360) * 100}%`, background: pure }} aria-hidden="true" />
      </div>
    </div>
  )
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value))
}
