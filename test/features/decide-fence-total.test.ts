import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Schema } from "effect"
import type { Decision } from "../../src/domain/decision.ts"
import { ProblemKind, Refused } from "../../src/domain/decision.ts"
import { FenceMode } from "../../src/domain/fence-mode.ts"
import type { FenceReading } from "../../src/domain/fence.ts"
import {
  Fence,
  FenceReading as Reading,
  Unclosed,
} from "../../src/domain/fence.ts"
import { decideFence } from "../../src/features/decide-fence.ts"
import { opening } from "../domain/decisions.ts"
import { alwaysThrows, returnsValue } from "../domain/totality.ts"

/** Words of the opening vocabulary, blank and odd values among them. */
const vocabulary = [
  "ts",
  "typescript",
  "TS",
  "js",
  "import.meta.vitest",
  'reason=""',
  'reason="r"',
  'reason="\t"',
  'name=""',
  'name="T"',
  'name=" "',
  "bogus",
  ...Object.values(FenceMode.enums),
]

/**
 * Openings built from the vocabulary, closed or not. A closed one has hidden
 * opening lines at small offsets, in any order and perhaps repeated.
 */
const words = Arbitrary.array(Arbitrary.schema(Schema.Literals(vocabulary)))
const offset = Arbitrary.schema(Schema.Literals([0, 5, 20, 40]))

const openings = Arbitrary.map(
  Arbitrary.all([
    words,
    Arbitrary.schema(Schema.Boolean),
    Arbitrary.array(offset),
  ]),
  ([each, isClosed, hidden]) => opening(each, isClosed, hidden),
)

/** Closed openings with at least one hidden opening line. */
const hiding = Arbitrary.map(
  Arbitrary.all([words, Arbitrary.array(offset, { minLength: 1 })]),
  ([each, hidden]) => opening(each, true, hidden),
)

/** Openings of a `js` fence that nobody closed. */
const unclosedOther = Arbitrary.map(words, (each) =>
  opening(["js", ...each], false, []),
)

const { NeverClosed, HidesExample } = ProblemKind.enums
const isRefused = Schema.is(Refused)

/** Whether a refusal has a problem of the kind. */
const hasProblem = (decision: Decision, kind: ProblemKind) =>
  isRefused(decision) && decision.problems.some((each) => each.kind === kind)

const isFence = Schema.is(Fence)
const isUnclosed = Schema.is(Unclosed)
const decides = returnsValue(decideFence)

/** A version of decideFence that throws for a fence nobody closed. */
const throwing = (reading: FenceReading) =>
  decideFence(
    isFence(reading) && isUnclosed(reading.closing)
      ? { ...reading, offset: Number(alwaysThrows()) }
      : reading,
  )

describe("decideFence, totality", () => {
  it.prop(
    "returns a value for any fence or failed opening",
    [Reading, openings, hiding, unclosedOther],
    ([reading, built, hides, other]) =>
      decides(reading) && decides(built) && decides(hides) && decides(other),
  )

  it("leaves out a fence whose words have an empty slot", () => {
    const sparse = {
      _tag: "Fence" as const,
      offset: 0,
      words: new Array<{ text: string; offset: number }>(1),
      closing: { _tag: "Closed" as const, lines: [], hiddenOpenings: [] },
    }
    expect(isFence(sparse)).toBe(false)
    expect(isFence({ ...sparse, words: [{ text: "ts", offset: 3 }] })).toBe(
      true,
    )
  })

  // Every fence of unclosedOther is unclosed, so the throwing version fails
  // on the first fence it gets.
  it.effect("finds a fence that a throwing version fails on", () =>
    Effect.gen(function* () {
      const result = yield* Arbitrary.checkEffect(
        unclosedOther,
        returnsValue(throwing),
      )
      expect(result).toMatchObject({ _tag: "Falsified" })
    }),
  )

  // The two generators build each new kind of result on every run, so no
  // run depends on how often a generator reaches them.
  it.effect("reaches both new kinds of result on every run", () =>
    Effect.gen(function* () {
      const check = ([hides, other]: readonly [FenceReading, FenceReading]) =>
        hasProblem(decideFence(hides), HidesExample)
        && hasProblem(decideFence(other), NeverClosed)
      const both = Arbitrary.all([hiding, unclosedOther])
      const result = yield* Arbitrary.checkEffect(both, check, { runs: 500 })
      expect(result).toMatchObject({ _tag: "Passed" })
    }),
  )
})
