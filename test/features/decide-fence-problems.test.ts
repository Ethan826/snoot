import { describe, expect, it } from "@effect/vitest"
import { Record as Rec, Schema } from "effect"
import { CommentReading } from "../../src/domain/comment-reading.ts"
import type { Decision } from "../../src/domain/decision.ts"
import { ProblemKind } from "../../src/domain/decision.ts"
import { FenceMode } from "../../src/domain/fence-mode.ts"
import type { FenceReading } from "../../src/domain/fence.ts"
import { decideCommentFence } from "../../src/features/decide-comment-fence.ts"
import { decideFence } from "../../src/features/decide-fence.ts"
import { tagNotSeen } from "../domain/comment-readings.ts"
import { opening, problem, refused } from "../domain/decisions.ts"
import { failed } from "../domain/readings.ts"

const { NoRun, CompileFail, Ignore } = FenceMode.enums
const kinds = ProblemKind.enums
const marker = "import.meta.vitest"

/**
 * A reading of a page goes to `decideFence`, and a reading of a comment goes
 * to `decideCommentFence`.
 */
interface Case {
  readonly reading: FenceReading | CommentReading
  readonly expected: Decision
}

const isCommentReading = Schema.is(CommentReading)

const decide = (reading: FenceReading | CommentReading): Decision =>
  isCommentReading(reading) ? decideCommentFence(reading) : decideFence(reading)

/**
 * One case for each problem, in which it is the only one. The type needs an
 * entry for every member, so the compiler refuses a list that misses one.
 */
const cases: Record<ProblemKind, Case> = {
  UnknownWord: {
    reading: opening(["ts", "bogus"]),
    expected: refused([problem(kinds.UnknownWord, 20)]),
  },
  RepeatedWord: {
    reading: opening(["ts", marker, marker]),
    expected: refused([problem(kinds.RepeatedWord, 30)]),
  },
  SeveralModes: {
    reading: opening(["ts", NoRun, CompileFail]),
    expected: refused([problem(kinds.SeveralModes, 30)]),
  },
  MarkerWithMode: {
    reading: opening(["ts", marker, NoRun]),
    expected: refused([problem(kinds.MarkerWithMode, 30)]),
  },
  MissingReason: {
    reading: opening(["ts", Ignore]),
    expected: refused([problem(kinds.MissingReason, 20)]),
  },
  ReasonWithoutIgnore: {
    reading: opening(["ts", 'reason="r"']),
    expected: refused([problem(kinds.ReasonWithoutIgnore, 20)]),
  },
  EmptyName: {
    reading: opening(["ts", marker, 'name=""']),
    expected: refused([problem(kinds.EmptyName, 30)]),
  },
  NameWithoutMarker: {
    reading: opening(["ts", 'name="T"']),
    expected: refused([problem(kinds.NameWithoutMarker, 20)], "T"),
  },
  NeverClosed: {
    reading: opening(["ts"], false),
    expected: refused([problem(kinds.NeverClosed, 0)]),
  },
  HidesExample: {
    reading: opening(["js"], true, [40]),
    expected: refused([problem(kinds.HidesExample, 40)]),
  },
  NotOpened: {
    reading: failed(7),
    expected: refused([problem(kinds.NotOpened, 7)], undefined, 7),
  },
  TagNotSeen: {
    reading: tagNotSeen(9),
    expected: refused([problem(kinds.TagNotSeen, 9)], undefined, 9),
  },
}

const entries = Rec.toEntries(cases)

describe("decideFence, one case for each problem", () => {
  it.each(entries)("reports %s alone", (_, { reading, expected }) => {
    expect(decide(reading)).toEqual(expected)
  })
})
