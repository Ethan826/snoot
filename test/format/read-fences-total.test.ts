import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Schema } from "effect"
import { readFences } from "../../src/format/markdown-fences.ts"
import { alwaysThrows, returnsValue } from "../domain/totality.ts"
import { markdown } from "./markdown-pieces.ts"

const reads = returnsValue(readFences)

/** A version of readFences that throws for a page with a backtick. */
const throwing = (page: string) =>
  readFences(page.includes("`") ? alwaysThrows() : page)

describe("readFences, totality", () => {
  it.prop(
    "returns a value for any text",
    [Schema.String, markdown],
    ([text, page]) => reads(text) && reads(page),
  )

  it.effect("finds a page that a throwing version fails on", () =>
    Effect.gen(function* () {
      const result = yield* Arbitrary.checkEffect(
        markdown,
        returnsValue(throwing),
      )
      expect(result).toMatchObject({ _tag: "Falsified" })
    }),
  )
})
