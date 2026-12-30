import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Schema } from "effect"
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

/** Openings built from the vocabulary, closed or not. */
const openings = Arbitrary.map(
  Arbitrary.all([
    Arbitrary.array(Arbitrary.schema(Schema.Literals(vocabulary))),
    Arbitrary.schema(Schema.Boolean),
  ]),
  ([words, isClosed]) => opening(words, isClosed),
)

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
    [Reading, openings],
    ([reading, built]) => decides(reading) && decides(built),
  )

  it("leaves out a fence whose words have an empty slot", () => {
    const sparse = {
      _tag: "Fence" as const,
      offset: 0,
      words: new Array<{ text: string; offset: number }>(1),
      closing: { _tag: "Closed" as const, lines: [] },
    }
    expect(isFence(sparse)).toBe(false)
    expect(isFence({ ...sparse, words: [{ text: "ts", offset: 3 }] })).toBe(
      true,
    )
  })

  it.effect("finds a fence that a throwing version fails on", () =>
    Effect.gen(function* () {
      const result = yield* Arbitrary.checkEffect(
        openings,
        returnsValue(throwing),
      )
      expect(result).toMatchObject({ _tag: "Falsified" })
    }),
  )
})
