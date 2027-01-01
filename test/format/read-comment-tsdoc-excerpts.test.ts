import {
  DocFencedCode,
  ParserContext,
  TextRange,
  TSDocConfiguration,
  TSDocParser,
} from "@microsoft/tsdoc"
import { afterEach, describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { vi } from "vitest"
import { readComment } from "../../src/format/read-comment.ts"
import { outside } from "../domain/comment-readings.ts"
import { fence, line, word } from "../domain/readings.ts"

afterEach(() => {
  vi.restoreAllMocks()
})

/**
 * A parser whose tree has one fence and nothing else. The fence is built
 * from its code, not parsed, so it has no excerpts, and so no positions for
 * its marks.
 */
const parseWithoutExcerpts = (text: string) => {
  const configuration = new TSDocConfiguration()
  const context = new ParserContext(configuration, TextRange.fromString(text))
  const parameters = { configuration, code: "a\n", language: "ts" }
  context.docComment.summarySection.appendNode(new DocFencedCode(parameters))
  return context
}

describe("readComment, a fence of TSDoc with no excerpts", () => {
  // Snoot leaves out the fence of TSDoc, and micromark reads the same lines
  // as a closed fence. The tree has no tag, so the fence is outside every
  // example.
  it("reads the fence with micromark", () => {
    const parse = vi.spyOn(TSDocParser.prototype, "parseString")
    parse.mockImplementation(parseWithoutExcerpts)
    const text = [
      "/**\n", //       0
      " * ```ts\n", //  4, its backticks at 7
      " * a\n", //      13
      " * ```\n", //    18
      " */",
    ].join("")
    expect(readComment(text, 0)).toEqual(
      Option.some([outside(fence(7, [word("ts", 10)], [line("a", 16)]))]),
    )
  })
})
