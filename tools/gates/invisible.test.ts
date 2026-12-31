// No text file that Snoot owns has a character that a reader cannot see,
// other than a space, a tab, and a line feed. An editor once put some into a
// source file. A test that needs one writes it as an escape. A file that is
// not text fails too, so the first image needs a decision about this check.
// Files that git does not track yet are read as well, so a draft can fail here
// and not in CI.
import { execFileSync } from "node:child_process"
import { existsSync, lstatSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { invisibleCharacters } from "./invisible.ts"

const vendored = /^(\.claude\/skills|tools\/lint|tools\/tsdoc)\//

const files = execFileSync(
  "git",
  ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter((path) => path !== "" && !vendored.test(path))
  .filter((path) => existsSync(path) && lstatSync(path).isFile())

const bytes = (text: string) => new TextEncoder().encode(text)

describe("the search for invisible characters", () => {
  it.each([
    ["a null", "\u0000", "U+0000"],
    ["a carriage return", "\r", "U+000D"],
    ["a delete", "\u007F", "U+007F"],
    ["a no-break space", "\u00A0", "U+00A0"],
    ["a soft hyphen", "\u00AD", "U+00AD"],
    ["a Hangul filler", "\u3164", "U+3164"],
    ["a thin space", "\u2009", "U+2009"],
    ["a zero-width space", "\u200B", "U+200B"],
    ["a zero-width joiner", "\u200D", "U+200D"],
    ["a line separator", "\u2028", "U+2028"],
    ["a bidirectional override", "\u202E", "U+202E"],
    ["an ideographic space", "\u3000", "U+3000"],
    ["a blank Braille pattern", "\u2800", "U+2800"],
    ["a variation selector", "\uFE0F", "U+FE0F"],
    ["a byte order mark", "\uFEFF", "U+FEFF"],
    ["a tag character", "\u{E0041}", "U+E0041"],
    ["a private character", "\uE000", "U+E000"],
    ["a null notehead", "\u{1D159}", "U+1D159"],
  ])("finds %s", (_, character, name) => {
    expect(invisibleCharacters(bytes(`a\nb${character}c\n`))).toEqual([
      `line 2: ${name}`,
    ])
  })

  it("finds a byte order mark at the start of a file", () => {
    expect(invisibleCharacters(bytes("\uFEFFa"))).toEqual(["line 1: U+FEFF"])
  })

  it("finds each of several characters", () => {
    expect(invisibleCharacters(bytes("\u200B\u200B\n\u00A0"))).toEqual([
      "line 1: U+200B",
      "line 1: U+200B",
      "line 2: U+00A0",
    ])
  })

  it("accepts visible text, spaces, tabs, line feeds and escapes", () => {
    const text = "a b\tc\n\u00E9 \u4E2D \u{1F600} \\u200B e\u0301\n"
    expect(invisibleCharacters(bytes(text))).toEqual([])
  })

  it("refuses a file that is not UTF-8", () => {
    expect(invisibleCharacters(Uint8Array.of(0x61, 0xff))).toEqual([
      "not UTF-8 text",
    ])
  })
})

it("finds the files it has to read", () => {
  expect(files.length).toBeGreaterThan(80)
  expect(files).toContain("tools/gates/invisible.test.ts")
  expect(files).toContain("VISION.md")
})

it.each(files)("%s has no invisible character", (path) => {
  expect(invisibleCharacters(readFileSync(path))).toEqual([])
})
