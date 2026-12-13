import type { NotionPagePropertyWrite, NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { ask } from "./body"
import { PULL_WEBHOOK, READING_SPEED, SET_WEBHOOK } from "./config"
import { BackIcon, DetailsIcon, FieldIcon, KindIcon, OutIcon } from "./icons"
import type { Field, FieldType, Piece, Value } from "./pieces"
import { chunk, countWords, dayOnly, DRAFT_LIMIT, fits, KINDS, readingMinutes, readingText, slugOf } from "./pieces"
import { Editor } from "./Editor"
import { hasNotionBlocks } from "./markdown"
import { Reading } from "./Reading"
import type { Row, SourceProperty } from "./rows"

/**
 * The writing surface, which is the page itself: the piece down the middle,
 * its details in a quiet column beside it. It saves as you write. The writing
 * is Markdown, kept in the piece's draft column; "Set in the page" asks the
 * worker to put it in the page's body, and takes two presses because the
 * second one replaces what is there.
 */

/** Everything on the surface, by declared property key. `draft` is the writing. */
type Sheet = Record<string, Value>

const CORE: Field[] = [
  { key: "title", label: "Title", type: "text" },
  { key: "standfirst", label: "Standfirst", type: "text" },
  { key: "draft", label: "Writing", type: "text" },
]

const blank = (type: FieldType): Value => (type === "multi" ? [] : type === "check" ? false : "")

function sheetOf(piece: Piece<Row>, fields: readonly Field[]): Sheet {
  const sheet: Sheet = {}
  for (const field of fields) {
    const value = piece.values[field.key]
    if (field.type === "multi") sheet[field.key] = Array.isArray(value) ? value : []
    else if (field.type === "check") sheet[field.key] = value === true
    else if (field.type === "date") sheet[field.key] = dayOnly(typeof value === "string" ? value : "")
    else sheet[field.key] = typeof value === "string" ? value : ""
  }
  return sheet
}

const sameValue = (a: Value, b: Value) => (Array.isArray(a) && Array.isArray(b) ? a.join("\u0000") === b.join("\u0000") : a === b)

const plain = (value: string) => (value ? [{ plainText: value }] : [])

/** One value as a property write. The writing is cut into pieces Notion will take. */
function writeOf(field: Field, value: Value): NotionPagePropertyWrite {
  const words = typeof value === "string" ? value : ""
  switch (field.type) {
    case "status":
      return { type: "status", status: words ? { name: words } : null }
    case "select":
      return { type: "select", select: words ? { name: words } : null }
    case "multi":
      return { type: "multi_select", multiSelect: (Array.isArray(value) ? value : []).map((name) => ({ name })) }
    case "date":
      return { type: "date", date: words ? { start: words } : null }
    case "check":
      return { type: "checkbox", checkbox: value === true }
    case "url":
      return { type: "url", url: words.trim() || null }
    case "text":
      if (field.key === "title") return { type: "title", title: plain(words) }
      if (field.key === "draft") return { type: "rich_text", richText: chunk(words).map((plainText) => ({ plainText })) }
      return { type: "rich_text", richText: plain(words) }
  }
}

type Saving = "saved" | "waiting" | "saving" | "failed"

const SAVING_WORDS: Record<Saving, string> = { saved: "Saved", waiting: "Saving…", saving: "Saving…", failed: "Not saved" }

/** A field that is as tall as what is written in it, so the page scrolls and the field never does. */
function Growing({
  value,
  onChange,
  className,
  placeholder,
  label,
  autoFocus,
  maxLength,
}: {
  value: string
  onChange: (value: string) => void
  className: string
  placeholder: string
  label: string
  autoFocus?: boolean
  maxLength?: number
}) {
  const field = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const element = field.current
    if (!element) return
    element.style.height = "auto"
    element.style.height = `${element.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={field}
      className={className}
      value={value}
      rows={1}
      placeholder={placeholder}
      aria-label={label}
      autoFocus={autoFocus}
      maxLength={maxLength}
      spellCheck
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

function optionsOf(schema: SourceProperty | undefined): string[] {
  const options = (schema as { options?: readonly { name?: string }[] } | undefined)?.options ?? []
  return options.flatMap((option) => (option.name ? [option.name] : []))
}

/** One detail: its name in small capitals, and under it the pill or the line that changes it. */
function Detail({
  field,
  value,
  options,
  open,
  onOpen,
  onChange,
}: {
  field: Field
  value: Value
  options: readonly string[]
  /** Whether this detail's choices are laid out. Only one is at a time. */
  open: boolean
  onOpen: (open: boolean) => void
  onChange: (value: Value) => void
}) {
  const words = typeof value === "string" ? value : ""
  const body = () => {
    switch (field.type) {
      case "status":
      case "select": {
        if (!open) {
          return (
            <button type="button" className={words ? "chip" : "chip is-empty"} onClick={() => onOpen(true)} aria-expanded="false">
              {words || "None"}
            </button>
          )
        }
        // A status can't be emptied; a select can.
        const choices = field.type === "select" ? [...options, ""] : options
        return (
          <span className="choices">
            {choices.map((choice) => (
              <button
                key={choice || "none"}
                type="button"
                className={choice === words ? "chip is-on" : choice ? "chip" : "chip is-empty"}
                onClick={() => {
                  if (choice !== words) onChange(choice)
                  onOpen(false)
                }}
              >
                {choice || "None"}
              </button>
            ))}
          </span>
        )
      }
      case "multi": {
        const chosen = Array.isArray(value) ? value : []
        return (
          <span className="choices">
            {options.map((choice) => {
              const on = chosen.includes(choice)
              return (
                <button
                  key={choice}
                  type="button"
                  className={on ? "chip is-on" : "chip is-empty"}
                  aria-pressed={on}
                  onClick={() => onChange(on ? chosen.filter((name) => name !== choice) : options.filter((name) => name === choice || chosen.includes(name)))}
                >
                  {choice}
                </button>
              )
            })}
            {options.length === 0 && <span className="detail-none">No choices yet</span>}
          </span>
        )
      }
      case "check":
        return (
          <button type="button" className={value === true ? "chip is-on" : "chip is-empty"} aria-pressed={value === true} onClick={() => onChange(value !== true)}>
            {value === true ? "Yes" : "No"}
          </button>
        )
      case "date":
        return (
          <span className="date-pill">
            <input type="date" className={words ? "chip date-input" : "chip is-empty date-input"} value={words} aria-label={field.label} onChange={(event) => onChange(event.target.value)} />
            {words && (
              <button type="button" className="link" onClick={() => onChange("")}>
                Clear
              </button>
            )}
          </span>
        )
      case "url":
      case "text":
        return (
          <input
            className="detail-line"
            type="text"
            inputMode={field.type === "url" ? "url" : "text"}
            value={words}
            placeholder={field.type === "url" ? "https://" : "Add"}
            aria-label={field.label}
            maxLength={field.limit}
            onChange={(event) => onChange(event.target.value)}
          />
        )
    }
  }
  return (
    <div className="detail">
      <span className="label">
        <span className="label-name">
          <FieldIcon type={field.type} />
          {field.label}
        </span>
        {field.limit !== undefined && words.length > 0 && (
          <span className="detail-count">
            {words.length}/{field.limit}
          </span>
        )}
      </span>
      {body()}
      {field.hint && <span className="detail-hint">{field.hint}</span>}
    </div>
  )
}

/** What a carry between the draft and the page body will do, said before the second press. */
const CARRIES = {
  set: {
    label: "Set in the page",
    warning: "This replaces the body of this piece's page in Notion with what is written here.",
    confirm: "Yes, replace the page's body",
    sent: "Asked. The page's body follows in a moment; open it in Notion to see.",
  },
  pull: {
    label: "Bring in from the page",
    warning: "This replaces what is written here with the body of this piece's page in Notion.",
    confirm: "Yes, replace what is here",
    sent: "Asked. The writing here changes in a moment, once Notion has it.",
  },
} as const

type Carry = keyof typeof CARRIES

export function Writer({
  piece,
  schemas,
  fresh,
  onClose,
  onNotice,
}: {
  /** The piece being written, or nothing while a new one is still arriving from Notion. */
  piece: Piece<Row> | undefined
  /** The bound database's columns by declared key: a pill's choices live here. */
  schemas: Record<string, SourceProperty | undefined>
  /** True for a piece just made: the title is ready to type in. */
  fresh: boolean
  onClose: () => void
  onNotice: (message: string) => void
}) {
  const info = piece ? KINDS[piece.kind] : undefined
  const fields = useMemo(() => [...CORE, ...(info?.fields ?? [])], [info])

  const [sheet, setSheet] = useState<Sheet>(() => (piece ? sheetOf(piece, fields) : {}))
  const [saved, setSaved] = useState<Sheet>(() => (piece ? sheetOf(piece, fields) : {}))
  const [state, setState] = useState<Saving>("saved")
  // A piece brought in from Notion holds Notion's own blocks, which read as tags until drawn: open it to read.
  const [reading, setReading] = useState(() => !fresh && hasNotionBlocks(piece?.draft ?? ""))
  const [openDetail, setOpenDetail] = useState<string | null>(null)
  // The details stay out of the way until asked for: while writing, only the writing is on screen.
  const [showDetails, setShowDetails] = useState(false)
  // Focus sets back every line but the one being written.
  const [focus, setFocus] = useState(false)
  const [asking, setAsking] = useState<Carry | null>(null)
  const [carried, setCarried] = useState<string | null>(null)

  // What Notion holds changes under the page: the first arrival of a new piece, an edit made in
  // Notion, or the worker bringing the body in. Anything not being changed here follows it.
  const values = piece?.values
  useEffect(() => {
    if (!piece) return
    const incoming = sheetOf(piece, fields)
    setSheet((current) => {
      const next: Sheet = { ...current }
      for (const field of fields) if (!(field.key in current) || sameValue(current[field.key], savedRef.current[field.key])) next[field.key] = incoming[field.key]
      return next
    })
    setSaved((current) => {
      const next: Sheet = { ...current }
      for (const field of fields) if (!(field.key in sheetRef.current) || sameValue(sheetRef.current[field.key], current[field.key])) next[field.key] = incoming[field.key]
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, fields])
  const sheetRef = useRef(sheet)
  sheetRef.current = sheet
  const savedRef = useRef(saved)
  savedRef.current = saved

  const changed = fields.filter((field) => !sameValue(sheet[field.key] ?? blank(field.type), saved[field.key] ?? blank(field.type)))
  const dirty = changed.length > 0
  const writing = typeof sheet.draft === "string" ? sheet.draft : ""
  const tooLong = !fits(writing)
  const row = piece?.row

  /** Write down only what has changed. */
  const save = async (): Promise<boolean> => {
    if (!row) return false
    const now = sheetRef.current
    const then = savedRef.current
    const toWrite = fields.filter((field) => !sameValue(now[field.key] ?? blank(field.type), then[field.key] ?? blank(field.type)) && !(field.key === "draft" && !fits(String(now.draft ?? ""))))
    if (toWrite.length === 0) return true
    setState("saving")
    const properties: NotionPagePropertyWrites = {}
    for (const field of toWrite) properties[field.key] = writeOf(field, now[field.key])
    const result = await row.update({ properties })
    if (result.status === "error") {
      setState("failed")
      onNotice(`Couldn't save. ${result.error.message}`)
      return false
    }
    setSaved((current) => {
      const next = { ...current }
      for (const field of toWrite) next[field.key] = now[field.key]
      return next
    })
    setState("saved")
    return true
  }

  // Save a little after the last keystroke, so a sentence is one write, not fifty.
  const latest = useRef(save)
  latest.current = save
  useEffect(() => {
    if (!dirty || !row) return
    setState((current) => (current === "saving" ? current : "waiting"))
    const timer = setTimeout(() => void latest.current(), 900)
    return () => clearTimeout(timer)
  }, [sheet, dirty, row])

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      if (asking) setAsking(null)
      else if (openDetail) setOpenDetail(null)
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [asking, openDetail])

  const set = (key: string, value: Value) => setSheet((current) => ({ ...current, [key]: value }))

  if (!piece || !info) {
    return (
      <div className="writer">
        <p className="quiet is-waiting">Opening…</p>
      </div>
    )
  }

  const words = countWords(writing)
  const minutes = readingMinutes(words, READING_SPEED)
  const computed = readingText(minutes)
  const hasReadingTime = info.fields.some((field) => field.key === "readingTime")
  const hasSlug = info.fields.some((field) => field.key === "slug")
  const title = typeof sheet.title === "string" ? sheet.title : ""

  const carry = async (which: Carry) => {
    setAsking(null)
    // What is on the surface must be in the draft column before the worker reads it.
    if (which === "set" && !(await save())) return
    const sent = await ask(which === "set" ? SET_WEBHOOK : PULL_WEBHOOK, piece.id)
    if (!sent.ok) return onNotice(sent.reason)
    setCarried(CARRIES[which].sent)
  }
  const canCarry = Boolean(SET_WEBHOOK || PULL_WEBHOOK)

  return (
    <div className={showDetails ? "writer" : "writer is-alone"}>
      <div className="writer-page">
        <header className="writer-head">
          <button type="button" className="link" onClick={onClose}>
            <BackIcon /> Library
          </button>
          <span className="writer-kind">
            <KindIcon kind={piece.kind} size={14} />
            {info.label}
          </span>
          <span className={state === "failed" ? "writer-state is-failed" : "writer-state"} role="status">
            {dirty && state === "saved" ? "Saving…" : SAVING_WORDS[state]}
          </span>
          <button type="button" className={showDetails ? "link is-on" : "link"} aria-expanded={showDetails} onClick={() => setShowDetails(!showDetails)}>
            <DetailsIcon /> Details
          </button>
        </header>

        <Growing className="writer-title" value={title} onChange={(value) => set("title", value.replace(/\n/g, " "))} placeholder="Untitled" label="Title" autoFocus={fresh} />
        <Growing
          className="writer-standfirst"
          value={typeof sheet.standfirst === "string" ? sheet.standfirst : ""}
          onChange={(value) => set("standfirst", value)}
          placeholder="A sentence or two under the title"
          label={info.standfirst}
        />

        <div className="writer-bar">
          <span className="choices" role="group" aria-label="Write or read">
            <button type="button" className={reading ? "chip is-empty" : "chip is-on"} aria-pressed={!reading} onClick={() => setReading(false)}>
              Write
            </button>
            <button type="button" className={reading ? "chip is-on" : "chip is-empty"} aria-pressed={reading} onClick={() => setReading(true)}>
              Read
            </button>
          </span>
          {!reading && (
            <button type="button" className={focus ? "chip is-on" : "chip is-empty"} aria-pressed={focus} onClick={() => setFocus(!focus)}>
              Focus
            </button>
          )}
          <span className="writer-count">
            {words.toLocaleString("en-GB")} {words === 1 ? "word" : "words"}
            {words > 0 && <span className="writer-count-more"> · {computed}</span>}
          </span>
        </div>

        {reading ? (
          <Reading markdown={writing} />
        ) : (
          <Editor value={writing} onChange={(value) => set("draft", value)} placeholder="Start writing" label="The writing" focus={focus} />
        )}

        {tooLong && (
          <p className="writer-warning" role="alert">
            This is longer than the draft column can hold ({DRAFT_LIMIT.toLocaleString("en-GB")} characters), so the writing isn't being saved. Shorten it, or split the piece in two.
          </p>
        )}

        <footer className="writer-foot">
          {canCarry ? (
            asking ? (
              <div className="carry-ask" role="alertdialog" aria-label={CARRIES[asking].label}>
                <p className="hint">{CARRIES[asking].warning}</p>
                <span className="choices">
                  <button type="button" className="chip is-on" onClick={() => void carry(asking)}>
                    {CARRIES[asking].confirm}
                  </button>
                  <button type="button" className="chip" onClick={() => setAsking(null)}>
                    Not now
                  </button>
                </span>
              </div>
            ) : (
              <span className="choices">
                {SET_WEBHOOK && (
                  <button type="button" className="chip" disabled={!writing.trim() || tooLong} onClick={() => setAsking("set")}>
                    {CARRIES.set.label}
                  </button>
                )}
                {PULL_WEBHOOK && (
                  <button type="button" className="chip" onClick={() => setAsking("pull")}>
                    {CARRIES.pull.label}
                  </button>
                )}
              </span>
            )
          ) : null}
          {carried && !asking && (
            <p className="hint" role="status">
              {carried}
            </p>
          )}
          <button type="button" className="link" onClick={() => void piece.row.open().then((opened) => opened.status === "error" && onNotice(`Couldn't open it. ${opened.error.message}`))}>
            Open in Notion <OutIcon />
          </button>
        </footer>
      </div>

      {showDetails && (
      <aside className="details" aria-label="Details">
        {/* On a phone the details open above the writing and push their button out of sight, so they carry their own way out. */}
        <button type="button" className="link details-close" onClick={() => setShowDetails(false)}>
          <DetailsIcon /> Hide details
        </button>
        {info.fields.map((field) => (
          <Detail
            key={field.key}
            field={field}
            value={sheet[field.key] ?? blank(field.type)}
            options={optionsOf(schemas[field.key])}
            open={openDetail === field.key}
            onOpen={(open) => setOpenDetail(open ? field.key : null)}
            onChange={(value) => set(field.key, value)}
          />
        ))}
        {hasReadingTime && words > 0 && sheet.readingTime !== computed && (
          <button type="button" className="link" onClick={() => set("readingTime", computed)}>
            Set the reading time to {computed}
          </button>
        )}
        {hasSlug && title.trim() && sheet.slug !== slugOf(title) && (
          <button type="button" className="link" onClick={() => set("slug", slugOf(title))}>
            Make the slug from the title
          </button>
        )}
      </aside>
      )}
    </div>
  )
}
