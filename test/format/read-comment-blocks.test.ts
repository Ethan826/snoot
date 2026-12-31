import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { readComment } from "../../src/format/read-comment.ts"
import {
  commentOf,
  commentStart,
  inExample,
  outside,
} from "../domain/comment-readings.ts"
import { failed, fence, line, unclosed, word } from "../domain/readings.ts"

/** Reads a comment that starts at offset 100 of its file. */
const read = (lines: ReadonlyArray<string>) =>
  readComment(commentOf(lines), commentStart)

/** A closed `ts` fence with one content line, as most tests write it. */
const tsFence = (offset: number, text = "a") =>
  fence(offset, [word("ts", offset + 3)], [line(text, offset + 9)])

// Each comment starts at offset 100. Every offset was counted by hand from
// the starts of the lines, which the comments beside the lines give.
describe("readComment, tags inside fences", () => {
  it("finds no tag on the content lines of a fence", () => {
    const lines = [
      "/**", // 0
      " * @example T", // 4
      " * ```ts", // 18
      " * @Component", // 27
      " * @example no", // 41
      " * ```", // 56
      " * ```ts", // 63
      " * b", // 72
      " * ```", // 77
      " */",
    ]
    const content = [line("@Component", 130), line("@example no", 144)]
    expect(read(lines)).toEqual(
      Option.some([
        inExample(fence(121, [word("ts", 124)], content), "T"),
        inExample(tsFence(166, "b"), "T"),
      ]),
    )
  })

  it("finds no tag on an opening line, and one after an empty fence", () => {
    const lines = [
      "/**", // 0
      " * ```js @example no", // 4
      " * a", // 25
      " * ```", // 30
      " * ```", // 37
      " * ```", // 44
      " * @example T", // 51
      " * ```ts", // 65
      " * b", // 74
      " * ```", // 79
      " */",
    ]
    const words = [word("js", 110), word("@example", 113), word("no", 122)]
    expect(read(lines)).toEqual(
      Option.some([
        outside(fence(107, words, [line("a", 128)])),
        outside(fence(140, [], [])),
        inExample(tsFence(168, "b"), "T"),
      ]),
    )
  })

  const quoted = (mark: string) => [
    "/**", // 0
    ` * > ${mark}js`, // 4
    " * > a", // 15
    " *", // 22
    " * @example T", // 25
    ` * ${mark}ts`, // 39
    " * b", // 48
    ` * ${mark}`, // 53
    " */",
  ]

  it.each(["```", "~~~"])("has no tag after %s that nobody closed", (mark) => {
    expect(read(quoted(mark))).toEqual(
      Option.some([
        outside(unclosed(109, [word("js", 112)])),
        outside(tsFence(142, "b")),
      ]),
    )
  })
})

describe("readComment, blocks", () => {
  it("gives each fence the title of its own example", () => {
    const lines = [
      "/**", // 0
      " * @example A", // 4
      " * ```ts", // 18
      " * a", // 27
      " * ```", // 32
      " * ```ts", // 39
      " * b", // 48
      " * ```", // 53
      " * @example B", // 60
      " * ```ts", // 74
      " * c", // 83
      " * ```", // 88
      " * ```ts", // 95
      " * d", // 104
      " * ```", // 109
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([
        inExample(tsFence(121), "A"),
        inExample(tsFence(142, "b"), "A"),
        inExample(tsFence(177, "c"), "B"),
        inExample(tsFence(198, "d"), "B"),
      ]),
    )
  })

  it("ends an example at @param", () => {
    const lines = [
      "/**", // 0
      " * @example T", // 4
      " * ```ts", // 18
      " * a", // 27
      " * ```", // 32
      " * @param x", // 39
      " * ```ts", // 51
      " * b", // 60
      " * ```", // 65
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([inExample(tsFence(121), "T"), outside(tsFence(154, "b"))]),
    )
  })

  it("does not end an example at other tags", () => {
    const lines = [
      "/**", // 0
      " * @example T", // 4
      " * @public", // 18
      " * @since 1", // 29
      " * {@link X}", // 41
      " * ```ts", // 54
      " * a", // 63
      " * ```", // 68
      " */",
    ]
    expect(read(lines)).toEqual(Option.some([inExample(tsFence(157), "T")]))
  })

  it("ends an HTML block at the tag", () => {
    const lines = [
      "/**", // 0
      " * <p>", // 4
      " * @example T", // 11
      " * ```ts", // 25
      " * a", // 34
      " * ```", // 39
      " */",
    ]
    expect(read(lines)).toEqual(Option.some([inExample(tsFence(128), "T")]))
  })

  it("starts the part at the tag itself", () => {
    const lines = [
      "/**", // 0
      " * @example <p>", // 4
      " * ```ts", // 20
      " * a", // 29
      " * ```", // 34
      " * @example", // 41
      " *     ```ts", // 53
      " *     b", // 65
      " *     ```", // 73
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([inExample(tsFence(123), "<p>"), inExample(failed(160))]),
    )
  })

  it("ends a list at the tag", () => {
    const lines = [
      "/**", // 0
      " * - item", // 4
      " * @example T", // 14
      " *   ```ts", // 28
      " * x", // 39
      " *   ```", // 44
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([inExample(tsFence(133, "x"), "T")]),
    )
  })

  const forgotten = [
    "/**", // 0
    " * @remarks", // 4
    " * ```js", // 16
    " * a", // 25
    " * @example", // 30
    " * ```ts", // 42
    " * b", // 51
    " * ```", // 56
    " */",
  ]

  it("keeps a fence that hides an example in the block before it", () => {
    const content = [
      line("a", 128),
      line("@example", 133),
      line("```ts", 145),
      line("b", 154),
    ]
    expect(read(forgotten)).toEqual(
      Option.some([outside(fence(119, [word("js", 122)], content, [145]))]),
    )
  })

  it("finds no tag in a fence that nobody closed", () => {
    const lines = forgotten.filter((_, index) => index !== 7)
    expect(read(lines)).toEqual(
      Option.some([outside(unclosed(119, [word("js", 122)]))]),
    )
  })
})
