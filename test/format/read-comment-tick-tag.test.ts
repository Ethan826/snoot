import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { readComment } from "../../src/format/read-comment.ts"
import { commentOf, commentStart, outside } from "../domain/comment-readings.ts"
import { fence, line, unclosed, word } from "../domain/readings.ts"

/** Reads a comment that starts at offset 100 of its file. */
const read = (lines: ReadonlyArray<string>) =>
  readComment(commentOf(lines), commentStart)

/** A closed `ts` fence with the content line `a`. */
const tsFence = (offset: number) =>
  fence(offset, [word("ts", offset + 3)], [line("a", offset + 9)])

/** A comment with `@remarks`, the line, and a `ts` fence. */
const beforeFence = (text: string) => [
  "/**",
  " * @remarks",
  text,
  " * ```ts",
  " * a",
  " * ```",
  " */",
]

// Each comment starts at offset 100, and its second line at 104 + 12. The
// offsets were counted by hand from the starts of the lines.
describe("readComment, a tag after backticks that open no fence", () => {
  it("finds no tag after backticks with a backtick after the tag", () => {
    // The line has 20 characters, so the fence starts at 37 + 3.
    expect(read(beforeFence(" * ```` @example `x`"))).toEqual(
      Option.some([outside(tsFence(140))]),
    )
  })

  it("finds no such tag after a quote marker", () => {
    // The line has 22 characters, so the fence starts at 39 + 3.
    expect(read(beforeFence(" * > ```` @example `x`"))).toEqual(
      Option.some([outside(tsFence(142))]),
    )
  })

  it("finds no such tag after four spaces", () => {
    // The line has 24 characters, so the fence starts at 41 + 3.
    expect(read(beforeFence(" *     ```` @example `x`"))).toEqual(
      Option.some([outside(tsFence(144))]),
    )
  })

  it("finds no such tag inside a fence", () => {
    const lines = [
      "/**", // 0
      " * @remarks", // 4
      " * ```js", // 16
      " * ```` @example `x`", // 25
      " * ```", // 46
      " */",
    ]
    const content = [line("```` @example `x`", 128)]
    expect(read(lines)).toEqual(
      Option.some([outside(fence(119, [word("js", 122)], content))]),
    )
  })

  it("finds no such tag in an HTML block", () => {
    const lines = [
      "/**", // 0
      " * @remarks", // 4
      " * <div>", // 16
      " * ```` @example `x`", // 25
      " * </div>", // 46
      " *", // 56
      " * ```ts", // 59
      " * a", // 68
      " * ```", // 73
      " */",
    ]
    expect(read(lines)).toEqual(Option.some([outside(tsFence(162))]))
  })

  it("keeps a tag after backticks that close a fence", () => {
    const lines = [
      "/**", // 0
      " * @remarks", // 4
      " * ```js", // 16
      " * ```` @example x", // 25
      " * ```ts", // 44
      " * a", // 53
      " * ```", // 58
      " */",
    ]
    // TSDoc does not close a fence on the line right after its opening line,
    // so the line of the tag is content, and TSDoc closes the fence at ```ts,
    // which Markdown reads as a hidden opening line.
    const content = [line("```` @example x", 128)]
    expect(read(lines)).toEqual(
      Option.some([
        outside(fence(119, [word("js", 122)], content, [147])),
        outside(unclosed(161, [])),
      ]),
    )
  })
})
