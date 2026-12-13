import { Fragment, useMemo } from "react"
import { PictureIcon, StackIcon, TickBox } from "./icons"
import type { Block, Inline } from "./markdown"
import { blocks } from "./markdown"

/**
 * A piece as it will read. Everything is drawn as elements from plain data,
 * so nothing typed is ever treated as HTML. A link is shown, not followed:
 * a custom page may only open addresses it has been granted. A picture, a
 * database or a file is named, not shown: those live in the page in Notion.
 */
function Line({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((part, at) => {
        switch (part.type) {
          case "text":
            return <Fragment key={at}>{part.text}</Fragment>
          case "strong":
            return (
              <strong key={at}>
                <Line parts={part.children} />
              </strong>
            )
          case "em":
            return (
              <em key={at}>
                <Line parts={part.children} />
              </em>
            )
          case "strike":
            return (
              <s key={at}>
                <Line parts={part.children} />
              </s>
            )
          case "code":
            return <code key={at}>{part.text}</code>
          case "link":
            return (
              <span key={at} className="read-link" title={part.href}>
                <Line parts={part.children} />
              </span>
            )
          case "colour":
            return (
              <span key={at} className={`read-colour is-${part.colour}`}>
                <Line parts={part.children} />
              </span>
            )
          case "mention":
            return (
              <span key={at} className="read-link">
                {part.text}
              </span>
            )
          case "break":
            return <br key={at} />
        }
      })}
    </>
  )
}

function Parts({ blocks: parts }: { blocks: Block[] }) {
  return (
    <>
      {parts.map((block, at) => (
        <Part key={at} block={block} />
      ))}
    </>
  )
}

function Part({ block }: { block: Block }) {
  switch (block.type) {
    case "heading": {
      const Tag = (["h2", "h3", "h4"] as const)[block.level - 1]
      return (
        <Tag className={`read-h${block.level}`}>
          <Line parts={block.children} />
        </Tag>
      )
    }
    case "paragraph":
      return (
        <p>
          <Line parts={block.children} />
        </p>
      )
    case "list": {
      const Tag = block.ordered ? "ol" : "ul"
      return (
        <Tag className={block.kind === "todo" ? "read-todos" : undefined}>
          {block.items.map((item, at) => (
            <li key={at} className={item.checked ? "is-done" : undefined}>
              {block.kind === "todo" && (
                <span className="read-tick">
                  <TickBox checked={item.checked === true} />
                </span>
              )}
              <Line parts={item.children} />
              {item.blocks.length > 0 && <Parts blocks={item.blocks} />}
            </li>
          ))}
        </Tag>
      )
    }
    case "quote":
      return (
        <blockquote>
          <Line parts={block.children} />
        </blockquote>
      )
    case "code":
      return <pre>{block.text}</pre>
    case "rule":
      return <hr />
    case "callout":
      return (
        <aside className="read-callout">
          {block.icon && (
            <span className="read-callout-icon" aria-hidden="true">
              {block.icon}
            </span>
          )}
          <div className="read-callout-body">
            <Parts blocks={block.blocks} />
          </div>
        </aside>
      )
    case "columns":
      return (
        <div className="read-columns" style={{ gridTemplateColumns: `repeat(${Math.max(1, block.columns.length)}, minmax(0, 1fr))` }}>
          {block.columns.map((column, at) => (
            <div key={at} className="read-column">
              <Parts blocks={column} />
            </div>
          ))}
        </div>
      )
    case "toggle":
      return (
        <details className="read-toggle">
          <summary>
            <Line parts={block.summary} />
          </summary>
          <div className="read-toggle-body">
            <Parts blocks={block.blocks} />
          </div>
        </details>
      )
    case "table":
      return (
        <div className="read-table">
          <table>
            <tbody>
              {block.rows.map((row, at) => (
                <tr key={at}>
                  {row.map((cell, column) =>
                    block.header && at === 0 ? (
                      <th key={column} scope="col">
                        <Line parts={cell} />
                      </th>
                    ) : (
                      <td key={column}>
                        <Line parts={cell} />
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case "picture":
      return (
        <p className="read-kept">
          <PictureIcon />
          <span>{block.caption || "Picture"}</span>
        </p>
      )
    case "elsewhere":
      return (
        <p className="read-kept">
          <StackIcon />
          <span>{block.name || block.what}</span>
        </p>
      )
  }
}

export function Reading({ markdown }: { markdown: string }) {
  const parts = useMemo(() => blocks(markdown), [markdown])
  if (parts.length === 0) return <p className="read-empty">Nothing written yet.</p>
  return (
    <div className="read">
      <Parts blocks={parts} />
    </div>
  )
}
