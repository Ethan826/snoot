import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Option, Schema } from "effect"
import { readComment } from "../../src/format/read-comment.ts"
import { alwaysThrows, returnsValue } from "../domain/totality.ts"
import { markdown } from "./markdown-pieces.ts"

/**
 * A whole comment around the text: each `*\/` in it gets a space, and a space
 * comes first, so that the comment does not end early or start with `/**\/`.
 * The tag `@example` comes first, so that every comment has a block.
 */
const wholeComment = (text: string) =>
  `/** @example ${text.replaceAll("*/", "* /")}*/`

const anyText = Arbitrary.schema(Schema.String)
const comments = Arbitrary.map(
  Arbitrary.all([anyText, markdown]),
  ([text, page]) => [wholeComment(text), wholeComment(page)] as const,
)

const reads = returnsValue((text: string) => readComment(text, 0))

/** A version of readComment that throws for a comment with a tag. */
const throwing = (text: string) =>
  readComment(text.includes("@example") ? alwaysThrows() : text, 0)

describe("readComment, totality", () => {
  it.prop(
    "returns a value for any text",
    [Schema.String, markdown],
    ([text, page]) => reads(text) && reads(page),
  )

  it.effect("reads every comment that the generator builds", () =>
    Effect.gen(function* () {
      const isRead = (text: string) =>
        reads(text) && Option.isSome(readComment(text, 0))
      const check = (pair: readonly [string, string]) => pair.every(isRead)
      const result = yield* Arbitrary.checkEffect(comments, check, {
        runs: 500,
      })
      expect(result).toMatchObject({ _tag: "Passed" })
    }),
  )

  // Every comment of the generator has `@example`, so the throwing version
  // fails on the first comment it gets.
  it.effect("finds a comment that a throwing version fails on", () =>
    Effect.gen(function* () {
      const check = ([text]: readonly [string, string]) =>
        returnsValue(throwing)(text)
      const result = yield* Arbitrary.checkEffect(comments, check)
      expect(result).toMatchObject({ _tag: "Falsified" })
    }),
  )
})
