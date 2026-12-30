import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Schema } from "effect"
import { PassedOver, Refused, Selected } from "../../src/domain/decision.ts"
import { decideFence } from "../../src/features/decide-fence.ts"
import { readFences } from "../../src/format/markdown-fences.ts"
import { buildClosedFences, ClosedFencePlan } from "./closed-fence-plan.ts"
import { build, PagePlan } from "./page-plan.ts"

describe("readFences and decideFence on generated pages", () => {
  it.effect("find and decide every part as the build recorded it", () =>
    Effect.gen(function* () {
      const seen = new Set<string>()
      const check = (plan: PagePlan) => {
        const { page, entries } = build(plan)
        const decisions = entries.map((entry) => entry.decision)
        if (decisions.some(Schema.is(Selected))) seen.add("Selected")
        if (decisions.some(Schema.is(PassedOver))) seen.add("PassedOver")
        if (decisions.some(Schema.is(Refused))) seen.add("Refused")
        if (page.includes("😀")) seen.add("emoji")
        if (page.includes("\r\n")) seen.add("CRLF")
        const readings = readFences(page)
        const name = JSON.stringify(page)
        expect(readings, name).toEqual(entries.map((entry) => entry.reading))
        expect(readings.map(decideFence), name).toEqual(decisions)
        return true
      }
      const plans = Arbitrary.schema(PagePlan)
      const result = yield* Arbitrary.checkEffect(plans, check, { runs: 500 })
      expect(result).toMatchObject({ _tag: "Passed" })
      expect([...seen].sort()).toEqual([
        "CRLF",
        "PassedOver",
        "Refused",
        "Selected",
        "emoji",
      ])
    }),
  )
})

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
      const plans = Arbitrary.schema(ClosedFencePlan)
      const result = yield* Arbitrary.checkEffect(plans, check, { runs: 500 })
      expect(result).toMatchObject({ _tag: "Passed" })
      expect(tally.lines).toBeGreaterThan(1000)
      expect(tally.shortBlanks).toBeGreaterThan(100)
    }),
  )
})
