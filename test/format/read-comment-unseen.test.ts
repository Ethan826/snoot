import { TSDocParser } from "@microsoft/tsdoc"
import { afterEach, describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { vi } from "vitest"
import { readComment } from "../../src/format/read-comment.ts"
import { outside, tagNotSeen } from "../domain/comment-readings.ts"
import { fence, line, unclosed, word } from "../domain/readings.ts"
import { alwaysThrows } from "../domain/totality.ts"

afterEach(() => {
  vi.restoreAllMocks()
})

/** A parser that throws a TypeError before it reads the text. */
const throwingParse = (text: string) =>
  new TSDocParser().parseString(`${alwaysThrows()}${text}`)

describe("readComment, a tag that TSDoc does not see", () => {
  // TSDoc does not close the empty fence on the next line, so it reads on to
  // ```ts, and does not see the tag. Markdown closes the empty fence, so the
  // tag is not on a content line. The comment starts at offset 100, and the
  // emoji takes two UTF-16 units.
  it("reports it after an emoji and mixed line endings", () => {
    const text = [
      "/**\n", //            0
      " * 😀 x\r\n", //      4
      " * ```js\r", //       13, its backticks at 16
      " * ```\n", //         22, its backticks at 25
      " *\r\n", //           29, its line ending at 31
      " * @example T\n", //  33, its @ at 36
      " * ```ts\n", //       47
      " * a\n", //           56
      " * ```\n", //         61, its backticks at 64
      " */",
    ].join("")
    const content = [line("```", 125), line("", 131), line("@example T", 136)]
    expect(readComment(text, 100)).toEqual(
      Option.some([
        outside(fence(116, [word("js", 119)], content)),
        tagNotSeen(136),
        outside(unclosed(164, [])),
      ]),
    )
  })
})

describe("readComment, a parser that throws", () => {
  // A caught error could hide an example, so the error stops the run.
  it("does not catch the error of TSDoc's parser", () => {
    const parse = vi.spyOn(TSDocParser.prototype, "parseString")
    parse.mockImplementation(throwingParse)
    expect(() => readComment("/** @example T */", 0)).toThrow(TypeError)
  })
})
