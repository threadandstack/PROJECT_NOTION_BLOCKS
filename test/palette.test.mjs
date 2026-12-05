import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import test from "node:test"
import {
  contrastRatio,
  contrastSummary,
  cssVariables,
  duplicateHexes,
  formatColour,
  hexToRgb,
  hslToHex,
  indexNames,
  inkFor,
  rgbToHsl,
  nearestName,
  normaliseHex,
  parsePalette,
  textOn,
} from "../blocks/palette/src/colour.ts"
import {
  findTitleRow,
  LAYOUTS,
  roleChoices,
  ROLES,
  isTitleRow,
  label,
  nextPosition,
  readSettings,
  toColours,
  writeSettings,
} from "../blocks/palette/src/palette.ts"

const workerUrl = new URL("../src/index.ts", import.meta.url)
const blockDir = new URL("../blocks/palette/src/", import.meta.url)

function row(id, propertiesByKey) {
  return { id, propertiesByKey }
}

// ── Declaration ────────────────────────────────────────────────────────────

test("declares the palette block, its properties and its grant", async () => {
  const source = await readFile(workerUrl, "utf8")
  const block = source.slice(source.indexOf('worker.customBlock("palette"'))
  assert.match(block, /name:\s*"Palette"/)
  assert.match(block, /slashCommand:\s*"palette"/)
  assert.match(block, /path:\s*"\.\/blocks\/palette"/)
  assert.match(block, /command:\s*"npx vite build"/)
  assert.match(block, /grants:\s*\[\{ action: "page", resource: "data_source:colours" \}\]/)
  for (const key of ["name", "hex", "position", "role", "notes", "kind"]) {
    assert.match(block, new RegExp(`${key}:\\s*\\{`), `missing ${key} property`)
  }
})

test("every block declares a grant for each of its data sources", async () => {
  // Since SDK 0.7 a deploy fails if any declared data source has no page grant.
  const source = await readFile(workerUrl, "utf8")
  for (const key of ["steps", "callouts", "colours"]) {
    assert.match(source, new RegExp(`resource: "data_source:${key}"`), `no grant for ${key}`)
  }
})

// ── Reading hex codes ──────────────────────────────────────────────────────

test("normalises six- and three-digit hex, with or without #", () => {
  assert.equal(normaliseHex("#1026d6"), "#1026D6")
  assert.equal(normaliseHex("1026D6"), "#1026D6")
  assert.equal(normaliseHex("#12d"), "#1122DD")
  assert.equal(normaliseHex("  #abc  "), "#AABBCC")
  assert.equal(normaliseHex("#12345"), null)
  assert.equal(normaliseHex("#GGGGGG"), null)
  assert.equal(normaliseHex("#1026D6FF"), null)
})

test("pulls codes out of a plain list, one per line", () => {
  const { colours, invalid } = parsePalette("#0B1020\n#1026D6\n\n#FF6A3D")
  assert.deepEqual(
    colours.map((colour) => colour.hex),
    ["#0B1020", "#1026D6", "#FF6A3D"]
  )
  assert.deepEqual(colours.map((colour) => colour.name), ["", "", ""])
  assert.deepEqual(invalid, [])
})

test("keeps names written before a code, in any common style", () => {
  const { colours } = parsePalette(
    [
      "Ink #0B1020",
      "accent: #1026D6",
      "--brand-ember: #FF6A3D;",
      "$paper = #FAF7F0",
      "- Sea green — #2E8B57",
    ].join("\n")
  )
  assert.deepEqual(
    colours.map(({ name, hex }) => [name, hex]),
    [
      ["Ink", "#0B1020"],
      ["Accent", "#1026D6"],
      ["Brand ember", "#FF6A3D"],
      ["Paper", "#FAF7F0"],
      ["Sea green", "#2E8B57"],
    ]
  )
})

