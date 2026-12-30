import { describe, expect, it } from "@effect/vitest"
import { ProblemKind } from "../../src/domain/decision.ts"
import { decideFence } from "../../src/features/decide-fence.ts"
import { opening, passedOver, problem, refused } from "../domain/decisions.ts"

const { UnknownWord, NameWithoutMarker, NeverClosed, HidesExample } =
  ProblemKind.enums
const marker = "import.meta.vitest"

/**
 * Decides a fence whose words sit at offsets 10, 20, 30 and so on, with the
 * hidden opening lines that the test gives.
 */
const decide = (
  words: ReadonlyArray<string>,
  isClosed: boolean,
  hiddenOpenings: ReadonlyArray<number> = [],
) => decideFence(opening(words, isClosed, hiddenOpenings))

describe("decideFence, fences that nobody closed", () => {
  it("refuses another language, or none, with NeverClosed alone", () => {
    const expected = refused([problem(NeverClosed, 0)])
    expect(decide(["js"], false)).toEqual(expected)
    expect(decide([], false)).toEqual(expected)
    expect(decide(["js", 'name="T"'], false)).toEqual(expected)
  })
})

describe("decideFence, closed fences with hidden opening lines", () => {
  it("refuses another language at each line, without its words", () => {
    const words = ["js", "bogus", 'name="T"']
    const expected = refused([
      problem(HidesExample, 100),
      problem(HidesExample, 200),
    ])
    expect(decide(words, true, [100, 200])).toEqual(expected)
  })

  it("refuses a fence with no language", () => {
    const expected = refused([problem(HidesExample, 50)])
    expect(decide([], true, [50])).toEqual(expected)
  })

  it("refuses a typescript fence that it would select, with its title", () => {
    const words = ["typescript", marker, 'name="T"']
    const expected = refused([problem(HidesExample, 100)], "T")
    expect(decide(words, true, [100])).toEqual(expected)
  })

  it("sorts offsets in another order, and keeps one given twice", () => {
    const sorted = refused([
      problem(HidesExample, 100),
      problem(HidesExample, 200),
    ])
    expect(decide(["js"], true, [200, 100])).toEqual(sorted)
    const twice = refused([
      problem(HidesExample, 100),
      problem(HidesExample, 100),
    ])
    expect(decide(["js"], true, [100, 100])).toEqual(twice)
  })

  it("adds the lines to the problems of a ts opening line, in order", () => {
    const words = ["ts", "bogus", 'name="T"']
    const between = refused(
      [
        problem(UnknownWord, 20),
        problem(HidesExample, 25),
        problem(NameWithoutMarker, 30),
      ],
      "T",
    )
    expect(decide(words, true, [25])).toEqual(between)
    const shared = refused(
      [
        problem(UnknownWord, 20),
        problem(NameWithoutMarker, 30),
        problem(HidesExample, 30),
      ],
      "T",
    )
    expect(decide(words, true, [30])).toEqual(shared)
  })

  it("passes over another language with no hidden opening line", () => {
    expect(decide(["js"], true, [])).toEqual(passedOver("js"))
  })
})
