import "@fontsource-variable/inter/wght.css"
import "@fontsource-variable/inter/wght-italic.css"
import "@notionhq/custom-blocks/nds.css"
import { NotionCustomBlock } from "@notionhq/custom-blocks/react"
import ReactDOM from "react-dom/client"
import { App } from "./App"
import "./index.css"

const root = document.getElementById("root")
if (!root) throw new Error("Missing #root element")

// NotionCustomBlock applies Notion's design tokens to the document and keeps
// the block sized to its content, so neither needs wiring here.
ReactDOM.createRoot(root).render(
  <NotionCustomBlock
    errorFallback={(error) => (
      <div className="notice notice-error" role="alert">
        {error.message}
      </div>
    )}
  >
    <App />
  </NotionCustomBlock>
)
