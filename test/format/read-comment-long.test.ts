import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { readComment } from "../../src/format/read-comment.ts"
import { commentStart, inExample } from "../domain/comment-readings.ts"
import { fence, line, word } from "../domain/readings.ts"

/**
 * Lines of millions of characters. A regular expression that repeats a
 * group over such a line can throw in Node, or find no match in Bun.
 */
const markers = "- ".repeat(12_000_000)
const title = "a b".repeat(4_000_000)

describe("readComment, a line of millions of characters", () => {
  it("records a hidden opening line after twelve million list markers", () => {
    const content = `${markers}\`\`\`ts`
    const text = `/**\n * @example\n * \`\`\`js\n * ${content}\n * \`\`\`\n */`
    // The fence starts at 16 + 3, and its content line at 25 + 3.
    const hidden = 128 + markers.length
    const js = [word("js", 122)]
    const reading = fence(119, js, [line(content, 128)], [hidden])
    expect(readComment(text, commentStart)).toEqual(
      Option.some([inExample(reading)]),
    )
  }, 120_000)

  it("reads a title of twelve million characters", () => {
    const text = `/** @example ${title}\n * \`\`\`ts\n * a\n * \`\`\`\n */`
    // The first line has 13 characters and the title, then a line ending,
    // so the second line starts at 14 and the length of the title.
    const opening = commentStart + 14 + title.length + 3
    const words = [word("ts", opening + 3)]
    const lines = [line("a", opening + 9)]
    const reading = fence(opening, words, lines)
    expect(readComment(text, commentStart)).toEqual(
      Option.some([inExample(reading, title)]),
    )
  }, 120_000)
})
