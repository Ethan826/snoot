import { describe, expect, it } from "@effect/vitest"
import { FenceMode } from "../../src/domain/fence-mode.ts"
import { readFences } from "../../src/format/markdown-fences.ts"
import { failed, fence, line, word } from "../domain/readings.ts"
import { lineSpaces, otherSpaces } from "./whitespace.ts"

const noRun = FenceMode.enums.NoRun

describe("readFences, whitespace on an opening line", () => {
  it.each(lineSpaces)("ends ts before $name", ({ char }) => {
    const page = `\`\`\`ts${char}\na\n\`\`\`\n`
    expect(readFences(page)).toEqual([
      fence(0, [word("ts", 3)], [line("a", 7)]),
    ])
  })

  it.each(lineSpaces)("starts ts after $name", ({ char }) => {
    const page = `\`\`\`${char}ts\na\n\`\`\`\n`
    expect(readFences(page)).toEqual([
      fence(0, [word("ts", 4)], [line("a", 7)]),
    ])
  })

  it.each(lineSpaces)("splits ts and a mode at $name", ({ char }) => {
    const page = `\`\`\`ts${char}${noRun}\na\n\`\`\`\n`
    expect(readFences(page)).toEqual([
      fence(0, [word("ts", 3), word(noRun, 6)], [line("a", 13)]),
    ])
  })
})

describe("readFences, whitespace on a failed opening", () => {
  it.each(lineSpaces)("finds one with $name after ts", ({ char }) => {
    expect(readFences(`\`\`\`ts${char}sample\`\`\`\n`)).toEqual([failed(0)])
  })

  it.each(lineSpaces)("finds one with $name before ts", ({ char }) => {
    expect(readFences(`\`\`\`${char}ts sample\`\`\`\n`)).toEqual([failed(0)])
  })

  // micromark takes a space or a tab before the marks as indentation, so the
  // line would start at the marks. The other characters stay on the line, and
  // the failed opening is at the marks, after the character at 5.
  it.each(otherSpaces)("finds one after $name before the marks", ({ char }) => {
    const page = `text\n${char}\`\`\`ts sample\`\`\`\n`
    expect(readFences(page)).toEqual([failed(6)])
  })

  // The line after <div> is in the HTML block, which a blank line ends.
  it.each(lineSpaces)("finds one in HTML with $name after ts", ({ char }) => {
    expect(readFences(`<div>\n\`\`\`ts${char}\n`)).toEqual([failed(6)])
  })
})

// The hidden line has six characters, so the line `a` is at 13.
describe("readFences, whitespace on a hidden opening line", () => {
  it.each(lineSpaces)("finds one with $name after ts", ({ char }) => {
    const page = `\`\`\`js\n\`\`\`ts${char}\na\n\`\`\`\n`
    const lines = [line(`\`\`\`ts${char}`, 6), line("a", 13)]
    expect(readFences(page)).toEqual([fence(0, [word("js", 3)], lines, [6])])
  })

  it.each(lineSpaces)("finds one with $name before ts", ({ char }) => {
    const page = `\`\`\`js\n\`\`\`${char}ts\na\n\`\`\`\n`
    const lines = [line(`\`\`\`${char}ts`, 6), line("a", 13)]
    expect(readFences(page)).toEqual([fence(0, [word("js", 3)], lines, [6])])
  })
})
