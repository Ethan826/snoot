import { describe, expect, it } from "@effect/vitest"
import { readFences } from "../../src/format/markdown-fences.ts"
import { failed, fence, line, unclosed, word } from "../domain/readings.ts"

/**
 * Lines of millions of characters. A regular expression that repeats a
 * group over such a line can throw in Node, or find no match in Bun.
 */
const markers = "- ".repeat(5_000_000)
const quoted = '"a'.repeat(12_000_000)

describe("readFences, a line of millions of characters", () => {
  it("records a hidden opening line after five million list markers", () => {
    const content = `${markers}\`\`\`ts`
    const page = `\`\`\`js\n${content}\n\`\`\`\n`
    const hidden = 6 + markers.length
    expect(readFences(page)).toEqual([
      fence(0, [word("js", 3)], [line(content, 6)], [hidden]),
    ])
  }, 60_000)

  it("refuses an opening line in HTML after five million list markers", () => {
    const page = `<details>\n${markers}\`\`\`ts\n`
    expect(readFences(page)).toEqual([failed(10 + markers.length)])
  }, 60_000)

  it("reads a word of twelve million quoted parts", () => {
    const page = `~~~js ${quoted}`
    expect(readFences(page)).toEqual([
      unclosed(0, [word("js", 3), word(quoted, 6)]),
    ])
  }, 60_000)
})
