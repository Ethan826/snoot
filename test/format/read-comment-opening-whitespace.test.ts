import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { FenceMode } from "../../src/domain/fence-mode.ts"
import { readComment } from "../../src/format/read-comment.ts"
import {
  commentOf,
  commentStart,
  inExample,
  onTagLine,
} from "../domain/comment-readings.ts"
import { tsBeforeWhitespace } from "../domain/opening-whitespace.ts"
import { fence, line, unclosed, word } from "../domain/readings.ts"
import { lineSpaces } from "./whitespace.ts"

const ignore = FenceMode.enums.Ignore

/** Reads a comment that starts at offset 100 of its file. */
const read = (lines: ReadonlyArray<string>) =>
  readComment(commentOf(lines), commentStart)

/** An example with one line `a`, and the opening line that the test gives. */
const exampleWith = (opening: string, closing: string) => [
  "/**", // 0
  " * @example T", // 4
  ` * ${opening}`, // 18, its marks at 21
  " * a",
  ` * ${closing}`,
  " */",
]

// Each opening line below has nine characters, so the line `a` is at 28 and
// its content at 31 of the comment. The test of `decideCommentFence` in
// test/features selects the reading of the first test.
describe("readComment, whitespace on an opening line", () => {
  it.each(lineSpaces)("ends ts before $name, in backticks", ({ char }) => {
    const lines = exampleWith(`\`\`\`ts${char}`, "```")
    expect(read(lines)).toEqual(Option.some([tsBeforeWhitespace]))
  })

  it.each(lineSpaces)("starts ts after $name", ({ char }) => {
    const lines = exampleWith(`\`\`\`${char}ts`, "```")
    const expected = fence(121, [word("ts", 125)], [line("a", 131)])
    expect(read(lines)).toEqual(Option.some([inExample(expected, "T")]))
  })

  it.each(lineSpaces)("ends ts before $name, in tildes", ({ char }) => {
    const lines = exampleWith(`~~~ts${char}`, "~~~")
    const expected = fence(121, [word("ts", 124)], [line("a", 131)])
    expect(read(lines)).toEqual(Option.some([inExample(expected, "T")]))
  })

  // The opening line has 28 characters, so the line `a` is at 47 and its
  // content at 50. The quotes keep the character in the word.
  it.each(lineSpaces)("splits ts and ignore at $name", ({ char }) => {
    const reason = `reason="x${char}y"`
    const lines = exampleWith(`\`\`\`ts${char}${ignore} ${reason}`, "```")
    const words = [word("ts", 124), word(ignore, 127), word(reason, 134)]
    const expected = fence(121, words, [line("a", 150)])
    expect(read(lines)).toEqual(Option.some([inExample(expected, "T")]))
  })

  // As in the entry of the results for `@example ```ts`: the marks on the
  // line of the tag are at 16, and the line ```, which opens a fence that
  // nobody closes, is at 31, after the character.
  it.each(lineSpaces)("finds ts and $name on the tag's line", ({ char }) => {
    const lines = [
      "/**", // 0
      ` * @example \`\`\`ts${char}`, // 4, its marks at 16
      " * a",
      " * ```", // 28, its marks at 31
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([onTagLine(116), inExample(unclosed(131, []))]),
    )
  })
})
