import type { DataSourceQueryOptions } from "@notionhq/custom-blocks/data-sources"
import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronIcon, KindIcon, kindOf } from "./icons"
import type { Menu } from "./menus"
import { MENU_LIMIT, menus } from "./menus"
import type { Row } from "./rows"
import { pickable } from "./Picker"
import { openLink, useRows } from "./rows"

/** What one row of each menu is called, for "2 documents selected". */
const NOUNS: Record<string, string> = { projects: "project", documents: "document", meetings: "meeting", sessions: "session", links: "link", tasks: "task" }

/** A row was chosen from a menu: the page shows it in its reader. */
export type OpenRow = (menu: Menu, row: Row, title: string) => void

/** The open menu's rows. Mounted only while its menu is open, so a closed menu asks Notion for nothing. */
function MenuList({ menu, onNotice, onOpen }: { menu: Menu; onNotice: (message: string) => void; onOpen: OpenRow }) {
  // A few extra rows are asked for, so dropping the ones `keep` rejects still leaves a full list.
  // menus.ts is kept free of the SDK, so its filters are typed here.
  const filter = menu.filter as DataSourceQueryOptions["filter"]
  const { rows, isLoading, error } = useRows(menu.source, { filter, sorts: menu.sorts, limit: MENU_LIMIT * 2 })
  const shown = rows.filter((row) => (menu.keep ? menu.keep(row.propertiesByKey) : true)).slice(0, MENU_LIMIT)

  if (error && rows.length === 0) return <p className="menu-quiet">This list can't be reached. Reload the page to try again.</p>
  if (shown.length === 0) return <p className={isLoading ? "menu-quiet is-waiting" : "menu-quiet"}>{isLoading ? "Fetching…" : menu.empty}</p>

  return (
    <ul className="menu-rows">
      {shown.map((row) => {
        const title = typeof row.propertiesByKey.title === "string" && row.propertiesByKey.title ? row.propertiesByKey.title : "Untitled"
        const url = menu.external && typeof row.propertiesByKey.url === "string" ? row.propertiesByKey.url : ""
        const note = menu.note(row.propertiesByKey)
        // A link goes straight to its address; anything else opens in the page's reader.
        const go = async () => {
          if (!url) return onOpen(menu, row, title)
          const result = await openLink(url)
          if (result.status === "error") onNotice(`Couldn't open that. ${result.error.message}`)
        }
        return (
          <li key={row.id} {...pickable(row, NOUNS[menu.source] ?? "item")}>
            <button type="button" className="menu-row" onClick={() => void go()} title={url || undefined}>
              <KindIcon name={kindOf(menu.source)} size={15} />
              <span className="menu-row-title">{title}</span>
              {note && <span className="menu-row-note">{note}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The row of menus along the top. One is open at a time; a click anywhere
 * else, or Escape, closes it.
 */
export function Menus({ year, onNotice, onOpen }: { year: number; onNotice: (message: string) => void; onOpen: OpenRow }) {
  const list = useMemo(() => menus(year), [year])
  const [open, setOpen] = useState<string | null>(null)
  const nav = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      // The selection's own menu and bar sit outside the row of menus but belong to what is open in it.
      if (event.target instanceof Element && event.target.closest(".pick-ui")) return
      if (nav.current && event.target instanceof Node && !nav.current.contains(event.target)) setOpen(null)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null)
    }
    document.addEventListener("pointerdown", outside)
    document.addEventListener("keydown", escape)
    return () => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("keydown", escape)
    }
  }, [open])

  return (
    <nav className="menus" ref={nav} aria-label="Shortcuts">
      {list.map((menu) => {
        const isOpen = open === menu.source
        return (
          <div key={menu.source} className="menu">
            <button
              type="button"
              className={isOpen ? "menu-button is-open" : "menu-button"}
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : menu.source)}
            >
              {menu.label}
              <ChevronIcon up={isOpen} />
            </button>
            {isOpen && (
              <div className="menu-list" role="region" aria-label={menu.label}>
                <MenuList
                  menu={menu}
                  onNotice={onNotice}
                  onOpen={(...chosen) => {
                    setOpen(null)
                    onOpen(...chosen)
                  }}
                />
              </div>
            )}
          </div>
        )
      })}
    </nav>
  )
}
