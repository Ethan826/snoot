import { describe, expect, it } from "@effect/vitest"
import { FenceMode } from "../../src/domain/fence-mode.ts"
import { readFences } from "../../src/format/markdown-fences.ts"
import { fence, line, word } from "../domain/readings.ts"

const ignore = FenceMode.enums.Ignore
const noRun = FenceMode.enums.NoRun
const marker = "import.meta.vitest"

describe("readFences, the words of an opening line", () => {
  it("keeps the spaces inside a quoted value", () => {
    const page = `\`\`\`ts ${ignore} reason=" a  b "\n\`\`\`\n`
    const reason = word('reason=" a  b "', 13)
    const words = [word("ts", 3), word(ignore, 6), reason]
    expect(readFences(page)).toEqual([fence(0, words, [])])
  })

  it("splits after a quote that is never closed", () => {
    const page = `\`\`\`ts ${ignore} reason="a b ${noRun}\n\`\`\`\n`
    const words = [word("ts", 3), word(ignore, 6), word('reason="a', 13)]
    const rest = [word("b", 23), word(noRun, 25)]
    expect(readFences(page)).toEqual([fence(0, [...words, ...rest], [])])
  })

  it("does not decode a character reference", () => {
    expect(readFences("```t&#115;\n```\n")).toEqual([
      fence(0, [word("t&#115;", 3)], []),
    ])
  })

  it("does not apply a Markdown escape", () => {
    const page = '```ts import.meta.vitest name="a\\*b"\n```\n'
    const words = [word("ts", 3), word(marker, 6)]
    const name = word('name="a\\*b"', 25)
    expect(readFences(page)).toEqual([fence(0, [...words, name], [])])
  })

  it("accepts a backtick in a quoted name of a fence of tildes", () => {
    const page = '~~~ts import.meta.vitest name="a`b"\nx\n~~~\n'
    const words = [word("ts", 3), word(marker, 6)]
    const name = word('name="a`b"', 25)
    expect(readFences(page)).toEqual([
      fence(0, [...words, name], [line("x", 36)]),
    ])
  })

  it("splits at tabs and runs of spaces", () => {
    expect(readFences("```ts \t a\t\tb\n```\n")).toEqual([
      fence(0, [word("ts", 3), word("a", 8), word("b", 11)], []),
    ])
  })
})
