import { Option, Schema } from "effect"
import type { Decision } from "../../src/domain/decision.ts"
import { ProblemKind } from "../../src/domain/decision.ts"
import type { ContentLine } from "../../src/domain/fence.ts"
import type { Entry } from "./page-plan.ts"

/** The text of one part, and what each of its readings must be. */
export interface BuiltPart {
  readonly text: string
  readonly entries: ReadonlyArray<Entry>
}

const Ending = Schema.Literals(["\n", "\r\n"])

/**
 * A `js` fence with no closing line, a blank line, and a `ts` example. The
 * closing line of the example closes the `js` fence.
 */
export const LostPart = Schema.TaggedStruct("LostPart", { ending: Ending })

/** A lost example. See {@link LostPart}. */
export type LostPart = typeof LostPart.Type

const none = Option.none<string>()

/** A refusal with one problem, at the offset of the reading. */
const refusal = (kind: ProblemKind, offset: number): Decision => ({
  _tag: "Refused",
  offset,
  problems: [{ kind, offset }],
  title: none,
})

/**
 * Builds a lost example that starts at the offset `start` of the page, and
 * records the one closed `js` fence that it reads as, with the refusal for
 * the opening line of the example.
 */
export const buildLost = (start: number, { ending }: LostPart): BuiltPart => {
  let text = "```"
  const words = [{ text: "js", offset: start + text.length }]
  text += `js${ending}`
  const lineHere = (lineText: string): ContentLine => ({
    text: lineText,
    offset: start + text.length,
    spaces: 0,
  })
  const first = lineHere("x1.")
  text += `x1.${ending}`
  const blank = lineHere("")
  text += ending
  const opening = lineHere("```ts")
  text += `\`\`\`ts${ending}`
  const last = lineHere("x2.")
  text += `x2.${ending}\`\`\`${ending}`
  const hidden = opening.offset
  const closing = {
    _tag: "Closed" as const,
    lines: [first, blank, opening, last],
    hiddenOpenings: [hidden],
  }
  const decision: Decision = {
    _tag: "Refused",
    offset: start,
    problems: [{ kind: ProblemKind.enums.HidesExample, offset: hidden }],
    title: none,
  }
  return {
    text,
    entries: [
      { reading: { _tag: "Fence", offset: start, words, closing }, decision },
    ],
  }
}

/**
 * Builds `<details>` right before a `ts` example with a blank line in it,
 * from the offset `start`. The opening line is part of the HTML block, so
 * it is a failed opening. The closing line of the example opens a fence
 * that nobody closes, so this part must end the page.
 */
export const buildDetails = (start: number, ending: string): BuiltPart => {
  let text = `<details>${ending}`
  const failed = start + text.length
  text += `\`\`\`ts${ending}x1.${ending}${ending}x2.${ending}`
  const unclosed = start + text.length
  text += `\`\`\`${ending}`
  return {
    text,
    entries: [
      {
        reading: { _tag: "FailedOpening", offset: failed },
        decision: refusal(ProblemKind.enums.NotOpened, failed),
      },
      {
        reading: {
          _tag: "Fence",
          offset: unclosed,
          words: [],
          closing: { _tag: "Unclosed" },
        },
        decision: refusal(ProblemKind.enums.NeverClosed, unclosed),
      },
    ],
  }
}
