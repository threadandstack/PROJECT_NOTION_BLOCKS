import type { DataSourceQueryOptions } from "@notionhq/custom-blocks/data-sources"
import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronIcon } from "./icons"
import type { Menu } from "./menus"
import { MENU_LIMIT, menus, pageLinks } from "./menus"
import type { Row } from "./rows"
import { openLink, useRows } from "./rows"

/** A row was chosen from a menu: the page shows it in its reader. */
export type OpenRow = (menu: Menu, row: Row, title: string) => void

/** The open menu's rows. Mounted only while its menu is open, so a closed menu asks Notion for nothing. */
function MenuList({ menu, onNotice, onOpen }: { menu: Menu; onNotice: (message: string) => void; onOpen: OpenRow }) {
  // A few extra rows are asked for, so dropping the ones `keep` rejects still leaves a full list.
  // menus.ts is kept free of the SDK, so its filters are typed here.
  const filter = menu.filter as DataSourceQueryOptions["filter"]
  const { rows, isLoading, error } = useRows(menu.source, { filter, sorts: menu.sorts, limit: MENU_LIMIT * 2 })
  const shown = rows.filter((row) => (menu.keep ? menu.keep(row.propertiesByKey) : true)).slice(0, MENU_LIMIT)

  if (error && rows.length === 0) return <p className="menu-quiet">This list isn't reachable just now.</p>
  if (shown.length === 0) return <p className="menu-quiet">{isLoading ? "Fetching…" : menu.empty}</p>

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
          <li key={row.id}>
            <button type="button" className="menu-row" onClick={() => void go()} title={url || undefined}>
              <span className="menu-row-title">{title}</span>
              {note && <span className="menu-row-note">{note}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Buttons to the other pages in the family, for those with a link in the Links database. */
function Pages({ onNotice }: { onNotice: (message: string) => void }) {
  const { rows } = useRows("links", { limit: 100 })
  return (
    <>
      {pageLinks(rows).map((page) => (
        <button
          key={page.name}
          type="button"
          className="menu-button is-page"
          onClick={async () => {
            const result = await openLink(page.url)
            if (result.status === "error") onNotice(`Couldn't open ${page.name}. ${result.error.message}`)
          }}
        >
          {page.name}
        </button>
      ))}
    </>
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
      <Pages onNotice={onNotice} />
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
