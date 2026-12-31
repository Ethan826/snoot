import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { readComment } from "../../src/format/read-comment.ts"
import {
  commentOf,
  commentStart,
  inExample,
  outside,
} from "../domain/comment-readings.ts"
import { fence, line, unclosed, word } from "../domain/readings.ts"

/** Reads a comment that starts at offset 100 of its file. */
const read = (lines: ReadonlyArray<string>, ending = "\n") =>
  readComment(commentOf(lines, ending), commentStart)

// Each comment starts at offset 100. Every offset was counted by hand from
// the starts of the lines, which the comments beside the lines give.
describe("readComment, the lines of a comment", () => {
  const titled = [
    "/**", // 0
    " * @example T", // 4, CRLF 5
    " * ```ts", // 18, CRLF 20
    " * a", // 27, CRLF 30
    " * ```", // 32, CRLF 36
    " */",
  ]

  it("gives offsets in the file, with LF", () => {
    expect(read(titled)).toEqual(
      Option.some([
        inExample(fence(121, [word("ts", 124)], [line("a", 130)]), "T"),
      ]),
    )
  })

  it("gives offsets in the file, with CRLF", () => {
    expect(read(titled, "\r\n")).toEqual(
      Option.some([
        inExample(fence(123, [word("ts", 126)], [line("a", 133)]), "T"),
      ]),
    )
  })

  it("removes any indentation before the star", () => {
    const lines = [
      "/**", // 0
      "     * @example T", // 4
      "     * ```ts", // 22
      "     * a", // 35
      "     * ```", // 44
      "     */",
    ]
    expect(read(lines)).toEqual(
      Option.some([
        inExample(fence(129, [word("ts", 132)], [line("a", 142)]), "T"),
      ]),
    )
  })

  it("keeps a line with no star, and removes the star of a list item", () => {
    const lines = [
      "/**", // 0
      "  @example T", // 4
      "  ```ts", // 17
      "    a", // 25
      "  * x", // 31
      "  ```", // 37
      "  */",
    ]
    expect(read(lines)).toEqual(
      Option.some([
        inExample(
          fence(119, [word("ts", 122)], [line("  a", 127), line("x", 135)]),
          "T",
        ),
      ]),
    )
  })

  // The lines of the fence have no space after the star, so that only the
  // content line with three spaces shows how many spaces a star takes.
  it("removes one space after a star, and only one", () => {
    const lines = [
      "/**", // 0
      " * @example", // 4
      " *```ts", // 16
      " *a", // 24
      " *   b", // 28
      " *```", // 35
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([
        inExample(
          fence(118, [word("ts", 121)], [line("a", 126), line("  b", 131)]),
        ),
      ]),
    )
  })

  it("keeps the spaces of a tab right after the star", () => {
    const lines = [
      "/**", // 0
      " * @example", // 4
      " *   ```ts", // 16
      " *\tx", // 27
      " *   ```", // 32
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([
        inExample(fence(121, [word("ts", 124)], [line("x", 130, 2)])),
      ]),
    )
  })

  it("keeps blank lines, with a star and with nothing", () => {
    const lines = [
      "/**", // 0
      " * @example", // 4
      " * ```ts", // 16
      " * a", // 25
      " *", // 30, its ending at 32
      "", // 33, its ending at 33
      " * b", // 34
      " * ```", // 39
      " */",
    ]
    const content = [line("a", 128), line("", 132), line("", 133)]
    expect(read(lines)).toEqual(
      Option.some([
        inExample(fence(119, [word("ts", 122)], [...content, line("b", 137)])),
      ]),
    )
  })

  // A lone CR, then a blank line with only a star, then LF. Without the star,
  // the two line endings must not join into one CRLF.
  it("keeps a blank line between a lone CR and LF", () => {
    const text = [
      "/**\n", // 0
      " * @example\n", // 4
      " * ```ts\n", // 16
      " * a\r", // 25
      " *\n", // 30, its ending at 32
      " * b\n", // 33
      " * ```\n", // 38
      " */",
    ].join("")
    const content = [line("a", 128), line("", 132), line("b", 136)]
    expect(readComment(text, commentStart)).toEqual(
      Option.some([inExample(fence(119, [word("ts", 122)], content))]),
    )
  })

  it("ends an HTML block at a blank line between a lone CR and LF", () => {
    const text = [
      "/**\n", // 0
      " * <p>\r", // 4
      " *\n", // 11, its ending at 13
      " * ```ts\n", // 14
      " * a\n", // 23
      " * ```\n", // 28
      " */",
    ].join("")
    expect(readComment(text, commentStart)).toEqual(
      Option.some([outside(fence(117, [word("ts", 120)], [line("a", 126)]))]),
    )
  })

  it("reads a comment on one line", () => {
    expect(read(["/** @example T */"])).toEqual(Option.some([]))
  })

  it("closes a fence at backticks right before the end", () => {
    const lines = [
      "/**", // 0
      " * @example", // 4
      " * ```ts", // 16
      " * a", // 25
      " * ```*/", // 30
    ]
    expect(read(lines)).toEqual(
      Option.some([inExample(fence(119, [word("ts", 122)], [line("a", 128)]))]),
    )
  })

  it("trims the spaces and tabs around a title, and allows none", () => {
    const lines = [
      "/**", // 0
      " * @example  \tMy title \t", // 4
      " * ```ts", // 29
      " * a", // 38
      " * ```", // 43
      " * @example", // 50
      " * ```ts", // 62
      " * b", // 71
      " * ```", // 76
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([
        inExample(fence(132, [word("ts", 135)], [line("a", 141)]), "My title"),
        inExample(fence(165, [word("ts", 168)], [line("b", 174)])),
      ]),
    )
  })

  it("says that nobody closed a fence where the comment ends", () => {
    const lines = [
      "/**", // 0
      " * @example", // 4
      " * ```ts", // 16
      " * a", // 25
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([inExample(unclosed(119, [word("ts", 122)]))]),
    )
  })
})

describe("readComment, whole comments", () => {
  it.each([
    "/* a */",
    "// a",
    "/** a",
    "/** a */ b",
    "/** a */ b */",
    "/**/",
    "/**/ x */",
  ])("refuses %j", (text) => {
    expect(readComment(text, commentStart)).toEqual(Option.none())
  })

  it.each(["/***/", "/** */"])("reads the empty comment %j", (text) => {
    expect(readComment(text, commentStart)).toEqual(Option.some([]))
  })
})