test("separators don't matter: commas, semicolons and spaces all work", () => {
  const { colours } = parsePalette("#111, #222; #333 #444")
  assert.deepEqual(
    colours.map((colour) => colour.hex),
    ["#111111", "#222222", "#333333", "#444444"]
  )
})

test("reads bare codes without a #, but not ordinary words made of hex letters", () => {
  assert.deepEqual(
    parsePalette("1026D6\nFF6A3D").colours.map((colour) => colour.hex),
    ["#1026D6", "#FF6A3D"]
  )
  // "facade" and "bad" are valid hex digits; inside a sentence they are words.
  assert.deepEqual(parsePalette("a bad facade").colours, [])
  // Standing alone on a line, they are taken as codes.
  assert.deepEqual(
    parsePalette("facade").colours.map((colour) => colour.hex),
    ["#FACADE"]
  )
})

test("lists codes that look like colours but aren't valid", () => {
  const { colours, invalid } = parsePalette("#1026D6\n#12345\n#GGG")
  assert.deepEqual(
    colours.map((colour) => colour.hex),
    ["#1026D6"]
  )
  assert.deepEqual(invalid, ["#12345", "#GGG"])
})

// ── Formats and contrast ───────────────────────────────────────────────────

test("formats a colour as HEX, RGB and HSL", () => {
  assert.equal(formatColour("#1026d6", "hex"), "#1026D6")
  assert.equal(formatColour("#1026D6", "rgb"), "rgb(16, 38, 214)")
  assert.equal(formatColour("#1026D6", "hsl"), "hsl(233, 86%, 45%)")
  assert.equal(formatColour("#808080", "hsl"), "hsl(0, 0%, 50%)")
})

test("contrast ratios match WCAG", () => {
  assert.equal(Math.round(contrastRatio("#000000", "#FFFFFF") * 10) / 10, 21)
  assert.equal(contrastRatio("#777777", "#777777"), 1)
  // #767676 is the lightest grey that passes AA on white.
  assert.equal(contrastSummary("#767676").whitePasses, true)
  assert.equal(contrastSummary("#777777").whitePasses, false)
})

test("contrast is shown rounded down, so a pass is never overstated", () => {
  const summary = contrastSummary("#777777")
  assert.equal(summary.white, 4.4)
  assert.equal(summary.whitePasses, false)
})

test("picks black or white text, whichever reads better", () => {
  assert.equal(textOn("#1026D6"), "#FFFFFF")
  assert.equal(textOn("#FFF3B0"), "#000000")
  assert.equal(textOn("#000000"), "#FFFFFF")
  assert.equal(textOn("#FFFFFF"), "#000000")
})

// ── Names ──────────────────────────────────────────────────────────────────

test("finds the nearest named colour", () => {
  const index = indexNames([
    { name: "Pure red", hex: "#FF0000" },
    { name: "Deep blue", hex: "#0022DD" },
    { name: "Snow", hex: "#FFFAFA" },
  ])
  assert.equal(nearestName("#1026D6", index), "Deep blue")
  assert.equal(nearestName("#F01010", index), "Pure red")
  assert.equal(nearestName("#FFFFFF", index), "Snow")
})

test("the bundled name list loads and names a real colour", async () => {
  const { colornames } = await import("color-name-list/bestof")
  assert.ok(colornames.length > 1000)
  const name = nearestName("#1026D6", indexNames(colornames))
  assert.equal(typeof name, "string")
  assert.ok(name.length > 0)
})

// ── Copying ────────────────────────────────────────────────────────────────

test("copies the palette as CSS variables, numbering clashing names", () => {
  assert.equal(
    cssVariables([
      { name: "Brand accent", hex: "#1026d6" },
      { name: "Ink", hex: "#0B1020" },
      { name: "Ink", hex: "#111111" },
      { name: "", hex: "#FF6A3D" },
    ]),
    ":root {\n  --brand-accent: #1026D6;\n  --ink: #0B1020;\n  --ink-2: #111111;\n  --ff6a3d: #FF6A3D;\n}"
  )
})

