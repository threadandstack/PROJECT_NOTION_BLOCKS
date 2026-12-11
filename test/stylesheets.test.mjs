import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

const BLOCKS = ["steplist", "tilting-callout", "palette", "bright-up-callout", "gallery", "daybreak", "daybreak-cms"]

test("every stylesheet closes each rule it opens", async () => {
  // One missing "}" makes the browser swallow every rule after it. In Palette
  // that once dropped the editor's white-space rule, so typed spaces jumped to
  // the end of the heading.
  for (const block of BLOCKS) {
    const css = await readFile(new URL(`../blocks/${block}/src/index.css`, import.meta.url), "utf8")
    const code = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:[^"\\]|\\.)*"/g, '""')
    let depth = 0
    let line = 1
    for (const char of code) {
      if (char === "\n") line += 1
      if (char === "{") depth += 1
      if (char === "}") depth -= 1
      assert.ok(depth >= 0, `${block}: a "}" with no rule open, near line ${line}`)
      assert.ok(depth <= 2, `${block}: rules nested too deep near line ${line}; a "}" is probably missing`)
    }
    assert.equal(depth, 0, `${block}: ${depth} rule(s) never closed`)
  }
})
