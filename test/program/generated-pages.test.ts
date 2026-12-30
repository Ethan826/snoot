import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Option, Schema } from "effect"
import { PassedOver, Refused, Selected } from "../../src/domain/decision.ts"
import { decideFence } from "../../src/features/decide-fence.ts"
import { readFences } from "../../src/format/markdown-fences.ts"
import { buildClosedFences, ClosedFencePlan } from "./closed-fence-plan.ts"
import { LostPart } from "./lost-example-plan.ts"
import { build, PagePlan } from "./page-plan.ts"

const positions = Arbitrary.schema(Schema.Literals([0, 1, 2, 3, 4, 5, 6, 7]))

/** Puts the parts into a list at a position that the generator picks. */
const insert = <A>(
  list: ReadonlyArray<A>,
  parts: ReadonlyArray<A>,
  at: number,
) => {
  const index = at % (list.length + 1)
  return [...list.slice(0, index), ...parts, ...list.slice(index)]
}

type Part = PagePlan["parts"][number]

/**
 * One part of each kind that the property must see: a `ts` fence that Snoot
 * selects, with an emoji and CRLF; a `js` fence that it passes over; a failed
 * opening that it refuses; and a lost example.
 */
const everyKind: ReadonlyArray<Part> = [
  {
    _tag: "FencePart",
    container: "edge",
    marker: "```",
    opening: "plain",
    lines: [{ isBlank: false, characters: ["😀"] }],
    isClosed: true,
    ending: "\r\n",
  },
  {
    _tag: "FencePart",
    container: "quote",
    marker: "~~~",
    opening: "javascript",
    lines: [],
    isClosed: true,
    ending: "\n",
  },
  { _tag: "FailedPart", line: "```ts x`", ending: "\n" },
  { _tag: "LostPart", ending: "\n" },
]

/**
 * Every plan gets one part of each kind, and is built both as it is and
 * ending in `<details>`. Each run therefore reaches every kind, and the test
 * does not depend on how often the generator picks one.
 */
const plans = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(PagePlan), positions]),
  ([plan, at]): ReadonlyArray<PagePlan> => {
    const full = { ...plan, parts: insert(plan.parts, everyKind, at) }
    return [full, { ...full, details: Option.some("\n" as const) }]
  },
)

describe("readFences and decideFence on generated pages", () => {
  it.effect("find and decide every part as the build recorded it", () =>
    Effect.gen(function* () {
      const seen = new Set<string>()
      const checkOne = (plan: PagePlan) => {
        const { page, entries } = build(plan)
        const decisions = entries.map((entry) => entry.decision)
        if (decisions.some(Schema.is(Selected))) seen.add("Selected")
        if (decisions.some(Schema.is(PassedOver))) seen.add("PassedOver")
        if (decisions.some(Schema.is(Refused))) seen.add("Refused")
        if (plan.parts.some(Schema.is(LostPart))) seen.add("LostPart")
        if (Option.isSome(plan.details)) seen.add("details")
        if (page.includes("😀")) seen.add("emoji")
        if (page.includes("\r\n")) seen.add("CRLF")
        const readings = readFences(page)
        const name = JSON.stringify(page)
        expect(readings, name).toEqual(entries.map((entry) => entry.reading))
        expect(readings.map(decideFence), name).toEqual(decisions)
        return true
      }
      const check = (pair: ReadonlyArray<PagePlan>) => pair.every(checkOne)
      const result = yield* Arbitrary.checkEffect(plans, check, { runs: 500 })
      expect(result).toMatchObject({ _tag: "Passed" })
      expect([...seen].sort()).toEqual([
        "CRLF",
        "LostPart",
        "PassedOver",
        "Refused",
        "Selected",
        "details",
        "emoji",
      ])
    }),
  )
})

type ClosedPart = ClosedFencePlan["fences"][number]

/**
 * A fence in an ordered list with three lines, one of them a blank line with
 * no indentation, so that each page has content lines and a short blank.
 */
const shortBlank: ClosedPart = {
  container: "ordered",
  marker: "```",
  lines: [
    { _tag: "TextLine", characters: ["a"] },
    { _tag: "BlankLine", pick: 0 },
    { _tag: "TextLine", characters: ["`"] },
  ],
}

/** Every plan gets the fence with a short blank, so every run reaches one. */
const closedPlans = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(ClosedFencePlan), positions]),
  ([plan, at]): ClosedFencePlan => ({
    ...plan,
    fences: insert(plan.fences, [shortBlank], at),
  }),
)

describe("readFences on generated pages of closed fences", () => {
  it.effect("gives one content line for each line inside each fence", () =>
    Effect.gen(function* () {
      const tally = { lines: 0, shortBlanks: 0 }
      const check = (plan: ClosedFencePlan) => {
        const { page, readings, shortBlanks } = buildClosedFences(plan)
        tally.lines += plan.fences.reduce(
          (sum, part) => sum + part.lines.length,
          0,
        )
        tally.shortBlanks += shortBlanks
        expect(readFences(page), JSON.stringify(page)).toEqual(readings)
        return true
      }
      const runs = 500
      const result = yield* Arbitrary.checkEffect(closedPlans, check, { runs })
      expect(result).toMatchObject({ _tag: "Passed" })
      // Each page has at least three lines and one short blank, so these
      // hold on every run.
      expect(tally.lines).toBeGreaterThan(1000)
      expect(tally.shortBlanks).toBeGreaterThan(100)
    }),
  )
})
