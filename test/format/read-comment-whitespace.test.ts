import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Option } from "effect"
import { readComment } from "../../src/format/read-comment.ts"
import {
  commentOf,
  commentStart,
  inExample,
  outside,
  tagNotSeen,
} from "../domain/comment-readings.ts"
import { fence, line, word } from "../domain/readings.ts"
import { isSpaceOrTab, lineSpaces, otherSpaces } from "./whitespace.ts"

/** The whitespace that TSDoc skips before the star of a later line. */
const marginSpaces = lineSpaces

/** Reads a comment that starts at offset 100 of its file. */
const read = (lines: ReadonlyArray<string>) =>
  readComment(commentOf(lines), commentStart)

describe("readComment, the whitespace that TSDoc skips", () => {
  it("skips the 23 characters of \\s other than LF and CR", () => {
    expect(marginSpaces).toHaveLength(23)
    expect(otherSpaces).toHaveLength(21)
  })

  // TSDoc's LineExtractor skips every character of \s before the star, so
  // the content starts after the star and its space, at 130.
  it.each(marginSpaces)("removes $name before the star", ({ char }) => {
    const lines = [
      "/**", // 0
      " * @example T", // 4
      " * ```ts", // 18, its backticks at 21
      `${char}* const value = 1`, // 27, its content at 30
      " * ```", // 46
      " */",
    ]
    const content = [line("const value = 1", 130)]
    expect(read(lines)).toEqual(
      Option.some([inExample(fence(121, [word("ts", 124)], content), "T")]),
    )
  })
})

describe("readComment, whitespace around @example", () => {
  // The fence has no tag before it that TSDoc sees, so it is outside.
  it.each(otherSpaces)("reports the tag after $name", ({ char }) => {
    const lines = [
      "/**", // 0
      ` * ${char}@example T`, // 4, its @ at 8
      " * ```ts", // 19, its backticks at 22
      " * a", // 28, its content at 31
      " * ```",
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([
        tagNotSeen(108),
        outside(fence(122, [word("ts", 125)], [line("a", 131)])),
      ]),
    )
  })

  it.each(otherSpaces)("reports the tag before $name", ({ char }) => {
    const lines = [
      "/**", // 0
      ` * @example${char}T`, // 4, its @ at 7
      " * ```ts", // 18, its backticks at 21
      " * a", // 27, its content at 30
      " * ```",
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([
        tagNotSeen(107),
        outside(fence(121, [word("ts", 124)], [line("a", 130)])),
      ]),
    )
  })

  const spaceAndTab = Arr.filter(marginSpaces, isSpaceOrTab)

  it.each(spaceAndTab)("finds the example after $name", ({ char }) => {
    const lines = [
      "/**", // 0
      ` * ${char}@example T`, // 4
      " * ```ts", // 19, its backticks at 22
      " * a", // 28, its content at 31
      " * ```",
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([
        inExample(fence(122, [word("ts", 125)], [line("a", 131)]), "T"),
      ]),
    )
  })

  it.each(spaceAndTab)("finds the example before $name", ({ char }) => {
    const lines = [
      "/**", // 0
      ` * @example${char}T`, // 4
      " * ```ts", // 18, its backticks at 21
      " * a", // 27, its content at 30
      " * ```",
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([
        inExample(fence(121, [word("ts", 124)], [line("a", 130)]), "T"),
      ]),
    )
  })
})
