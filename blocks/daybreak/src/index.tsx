import "@fontsource-variable/inter/wght.css"
import "@fontsource-variable/crimson-pro/wght.css"
import "@fontsource-variable/crimson-pro/wght-italic.css"
import { NotionCustomBlock } from "@notionhq/custom-blocks/react"
import ReactDOM from "react-dom/client"
import { App } from "./App"
import "./index.css"

const root = document.getElementById("root")
if (!root) throw new Error("Missing #root element")

// The page is a photograph with its own type and colours, so it doesn't load
// Notion's design tokens: it should look the same in light and dark mode.
ReactDOM.createRoot(root).render(
  <NotionCustomBlock
    errorFallback={(error) => (
      <div className="notice" role="alert">
        {error.message}
      </div>
    )}
  >
    <App />
  </NotionCustomBlock>
)
