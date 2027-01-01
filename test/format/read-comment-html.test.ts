import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { readComment } from "../../src/format/read-comment.ts"
import {
  commentOf,
  commentStart,
  inExample,
  outside,
} from "../domain/comment-readings.ts"
import { fence, line, word } from "../domain/readings.ts"

/** Reads a comment that starts at offset 100 of its file. */
const read = (lines: ReadonlyArray<string>) =>
  readComment(commentOf(lines), commentStart)

/** A closed `ts` fence with the content line `a`, as most tests write it. */
const tsFence = (offset: number, text = "a") =>
  fence(offset, [word("ts", offset + 3)], [line(text, offset + 9)])

/**
 * The lines of `@example T` and a closed `ts` fence under it, and the line
 * of `-->` that ends the comment.
 */
const exampleT = [
  " * @example T",
  " * ```ts",
  " * a",
  " * ```",
  " * -->",
  " */",
]

// Each comment starts at offset 100. Every offset was counted by hand from
// the starts of the lines, which the comments beside the lines give. A tag in
// an HTML comment counts as it does anywhere else.
describe("readComment, a tag after <!--", () => {
  it("finds a tag after <!-- in inline code", () => {
    const lines = [
      "/**", // 0
      " * `<!--`", // 4
      ...exampleT, // 14, and the fence at 28
    ]
    expect(read(lines)).toEqual(Option.some([inExample(tsFence(131), "T")]))
  })

  it("finds a tag after <!-- in a fence", () => {
    const lines = [
      "/**", // 0
      " * ```html", // 4
      " * <!--", // 15
      " * ```", // 23
      ...exampleT, // 30, and the fence at 44
    ]
    const html = fence(107, [word("html", 110)], [line("<!--", 118)])
    expect(read(lines)).toEqual(
      Option.some([outside(html), inExample(tsFence(147), "T")]),
    )
  })

  it("finds a tag after <!-- in an attribute", () => {
    const lines = [
      "/**", // 0
      ' * <a title="<!--">x</a>', // 4
      ...exampleT, // 29, and the fence at 43
    ]
    expect(read(lines)).toEqual(Option.some([inExample(tsFence(146), "T")]))
  })

  it("finds no tag in a fence after <!--", () => {
    const lines = [
      "/**", // 0
      " * ```html", // 4
      " * <!--", // 15
      " * @example no", // 23
      " * ```", // 38
      ...exampleT, // 45, and the fence at 59
    ]
    const content = [line("<!--", 118), line("@example no", 126)]
    const html = fence(107, [word("html", 110)], content)
    expect(read(lines)).toEqual(
      Option.some([outside(html), inExample(tsFence(162), "T")]),
    )
  })

  // The tag follows a closing line in a fence after <!--, so it counts only
  // if the probe that reads the fence again blanks it. Then the part before
  // it ends with "``` ", which closes the html fence. The -->, which comes
  // after the tag, must not keep the probe from blanking it.
  it("closes a fence after <!-- at a tag on its closing line", () => {
    const lines = [
      "/**", // 0
      " * ```html", // 4
      " * <!--", // 15
      " * @param inside", // 23
      " * ``` @example T", // 40
      " * ~~~ts", // 58
      " * a", // 67
      " * ~~~", // 72
      " * -->", // 79
      " */",
    ]
    const content = [line("<!--", 118), line("@param inside", 126)]
    const html = fence(107, [word("html", 110)], content)
    expect(read(lines)).toEqual(
      Option.some([outside(html), inExample(tsFence(161), "T")]),
    )
  })

  // A tag needs a space before its @, so the inline code has spaces inside
  // its backticks. TSDoc finds the fence in the HTML comment, and Snoot reads
  // it as TSDoc does. If the tag in inline code counted, the fence would be
  // in an example.
  it("finds no tag in inline code after <!--", () => {
    const lines = [
      "/**", // 0
      " * <!--", // 4
      " * ` @example no `", // 12
      " * ```ts", // 31
      " * b", // 40
      " * ```", // 45
      ...exampleT, // 52, and the fence at 66
    ]
    expect(read(lines)).toEqual(
      Option.some([outside(tsFence(134, "b")), inExample(tsFence(169), "T")]),
    )
  })

  it("ends an example at a tag in an HTML comment", () => {
    const lines = [
      "/**", // 0
      " * @example T", // 4
      " * ```ts", // 18
      " * a", // 27
      " * ```", // 32
      " * <!--", // 39
      " * @param x", // 47
      " * -->", // 59
      " * ```ts", // 66
      " * b", // 75
      " * ```", // 80
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([inExample(tsFence(121), "T"), outside(tsFence(169, "b"))]),
    )
  })

  // TSDoc finds the fence in the HTML comment, so Snoot reads it as a closed
  // fence outside an example.
  it("reports no fence in an HTML comment with no tag", () => {
    const lines = [
      "/**", // 0
      " * <!--", // 4
      " * ```ts", // 12
      " * a", // 21
      " * ```", // 26
      " * -->", // 33
      " */",
    ]
    expect(read(lines)).toEqual(Option.some([outside(tsFence(115))]))
  })

  // TSDoc finds the fence in the HTML comment before the tag, so Snoot reads
  // it as a closed fence outside an example.
  it("refuses a fence in an HTML comment that a tag ends", () => {
    const lines = [
      "/**", // 0
      " * <!--", // 4
      " * ```ts", // 12
      " * a", // 21
      " * ```", // 26
      " * @param x", // 33
      " * -->", // 45
      " */",
    ]
    expect(read(lines)).toEqual(Option.some([outside(tsFence(115))]))
  })
})
