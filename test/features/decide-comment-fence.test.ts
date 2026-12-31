import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import type {
  CommentBlock,
  CommentReading,
} from "../../src/domain/comment-reading.ts"
import type { Decision } from "../../src/domain/decision.ts"
import { ProblemKind } from "../../src/domain/decision.ts"
import { FenceMode } from "../../src/domain/fence-mode.ts"
import type { FenceReading } from "../../src/domain/fence.ts"
import { decideCommentFence } from "../../src/features/decide-comment-fence.ts"
import { opening, passedOver, problem, refused } from "../domain/decisions.ts"
import { failed } from "../domain/readings.ts"

const { NoRun, CompileFail, ShouldThrow, Ignore } = FenceMode.enums
const {
  UnknownWord,
  RepeatedWord,
  EmptyName,
  NeverClosed,
  HidesExample,
  NotOpened,
} = ProblemKind.enums
const marker = "import.meta.vitest"

const outside: CommentBlock = { _tag: "OutsideExample" }

/** An example block, with its title if it has one. */
const example = (title?: string): CommentBlock => ({
  _tag: "InExample",
  title: Option.fromUndefinedOr(title),
})

/** Decides a reading in a block. */
const decide = (reading: FenceReading, block: CommentBlock) =>
  decideCommentFence({ _tag: "CommentFence", reading, block })

/** A selected fence at offset 0, with its example and title. */
const selected = (
  example: Extract<Decision, { _tag: "Selected" }>["example"],
  title?: string,
): Decision => ({
  _tag: "Selected",
  offset: 0,
  example,
  title: Option.fromUndefinedOr(title),
})

// Each fence sits at offset 0, and its words at 10, 20, 30 and so on.
describe("decideCommentFence, closed fences", () => {
  it("selects each mode in an example, each with the title", () => {
    const titled = example("T")
    expect(decide(opening(["ts"]), titled)).toEqual(
      selected({ _tag: "Ordinary" }, "T"),
    )
    for (const mode of [NoRun, CompileFail, ShouldThrow] as const) {
      expect(decide(opening(["ts", mode]), titled)).toEqual(
        selected({ _tag: "Moded", mode }, "T"),
      )
    }
    const words = ["typescript", Ignore, 'reason="r"']
    expect(decide(opening(words), titled)).toEqual(
      selected({ _tag: "Ignored", reason: "r" }, "T"),
    )
  })

  it("passes over a ts fence outside an example", () => {
    expect(decide(opening(["ts"]), outside)).toEqual(passedOver("ts"))
  })

  it("passes over a ts fence with two unknown words outside an example", () => {
    const words = ["ts", "a", "b"]
    expect(decide(opening(words), outside)).toEqual(passedOver("ts"))
  })

  it("refuses each hidden line, and the word only in an example", () => {
    const fence = opening(["ts", "bogus"], true, [40, 50])
    expect(decide(fence, example())).toEqual(
      refused([
        problem(UnknownWord, 20),
        problem(HidesExample, 40),
        problem(HidesExample, 50),
      ]),
    )
    expect(decide(fence, outside)).toEqual(
      refused([problem(HidesExample, 40), problem(HidesExample, 50)]),
    )
  })
})

describe("decideCommentFence, fences that nobody closed", () => {
  it("refuses all four, with the word only in an example", () => {
    const ts = opening(["ts", "bogus"], false)
    const js = opening(["js"], false)
    const neverClosed = refused([problem(NeverClosed, 0)])
    expect(decide(ts, example())).toEqual(
      refused([problem(NeverClosed, 0), problem(UnknownWord, 20)]),
    )
    expect(decide(js, example())).toEqual(neverClosed)
    expect(decide(ts, outside)).toEqual(neverClosed)
    expect(decide(js, outside)).toEqual(neverClosed)
  })

  it("keeps the name of a ts fence outside an example", () => {
    const ts = opening(["ts", marker, 'name="N"'], false)
    const expected = refused([problem(NeverClosed, 0)], "N")
    expect(decide(ts, outside)).toEqual(expected)
  })
})

describe("decideCommentFence, failed openings", () => {
  it("refuses a failed opening in an example and outside one", () => {
    const expected = refused([problem(NotOpened, 7)], undefined, 7)
    expect(decide(failed(7), example())).toEqual(expected)
    expect(decide(failed(7), outside)).toEqual(expected)
  })

  it("refuses an opening line on the line of the tag, with no title", () => {
    const reading: CommentReading = { _tag: "OpeningOnTagLine", offset: 7 }
    expect(decideCommentFence(reading)).toEqual(
      refused([problem(NotOpened, 7)], undefined, 7),
    )
  })
})

describe("decideCommentFence, titles", () => {
  it("takes the name on the opening line over the title", () => {
    const words = ["ts", marker, 'name="N"']
    expect(decide(opening(words), example("T"))).toEqual(
      selected({ _tag: "Ordinary" }, "N"),
    )
  })

  it("takes the title when the name is blank", () => {
    const words = ["ts", marker, 'name=""']
    expect(decide(opening(words), example("T"))).toEqual(
      refused([problem(EmptyName, 30)], "T"),
    )
  })

  it("takes a good name after a blank one", () => {
    const words = ["ts", marker, 'name=""', 'name="N"']
    expect(decide(opening(words), example("T"))).toEqual(
      refused([problem(EmptyName, 30), problem(RepeatedWord, 40)], "N"),
    )
  })

  it("gives the title to a failed opening and an unclosed js fence", () => {
    const titled = example("T")
    expect(decide(failed(7), titled)).toEqual(
      refused([problem(NotOpened, 7)], "T", 7),
    )
    expect(decide(opening(["js"], false), titled)).toEqual(
      refused([problem(NeverClosed, 0)], "T"),
    )
  })

  it("keeps the title of a refused fence with no name", () => {
    expect(decide(opening(["ts", "bogus"]), example("T"))).toEqual(
      refused([problem(UnknownWord, 20)], "T"),
    )
  })
})
