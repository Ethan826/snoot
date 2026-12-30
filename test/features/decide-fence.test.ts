import { describe, expect, it } from "@effect/vitest"
import { ProblemKind } from "../../src/domain/decision.ts"
import { FenceMode } from "../../src/domain/fence-mode.ts"
import { decideFence } from "../../src/features/decide-fence.ts"
import {
  ignored,
  moded,
  opening,
  ordinary,
  passedOver,
  problem,
  refused,
} from "../domain/decisions.ts"

const { NoRun, CompileFail, ShouldThrow, Ignore } = FenceMode.enums
const {
  UnknownWord,
  RepeatedWord,
  SeveralModes,
  MarkerWithMode,
  MissingReason,
  ReasonWithoutIgnore,
  EmptyName,
  NameWithoutMarker,
  NeverClosed,
} = ProblemKind.enums
const marker = "import.meta.vitest"
const languages = ["ts", "typescript"]

/** Decides a fence whose words sit at offsets 10, 20, 30 and so on. */
const decide = (words: ReadonlyArray<string>, isClosed = true) =>
  decideFence(opening(words, isClosed))

describe("decideFence, selected and passed over", () => {
  it.each(languages)("selects each mode of %s", (language) => {
    expect(decide([language])).toEqual(ordinary())
    expect(decide([language, NoRun])).toEqual(moded(NoRun))
    expect(decide([language, CompileFail])).toEqual(moded(CompileFail))
    expect(decide([language, ShouldThrow])).toEqual(moded(ShouldThrow))
  })

  it("selects ignore with its reason", () => {
    expect(decide(["ts", Ignore, 'reason="a b"'])).toEqual(ignored("a b"))
  })

  it("selects the marker, with a name as its title", () => {
    expect(decide(["ts", marker])).toEqual(ordinary())
    expect(decide(["ts", marker, 'name="T"'])).toEqual(ordinary("T"))
    expect(decide(["ts", 'name="T"', marker])).toEqual(ordinary("T"))
  })

  it("passes over other languages, as written", () => {
    expect(decide(["tsx"])).toEqual(passedOver("tsx"))
    expect(decide(["TS"])).toEqual(passedOver("TS"))
    expect(decide([])).toEqual(passedOver(undefined))
  })

  it("passes over another language before reading its words", () => {
    const words = ["js", "bogus", NoRun, NoRun, 'reason=""', 'name=""']
    expect(decide(words)).toEqual(passedOver("js"))
  })

  it("passes over another language that nobody closed", () => {
    expect(decide(["js"], false)).toEqual(passedOver("js", false))
  })
})

describe("decideFence, refusals", () => {
  it("refuses two different modes, in both orders", () => {
    const expected = refused([problem(SeveralModes, 30)])
    expect(decide(["ts", NoRun, CompileFail])).toEqual(expected)
    expect(decide(["ts", CompileFail, NoRun])).toEqual(expected)
  })

  it("reports the marker beside a mode once, at the later first word", () => {
    const words = [marker, marker, NoRun, CompileFail]
    const expected = refused([
      problem(RepeatedWord, 30),
      problem(MarkerWithMode, 40),
      problem(SeveralModes, 50),
    ])
    expect(decide(["ts", ...words])).toEqual(expected)
    const reversed = [NoRun, CompileFail, marker, marker]
    const reversedExpected = refused([
      problem(SeveralModes, 30),
      problem(MarkerWithMode, 40),
      problem(RepeatedWord, 50),
    ])
    expect(decide(["ts", ...reversed])).toEqual(reversedExpected)
  })

  it("reports each later mode, and a mode that comes again", () => {
    const expected = refused([
      problem(SeveralModes, 30),
      problem(SeveralModes, 40),
      problem(RepeatedWord, 50),
    ])
    const words = ["ts", NoRun, CompileFail, ShouldThrow, NoRun]
    expect(decide(words)).toEqual(expected)
  })

  it("refuses ignore beside the marker, in both orders", () => {
    const words = ["ts", Ignore, 'reason="r"', marker]
    expect(decide(words)).toEqual(refused([problem(MarkerWithMode, 40)]))
    const reversed = ["ts", marker, Ignore, 'reason="r"']
    expect(decide(reversed)).toEqual(refused([problem(MarkerWithMode, 30)]))
  })

  it("repeats a reason or a name whatever its value", () => {
    const reasons = ["ts", Ignore, 'reason="a"', 'reason="b"']
    expect(decide(reasons)).toEqual(refused([problem(RepeatedWord, 40)]))
    const names = ["ts", marker, 'name="a"', 'name="b"']
    expect(decide(names)).toEqual(refused([problem(RepeatedWord, 40)], "a"))
  })

  it("takes the title from the first name that is not blank", () => {
    const emptyName = problem(EmptyName, 30)
    const repeated = problem(RepeatedWord, 40)
    const blankFirst = ["ts", marker, 'name=""', 'name="T"']
    expect(decide(blankFirst)).toEqual(refused([emptyName, repeated], "T"))
    const blankLast = ["ts", marker, 'name="T"', 'name=""']
    expect(decide(blankLast)).toEqual(refused([repeated], "T"))
  })

  it("keeps the title of a name without the marker", () => {
    const expected = refused([problem(NameWithoutMarker, 20)], "T")
    expect(decide(["ts", 'name="T"'])).toEqual(expected)
  })

  it("reads only the first reason", () => {
    const words = ["ts", Ignore, 'reason=""', 'reason="r"']
    const expected = refused([
      problem(MissingReason, 20),
      problem(RepeatedWord, 40),
    ])
    expect(decide(words)).toEqual(expected)
  })

  it("refuses ignore with no reason, an empty one, or one tab", () => {
    const expected = refused([problem(MissingReason, 20)])
    expect(decide(["ts", Ignore])).toEqual(expected)
    expect(decide(["ts", Ignore, 'reason=""'])).toEqual(expected)
    expect(decide(["ts", Ignore, 'reason="\t"'])).toEqual(expected)
  })

  it("refuses a reason without ignore", () => {
    const expected = refused([problem(ReasonWithoutIgnore, 20)])
    expect(decide(["ts", 'reason="r"'])).toEqual(expected)
    const withMode = refused([problem(ReasonWithoutIgnore, 30)])
    expect(decide(["ts", NoRun, 'reason="r"'])).toEqual(withMode)
  })

  it("reports a blank name without the marker twice, in table order", () => {
    const expected = refused([
      problem(EmptyName, 20),
      problem(NameWithoutMarker, 20),
    ])
    expect(decide(["ts", 'name=" "'])).toEqual(expected)
  })

  it("keeps the title beside an unknown word", () => {
    const expected = refused([problem(UnknownWord, 20)], "T")
    expect(decide(["ts", "bogus", marker, 'name="T"'])).toEqual(expected)
  })

  it("reports every problem of a fence never closed", () => {
    const expected = refused([
      problem(NeverClosed, 0),
      problem(UnknownWord, 20),
    ])
    expect(decide(["ts", "bogus"], false)).toEqual(expected)
  })

  it("reports each unknown word", () => {
    const expected = refused([
      problem(UnknownWord, 20),
      problem(UnknownWord, 30),
    ])
    expect(decide(["ts", "a", 'reason="a"name="b"'])).toEqual(expected)
  })
})
