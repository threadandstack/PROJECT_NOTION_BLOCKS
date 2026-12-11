import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

const BLOCKS = ["steplist", "tilting-callout", "palette", "bright-up-callout", "gallery", "daybreak", "daybreak-cms"]

test("every block bundles Inter and sets it as the sans font", async () => {
  // The sandbox blocks web fonts, so Inter must be imported into the bundle.
  // Without it, blocks fall back to the system font and stop matching Notion.
  for (const block of BLOCKS) {
    const entry = await readFile(new URL(`../blocks/${block}/src/index.tsx`, import.meta.url), "utf8")
    assert.match(entry, /import "@fontsource-variable\/inter\/wght\.css"/, `${block} doesn't bundle Inter`)

    const css = await readFile(new URL(`../blocks/${block}/src/index.css`, import.meta.url), "utf8")
    assert.match(css, /#root \{[^}]*--font-sans: "Inter Variable"/, `${block} doesn't use Inter`)
  }
})
