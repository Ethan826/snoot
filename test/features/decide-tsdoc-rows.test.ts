import { describe, expect, it } from "@effect/vitest"
import { Match } from "effect"
import type { Decision } from "../../src/domain/decision.ts"
import { decideCommentFence } from "../../src/features/decide-comment-fence.ts"
import type { Row } from "../domain/tsdoc-rows.ts"
import { fenceRows } from "../domain/tsdoc-rows-fences.ts"
import { hiddenRows } from "../domain/tsdoc-rows-hidden.ts"
import { pieceRows } from "../domain/tsdoc-rows-pieces.ts"
import { tagRows } from "../domain/tsdoc-rows-tags.ts"

/** Every entry of the results of the task that reads a comment as TSDoc. */
const rows = [...tagRows, ...fenceRows, ...hiddenRows, ...pieceRows]

/** The decision in short: `Checked`, `Passed`, or the problems. */
const summary = (decision: Decision): string => {
  const at = `@${String(decision.offset)}`
  return Match.valueTags(decision, {
    Selected: () => `Checked${at}`,
    PassedOver: () => `Passed${at}`,
    Refused: ({ problems }) =>
      `${problems.map((problem) => problem.kind).join("+")}${at}`,
  })
}

/** Decides each reading of the row, and compares the short decisions. */
const checkDecisions = (row: Row) => {
  expect(row.readings.map(decideCommentFence).map(summary)).toEqual(
    row.decisions,
  )
}

describe("decideCommentFence, the results of reading as TSDoc does", () => {
  it("has every entry of the results", () => {
    expect(rows).toHaveLength(61)
  })

  it.each(rows)("decides %#: $lines", checkDecisions)
})
