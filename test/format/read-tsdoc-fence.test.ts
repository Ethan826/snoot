import { describe, expect, it } from "@effect/vitest"
import { readTsdocFence } from "../../src/format/tsdoc-fence.ts"
import { unclosed, word } from "../domain/readings.ts"

// readComment gives readTsdocFence only the fences that TSDoc finds, whose
// opening line micromark always reads as a fence. These tests call it
// directly with text that is not one closed fence, so that Snoot refuses the
// fence and does not lose it.
describe("readTsdocFence, text that is not one closed fence", () => {
  // micromark finds no fence at the opening marks, since a backtick follows
  // them. It opens a fence at the last line, which is not TSDoc's fence.
  it("gives an unclosed fence when micromark finds none at the marks", () => {
    const text = ["```ts `x", "a", "```"].join("\n")
    const span = { opening: 0, end: 14, closingLine: 11, after: 14 }
    expect(readTsdocFence(text, span)).toEqual(unclosed(0, []))
  })

  // A fence of tildes after the failed opening line is closed, and is not
  // the fence at the marks, so it does not give its words or its lines.
  it("does not take a later fence for the fence at the marks", () => {
    const text = ["```ts `x", "~~~ts", "a", "~~~", "```"].join("\n")
    const span = { opening: 0, end: 24, closingLine: 21, after: 24 }
    expect(readTsdocFence(text, span)).toEqual(unclosed(0, []))
  })

  // The closing marks are not at the start of their line, so micromark does
  // not close the fence.
  it("gives an unclosed fence when the closing marks end a line", () => {
    const text = ["```ts", "a ```"].join("\n")
    const span = { opening: 0, end: 11, closingLine: 8, after: 11 }
    expect(readTsdocFence(text, span)).toEqual(unclosed(0, [word("ts", 3)]))
  })
})