test("flags hex codes used more than once", () => {
  assert.deepEqual(
    [...duplicateHexes([{ hex: "#1026D6" }, { hex: "#1026d6" }, { hex: "#000000" }])],
    ["#1026D6"]
  )
})

// ── Rows ───────────────────────────────────────────────────────────────────

test("orders colours by position, unpositioned last, and leaves out the Title row", () => {
  const colours = toColours([
    row("c", { name: "Third", hex: "#333333", position: 3 }),
    row("t", { name: "Brand", kind: "Title", notes: writeSettings({ layout: "strip" }) }),
    row("z", { name: "Loose", hex: "#999999" }),
    row("a", { name: "First", hex: "#111", position: 1 }),
  ])
  assert.deepEqual(
    colours.map((colour) => colour.name),
    ["First", "Third", "Loose"]
  )
  assert.equal(colours[0].hex, "#111111")
})

test("keeps a row with an invalid hex, so it can be fixed", () => {
  const [colour] = toColours([row("a", { name: "Typo", hex: "#12345" })])
  assert.equal(colour.hex, null)
  assert.equal(colour.rawHex, "#12345")
})

test("finds the Title row even when the bridge dropped its Row type", () => {
  // The bridge silently drops a select value that isn't an existing option.
  const dropped = row("t", { name: "Brand", notes: writeSettings({ layout: "cards" }) })
  assert.equal(isTitleRow(dropped), true)
  assert.equal(findTitleRow([row("a", { name: "Ink", hex: "#000" }), dropped])?.id, "t")
  // A colour with a note is still a colour.
  assert.equal(isTitleRow(row("b", { name: "Ink", hex: "#000", notes: "Body text" })), false)
})

test("reads and writes the Title row's settings", () => {
  const heading = '{"v":1,"r":[{"t":"Brand","b":1}]}'
  const settings = { layout: "pill", size: "small", contrast: true, roles: true, names: false, hexes: false, alignX: "centre", alignY: "top", heading }
  assert.deepEqual(readSettings(writeSettings(settings)), settings)
  assert.equal(readSettings("not json"), null)
  assert.equal(readSettings('{"v":2}'), null)
  assert.deepEqual(readSettings('{"v":1,"layout":"nonsense","alignX":"diagonal","alignY":7}'), {
    layout: "cards",
    size: "large",
    contrast: false,
    roles: false,
    names: true,
    hexes: true,
    alignX: "left",
    alignY: "bottom",
    heading: undefined,
  })
})

test("palettes saved before newer settings keep their old look", () => {
  // No contrast or alignment keys: contrast off, text at the bottom left.
  const old = readSettings('{"v":1,"layout":"strip"}')
  assert.equal(old.layout, "strip")
  assert.equal(old.size, "large")
  assert.equal(old.contrast, false)
  assert.equal(old.roles, false)
  // Names and hex codes show unless turned off.
  assert.equal(old.names, true)
  assert.equal(old.hexes, true)
  assert.equal(old.alignX, "left")
  assert.equal(old.alignY, "bottom")
  assert.equal(
    writeSettings({ layout: "cards", size: "large", contrast: false, roles: false, names: true, hexes: true, alignX: "left", alignY: "bottom" }),
    '{"v":1,"layout":"cards"}'
  )
})

test("offers Cards, Strip and Pill", () => {
  assert.deepEqual(
    LAYOUTS.map((option) => option.value),
    ["cards", "strip", "pill"]
  )
})

// ── Text on a swatch ───────────────────────────────────────────────────────

