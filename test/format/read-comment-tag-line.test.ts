import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { readComment } from "../../src/format/read-comment.ts"
import {
  commentOf,
  commentStart,
  inExample,
  onTagLine,
} from "../domain/comment-readings.ts"
import { fence, line, unclosed, word } from "../domain/readings.ts"

/** Reads a comment that starts at offset 100 of its file. */
const read = (lines: ReadonlyArray<string>) =>
  readComment(commentOf(lines), commentStart)

/** A closed `ts` fence with the content line `a`. */
const tsFence = (offset: number) =>
  fence(offset, [word("ts", offset + 3)], [line("a", offset + 9)])

// Each comment starts at offset 100. Every offset was counted by hand from
// the starts of the lines, which the comments beside the lines give.
describe("readComment, an opening line on the line of the tag", () => {
  it("refuses ```ts, and the fence that the closing line opens", () => {
    const lines = [
      "/**", //               0
      " * @example ```ts", //  4, its backticks at 16
      " * a", //               22
      " * ```", //             27
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([onTagLine(116), inExample(unclosed(130, []))]),
    )
  })

  it("refuses ~~~typescript, and the fence that ~~~ opens", () => {
    const lines = [
      "/**", //                       0
      " * @example ~~~typescript", //  4, its tildes at 16
      " * a", //                       30
      " * ~~~", //                     35
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([onTagLine(116), inExample(unclosed(138, []))]),
    )
  })

  it.each(["> ", "- ", "1. ", "> - "])(
    "refuses ```ts after the markers %j",
    (markers) => {
      const lines = [
        "/**", //                          0
        ` * @example ${markers}\`\`\`ts`, // 4, its markers at 16
        " * a", //                        22, and the markers
        " * ```", //                      27, and the markers
        " */",
      ]
      const moved = markers.length
      expect(read(lines)).toEqual(
        Option.some([
          onTagLine(116 + moved),
          inExample(unclosed(130 + moved, [])),
        ]),
      )
    },
  )

  it("takes other text with backticks as the title", () => {
    const lines = [
      "/**", //                         0
      " * @example My title ```ts", //  4
      " *", //                          31
      " * ```ts", //                    34
      " * a", //                        43
      " * ```", //                      48
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([inExample(tsFence(137), "My title ```ts")]),
    )
  })

  it("takes the opening line of another language as the title", () => {
    const lines = [
      "/**", //                 0
      " * @example ```tsx", //  4
      " *", //                  23
      " * ```ts", //            26
      " * a", //                35
      " * ```", //              40
      " */",
    ]
    expect(read(lines)).toEqual(
      Option.some([inExample(tsFence(129), "```tsx")]),
    )
  })
})
