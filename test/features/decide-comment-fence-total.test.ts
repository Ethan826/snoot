import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Schema } from "effect"
import type { CommentReading as Reading } from "../../src/domain/comment-reading.ts"
import {
  CommentFence,
  CommentReading,
  ExampleTitle,
  InExample,
} from "../../src/domain/comment-reading.ts"
import { FenceReading } from "../../src/domain/fence.ts"
import { decideCommentFence } from "../../src/features/decide-comment-fence.ts"
import { alwaysThrows, returnsValue } from "../domain/totality.ts"

const decides = returnsValue(decideCommentFence)

/** Readings in an example, with any title or none. */
const inExamples = Arbitrary.map(
  Arbitrary.all([
    Arbitrary.schema(FenceReading),
    Arbitrary.schema(Schema.Option(ExampleTitle)),
  ]),
  ([reading, title]): Reading => ({
    _tag: "CommentFence",
    reading,
    block: { _tag: "InExample", title },
  }),
)

const isCommentFence = Schema.is(CommentFence)
const isInExample = Schema.is(InExample)

/** A version of decideCommentFence that throws in an example. */
const throwing = (reading: Reading) =>
  decideCommentFence(
    isCommentFence(reading) && isInExample(reading.block)
      ? { _tag: "OpeningOnTagLine", offset: Number(alwaysThrows()) }
      : reading,
  )

describe("decideCommentFence, totality", () => {
  it.prop(
    "returns a decision for any value of the schema",
    [CommentReading, inExamples],
    ([reading, inExample]) => decides(reading) && decides(inExample),
  )

  // Every reading of inExamples is in an example, so the throwing version
  // fails on the first reading it gets.
  it.effect("finds a reading that a throwing version fails on", () =>
    Effect.gen(function* () {
      const result = yield* Arbitrary.checkEffect(
        inExamples,
        returnsValue(throwing),
      )
      expect(result).toMatchObject({ _tag: "Falsified" })
    }),
  )
})