test("text on a swatch is a tint of its own hue, not plain white or black", () => {
  // Brendan's examples: a lilac gets a dark lilac, a strong red a light red.
  for (const hex of ["#D7C0D0", "#D33F49", "#1026D6", "#FFE58A", "#7FA88B"]) {
    const ink = inkFor(hex)
    assert.notEqual(ink, "#FFFFFF", `${hex} got plain white`)
    assert.notEqual(ink, "#000000", `${hex} got plain black`)
    const swatchHue = rgbToHsl(hexToRgb(hex)).h
    const inkHue = rgbToHsl(hexToRgb(ink)).h
    const apart = Math.min(Math.abs(swatchHue - inkHue), 360 - Math.abs(swatchHue - inkHue))
    assert.ok(apart <= 6, `${hex} → ${ink} changed hue by ${apart}°`)
  }
  assert.ok(rgbToHsl(hexToRgb(inkFor("#D7C0D0"))).l < 50, "lilac should get a dark ink")
  assert.ok(rgbToHsl(hexToRgb(inkFor("#D33F49"))).l > 50, "red should get a light ink")
})

test("swatch text passes AA where a tint can, and never drops below 3:1", () => {
  for (const hex of ["#D7C0D0", "#1026D6", "#FFE58A", "#7FA88B", "#0B1020", "#FAF7F0"]) {
    assert.ok(contrastRatio(inkFor(hex), hex) >= 4.5, `${hex} should pass AA`)
  }
  // Mid-tones only reach AA with pure white or black; they keep a tint at 3:1.
  for (const hex of ["#D33F49", "#808080", "#FF6A3D"]) {
    assert.ok(contrastRatio(inkFor(hex), hex) >= 3, `${hex} fell below 3:1`)
  }
})

test("converts HSL back to hex", () => {
  assert.equal(hslToHex({ h: 0, s: 0, l: 100 }), "#FFFFFF")
  assert.equal(hslToHex({ h: 0, s: 100, l: 50 }), "#FF0000")
  assert.equal(hslToHex(rgbToHsl(hexToRgb("#1026D6"))).length, 7)
})

test("labels a colour by name, or by hex until it is named", () => {
  assert.equal(label({ name: "Ink", hex: "#000000", rawHex: "#000" }), "Ink")
  assert.equal(label({ name: "", hex: "#000000", rawHex: "#000" }), "#000000")
})

test("new colours go after the last positioned one", () => {
  assert.equal(nextPosition([]), 1)
  assert.equal(nextPosition([{ position: 2 }, {}, { position: 7 }]), 8)
})

// ── Guards ─────────────────────────────────────────────────────────────────

