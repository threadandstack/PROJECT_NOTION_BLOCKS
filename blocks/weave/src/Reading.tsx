import { Fragment, useMemo } from "react"
import type { Block, Inline } from "./markdown"
import { blocks } from "./markdown"

/**
 * A piece as it will read. Everything is drawn as elements from plain data,
 * so nothing typed is ever treated as HTML. A link is shown, not followed:
 * a custom page may only open addresses it has been granted.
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
          case "code":
            return <code key={at}>{part.text}</code>
          case "link":
            return (
              <span key={at} className="read-link" title={part.href}>
                <Line parts={part.children} />
              </span>
            )
        }
      })}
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
        <Tag>
          {block.items.map((item, at) => (
            <li key={at}>
              <Line parts={item} />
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
  }
}

export function Reading({ markdown }: { markdown: string }) {
  const parts = useMemo(() => blocks(markdown), [markdown])
  if (parts.length === 0) return <p className="read-empty">Nothing written yet.</p>
  return (
    <div className="read">
      {parts.map((block, at) => (
        <Part key={at} block={block} />
      ))}
    </div>
  )
}
