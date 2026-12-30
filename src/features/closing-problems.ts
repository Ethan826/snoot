import { Array as Arr, Match } from "effect"
import type { Problem } from "../domain/decision.ts"
import { ProblemKind } from "../domain/decision.ts"
import type { Fence, Offset } from "../domain/fence.ts"

const { NeverClosed, HidesExample } = ProblemKind.enums

/**
 * The problems of a fence's closing, in any language: `NeverClosed` at the
 * start of a fence that nobody closed, or `HidesExample` at each hidden
 * opening line of a closed fence, in the order that the fence gives them.
 */
export const closingProblems = (fence: Fence): ReadonlyArray<Problem> =>
  Match.valueTags(fence.closing, {
    Unclosed: () => [{ kind: NeverClosed, offset: fence.offset }],
    Closed: ({ hiddenOpenings }) => Arr.map(hiddenOpenings, hidesExampleAt),
  })

const hidesExampleAt = (offset: Offset): Problem => ({
  kind: HidesExample,
  offset,
})