test("the block uses no form elements and no execCommand", async () => {
  // The sandbox disallows forms: a submit button's event never fires, so Save
  // would silently do nothing. execCommand is banned by the house text editor.
  for (const file of await readdir(blockDir)) {
    if (!/\.tsx?$/.test(file)) continue
    const source = await readFile(new URL(file, blockDir), "utf8")
    const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
    assert.doesNotMatch(code, /<form[\s>]/, `${file} renders a <form>`)
    assert.doesNotMatch(code, /type="submit"/, `${file} has a submit button`)
    assert.doesNotMatch(code, /execCommand\(/, `${file} calls execCommand`)
  }
})

test("the block makes no network requests", async () => {
  // Names come from the bundled list. A fetch would need a grant and an
  // allowlisted origin, and every viewer would be asked to approve it.
  for (const file of await readdir(blockDir)) {
    if (!/\.tsx?$/.test(file)) continue
    const code = (await readFile(new URL(file, blockDir), "utf8")).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
    assert.doesNotMatch(code, /\bfetch\(|XMLHttpRequest|https?:\/\//, `${file} reaches the network`)
  }
})

test("offers the standard roles, then this palette's own, each once", () => {
  assert.ok(ROLES.includes("Primary") && ROLES.includes("Accent") && ROLES.includes("Background"))
  const choices = roleChoices([{ role: "primary" }, { role: "Brand glow" }, { role: " Brand glow " }, { role: "" }])
  assert.deepEqual(choices, [...ROLES, "Brand glow"])
})

test("Pill is one bar like Strip, with long smooth ends", async () => {
  const css = await readFile(new URL("index.css", blockDir), "utf8")
  // Laid out as a bar with no gaps, not as separate tiles.
  assert.match(css, /\.tiles-strip,\s*\.tiles-pill \{[^}]*grid-auto-flow: column;[^}]*gap: 0;/)
  // The ends are masked superellipse caps laid across the whole bar, not semicircles.
  assert.match(css, /\.tiles-pill \{[^}]*container-type: inline-size;[^}]*--cap-left:/)
  assert.match(css, /\.tile-pill \.tile-fill \{[^}]*--cap: min\(calc\(var\(--bar-height\) \* 0\.7\)[^}]*mask-image: var\(--cap-left\), var\(--cap-right\)/)
  assert.doesNotMatch(css, /9999px 0 0 9999px/)
})

test("swatches have no outline, which looked pixelated on curves (Brendan, 5 Dec)", async () => {
  const css = (await readFile(new URL("index.css", blockDir), "utf8")).replace(/\r\n/g, "\n")
  for (const name of ["tile-fill", "colour-row-swatch", "paste-chip-swatch"]) {
    const rule = css.match(new RegExp(`\\n\\.${name} \\{([^}]*)\\}`))
    assert.ok(rule, `.${name} rule not found`)
    assert.doesNotMatch(rule[1], /box-shadow|border: 1px/, `.${name} has an outline`)
  }
  assert.doesNotMatch(css, /\.tiles-strip::after|\.tiles-pill::after/)
})

test("copying is shown by a copy cursor and an instant tooltip", async () => {
  const css = (await readFile(new URL("index.css", blockDir), "utf8")).replace(/\r\n/g, "\n")
  assert.match(css, /\.tile-fill \{[^}]*cursor: var\(--cursor-copy\);/)
  assert.match(css, /--cursor-copy: url\("data:image\/svg\+xml,[^"]+"\) 12 12, copy;/)
  // No transition or delay on the tooltip.
  const tip = css.match(/\n\.tile-tip \{([^}]*)\}/)[1]
  assert.doesNotMatch(tip, /transition|delay/)
  assert.match(css, /\.tile-fill:hover ~ \.tile-tip/)
  const swatch = await readFile(new URL("Swatch.tsx", blockDir), "utf8")
  assert.doesNotMatch(swatch, /title=\{colour/, "the swatch should not use the slow native tooltip")
})

test("Small redraws the palette at a smaller scale, through the same variables", async () => {
  const css = await readFile(new URL("index.css", blockDir), "utf8")
  assert.match(css, /\.palette-root\.size-small \{[^}]*--title-size: 1em;[^}]*--bar-height: 56px;/)
  // Swatches size from the variables, so Small reaches every layout.
  assert.match(css, /\.tile-strip \.tile-fill,\s*\.tile-pill \.tile-fill \{[^}]*min-height: var\(--bar-height\);/)
  // Cards keep two columns even when a narrow column can't fit two at full size.
  assert.match(css, /\.tiles-cards \{[^}]*minmax\(min\(var\(--tile-min\), calc\(50% - var\(--tile-gap\)\)\), 1fr\)/)
})

test("holds together in a narrow column or callout", async () => {
  const css = await readFile(new URL("index.css", blockDir), "utf8")
  // The heading's controls wrap beneath it rather than squeezing it.
  assert.match(css, /\.palette-header \{[^}]*flex-wrap: wrap;/)
  // Thin swatches drop their text instead of cutting it off.
  assert.match(css, /\.tile-fill \{[^}]*container-type: inline-size;/)
  // .tile-fill in the selector so it outweighs the plain .tile-label rule later in the file.
  assert.match(css, /@container \(max-width: 46px\) \{\s*\.tile-fill \.tile-label \{\s*display: none;/)
})
