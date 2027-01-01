import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { decideCommentFence } from "../../src/features/decide-comment-fence.ts"
import { inExample } from "../domain/comment-readings.ts"
import { tsBeforeWhitespace } from "../domain/opening-whitespace.ts"
import { fence, line, word } from "../domain/readings.ts"

/** U+00A0, built from its code point so that the file shows no such space. */
const nonbreakingSpace = String.fromCharCode(0xa0)

// The test of readComment in test/format gives this reading for each
// whitespace character after `ts` on the opening line of the example.
describe("decideCommentFence, whitespace after ts", () => {
  it("selects the fence that readComment reads", () => {
    expect(decideCommentFence(tsBeforeWhitespace)).toEqual({
      _tag: "Selected",
      offset: 121,
      example: { _tag: "Ordinary" },
      title: Option.some("T"),
    })
  })

  // Before the change, the nonbreaking space stayed in the word.
  it("passes over a fence whose word keeps the character", () => {
    const language = `ts${nonbreakingSpace}`
    const reading = inExample(
      fence(121, [word(language, 124)], [line("a", 131)]),
      "T",
    )
    expect(decideCommentFence(reading)).toEqual({
      _tag: "PassedOver",
      offset: 121,
      language: Option.some(language),
    })
  })
})
