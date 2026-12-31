import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { readComment } from "../../src/format/read-comment.ts"
import { outside } from "../domain/comment-readings.ts"
import { fence, line, word } from "../domain/readings.ts"
import { count } from "./comment-work.ts"

/**
 * Comments with ten thousand tags that do not count. If the text read for a
 * tag grew with the number of tags before it, these would take minutes.
 */
describe("readComment, ten thousand tags inside fences", () => {
  it("reads ten thousand tags inside one fence", () => {
    const lines = " * @example x\n".repeat(count)
    const text = `/**\n * @remarks\n * \`\`\`js\n${lines} * \`\`\`\n */`
    // The fence starts at 16 + 3, and the first content line at 25 + 3.
    // Each content line takes 14 characters.
    const content = Array.from({ length: count }, (_, index) =>
      line("@example x", 28 + 14 * index),
    )
    const expected = fence(19, [word("js", 22)], content)
    expect(readComment(text, 0)).toEqual(Option.some([outside(expected)]))
  }, 60_000)

  it("reads ten thousand fences that each hold a tag", () => {
    const block = " * ```js\n * @example x\n * ```\n"
    const text = `/**\n * @remarks\n${block.repeat(count)} */`
    // Each fence takes 30 characters, from 16; its marks are 3 later, and
    // its content line 12 later.
    const fenceAt = (index: number) => {
      const start = 16 + 30 * index
      const content = [line("@example x", start + 12)]
      return outside(fence(start + 3, [word("js", start + 6)], content))
    }
    const expected = Array.from({ length: count }, (_, index) => fenceAt(index))
    expect(readComment(text, 0)).toEqual(Option.some(expected))
  }, 60_000)
})
