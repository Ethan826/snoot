import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Option, Schema } from "effect"
import type { CommentReading } from "../../src/domain/comment-reading.ts"
import { decideCommentFence } from "../../src/features/decide-comment-fence.ts"
import { readComment } from "../../src/format/read-comment.ts"
import type { BlockPlan } from "./comment-plan.ts"
import { buildComment, CommentPlan } from "./comment-plan.ts"

const positions = Arbitrary.schema(Schema.Literals([0, 1, 2, 3, 4, 5, 6, 7]))

/**
 * Two blocks that every plan gets: an example with a title, a fence that
 * Snoot selects, with an emoji, a line that ends with a lone CR, a blank line
 * with only a star that ends with LF, and a blank line with the margin's
 * blank; a refused fence; and a block of `@remarks` with a fence that Snoot
 * passes over and one that hides an example. So every comment has at least
 * two block tags, all three decisions, and all three line endings, whatever
 * the generator picks.
 */
const everyKind: ReadonlyArray<BlockPlan> = [
  {
    tag: "titled",
    fences: [
      {
        kind: "plain",
        lines: [
          { blank: "none", pieces: ["😀", " @param"] },
          { blank: "star", pieces: [] },
          { blank: "margin", pieces: [] },
        ],
      },
      { kind: "unknown", lines: [] },
    ],
  },
  {
    tag: "remarks",
    fences: [
      { kind: "javascript", lines: [] },
      { kind: "hiding", lines: [] },
    ],
  },
]

const margins = CommentPlan.fields.margin.literals
const endings = CommentPlan.fields.ending.literals

/**
 * Every plan gets the two blocks at a position that the generator picks, and
 * is built with each margin, and with each line ending as the first of the
 * cycle of endings, so every run reaches each of them.
 */
const plans = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(CommentPlan), positions]),
  ([plan, at]): ReadonlyArray<CommentPlan> => {
    const index = at % (plan.blocks.length + 1)
    const blocks = [
      ...plan.blocks.slice(0, index),
      ...everyKind,
      ...plan.blocks.slice(index),
    ]
    return margins.flatMap((margin) =>
      endings.map((ending) => ({ ...plan, blocks, margin, ending })),
    )
  },
)

/** Reads and decides one comment, and compares both with the record. */
const checkOne = (plan: CommentPlan) => {
  const { text, offset, entries } = buildComment(plan)
  const name = JSON.stringify(text)
  const readings = readComment(text, offset)
  const expected = entries.map((entry) => entry.reading)
  expect(readings, name).toEqual(Option.some(expected))
  const decideAll = (each: ReadonlyArray<CommentReading>) =>
    each.map(decideCommentFence)
  const recorded = entries.map((entry) => entry.decision)
  expect(Option.map(readings, decideAll), name).toEqual(Option.some(recorded))
  return true
}

const check = (variants: ReadonlyArray<CommentPlan>) => variants.every(checkOne)

/** Every fence of every comment reads and decides as the build recorded. */
const property = () =>
  Effect.gen(function* () {
    const result = yield* Arbitrary.checkEffect(plans, check, { runs: 100 })
    expect(result).toMatchObject({ _tag: "Passed" })
  })

describe("readComment and decideCommentFence on generated comments", () => {
  it.effect("decides each fence as the build recorded", property, 60_000)
})
