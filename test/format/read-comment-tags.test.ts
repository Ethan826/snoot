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

/** A closed `ts` fence with the content line `a`, as most tests write it. */
const tsFence = (offset: number, text = "a") =>
  fence(offset, [word("ts", offset + 3)], [line(text, offset + 9)])

/** A comment of one line before a `ts` fence with the content line `a`. */
const beforeFence = (text: string) => [
  "/**",
  text,
  " * ```ts",
  " * a",
  " * ```",
  " */",
]

/**
 * The block tags of TSDoc, other than `@example`, as the task lists them,
 * each with the offset of the fence after it in the test that ends an
 * example with it.
 */
const blockTags = [
  ["@decorator", 135],
  ["@defaultValue", 138],
  ["@deprecated", 136],
  ["@param", 131],
  ["@privateRemarks", 140],
  ["@remarks", 133],
  ["@returns", 133],
  ["@see", 129],
  ["@throws", 132],
  ["@typeParam", 135],
] as const

// Each comment starts at offset 100. Every offset was counted by hand from
// the starts of the lines, which the comments beside the lines give.
describe("readComment, which text is a tag", () => {
  it("does not compare the case of the tag", () => {
    // The fence starts at 18 + 3.
    expect(read(beforeFence(" * @Example T"))).toEqual(
      Option.some([inExample(tsFence(121), "T")]),
    )
  })

  it("finds a tag in the middle of a line", () => {
    // The tag line has 18 characters, so the fence starts at 23 + 3.
    expect(read(beforeFence(" * Text @example T"))).toEqual(
      Option.some([inExample(tsFence(126), "T")]),
    )
  })

  it("finds no tag in a longer word or after another character", () => {
    const lines = [
      "/**", // 0
      " * @examples", // 4
      " * ```ts", // 17
      " * a", // 26
      " * ```", // 31
      " * me@example", // 38
      " * ```ts", // 52
      " * a", // 61
      " * ```", // 66
      " * (@example", // 73
      " * ```ts", // 86
      " * a", // 95
      " * ```", // 100
      " * \\@example", // 107
      " * ```ts", // 120
      " * a", // 129
      " * ```", // 134
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([
        outside(tsFence(120)),
        outside(tsFence(155)),
        outside(tsFence(189)),
        outside(tsFence(223)),
      ]),
    )
  })

  it.each(blockTags)("ends an example at %s", (tag, offset) => {
    // The tag line is " * " and the tag, so the fence starts at
    // 18 + 3 + the length of the tag + 1 + 3.
    const [, ...fenceLines] = beforeFence(` * ${tag}`)
    const lines = ["/**", " * @example T", ...fenceLines]
    expect(read(lines)).toEqual(Option.some([outside(tsFence(offset))]))
  })

  const tabAndEnd = [
    "/**", // 0
    " * @example T", // 4, one more for each earlier line with CRLF
    " * @param\tx", // 18
    " * ```ts", // 30
    " * a", // 39
    " * ```", // 44
    " * @example U", // 51
    " * @returns", // 65
    " * ```ts", // 77
    " * b", // 86
    " * ```", // 91
    " */",
  ]

  it.each(["\n", "\r"])("ends an example at a tab, or the end", (ending) => {
    expect(read(tabAndEnd, ending)).toEqual(
      Option.some([outside(tsFence(133)), outside(tsFence(180, "b"))]),
    )
  })

  it("ends an example at a tag at the end of a CRLF line", () => {
    expect(read(tabAndEnd, "\r\n")).toEqual(
      Option.some([
        outside(fence(136, [word("ts", 139)], [line("a", 146)])),
        outside(fence(188, [word("ts", 191)], [line("b", 198)])),
      ]),
    )
  })

  it("ends the title, and the example, at a tag on the same line", () => {
    // The tag line has 22 characters, so the fence starts at 27 + 3.
    expect(read(beforeFence(" * @example T @param x"))).toEqual(
      Option.some([outside(tsFence(130))]),
    )
  })

  it("does not end an example at @examples", () => {
    const [, ...fenceLines] = beforeFence(" * @examples")
    const lines = ["/**", " * @example T", ...fenceLines]
    // The two tag lines have 13 and 12 characters, so the fence starts at
    // 31 + 3.
    expect(read(lines)).toEqual(Option.some([inExample(tsFence(134), "T")]))
  })

  it("finds no tag in inline code", () => {
    // The tag line has 17 characters, so the fence starts at 22 + 3.
    expect(read(beforeFence(" * `a @example b`"))).toEqual(
      Option.some([outside(tsFence(125))]),
    )
  })

  it("finds a tag after an even number of backticks", () => {
    // The tag line has 19 characters, so the fence starts at 24 + 3.
    expect(read(beforeFence(" * `a` @example `b`"))).toEqual(
      Option.some([inExample(tsFence(127), "`b`")]),
    )
  })

  it("finds a tag after one backtick with none after the tag", () => {
    // The tag line has 15 characters, so the fence starts at 20 + 3.
    expect(read(beforeFence(" * ` @example T"))).toEqual(
      Option.some([inExample(tsFence(123), "T")]),
    )
  })

  // TSDoc does not see the fence of four backticks. It opens a fence at the
  // first ``` and closes it at the third, and then sees the tag after it. It
  // sees @example after ```` too. Markdown never closes the fence of four.
  it("finds a tag after the line that closes the fence, and none before", () => {
    const lines = [
      "/**", // 0
      " * @remarks", // 4
      " * ````js", // 16
      " * ``` @param x", // 26
      " * ``` @param x", // 42
      " * ``` @param x", // 58
      " * ```` @example T", // 74
      " * ```ts", // 93
      " * a", // 102
      " * ```", // 107
      " */",
    ]
    const param = [word("@param", 133), word("x", 140)]
    const tag = [word("@example", 182), word("T", 191)]
    expect(read(lines)).toEqual(
      Option.some([
        outside(unclosed(119, [word("js", 123)])),
        outside(fence(129, param, [line("``` @param x", 145)])),
        outside(unclosed(177, tag)),
        inExample(tsFence(196), "T"),
      ]),
    )
  })

  const inComment = [
    "/**", // 0
    " * <!--", // 4
    " * @example T", // 12
    " * ```ts", // 26
    " * a", // 35
    " * ```", // 40
    " * -->", // 47
    " * ```ts", // 54
    " * b", // 63
    " * ```", // 68
    " */",
  ]

  // The example does not end at -->, so the fence after it is in the example.
  it("finds a tag in an HTML comment", () => {
    expect(read(inComment)).toEqual(
      Option.some([
        inExample(tsFence(129), "T"),
        inExample(tsFence(157, "b"), "T"),
      ]),
    )
  })

  it("finds a tag after <!-- with no --> after it", () => {
    // Without the line of -->, the second fence starts at 47 + 3.
    const lines = inComment.filter((each) => each !== " * -->")
    expect(read(lines)).toEqual(
      Option.some([
        inExample(tsFence(129), "T"),
        inExample(tsFence(150, "b"), "T"),
      ]),
    )
  })
})
