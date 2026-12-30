import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Schema } from "effect"
import { readFences } from "../../src/format/markdown-fences.ts"
import { alwaysThrows, returnsValue } from "../domain/totality.ts"
import type { LostPage } from "./markdown-pieces.ts"
import { lostPages, markdown } from "./markdown-pieces.ts"

const reads = returnsValue(readFences)
const pages = Arbitrary.map(lostPages, ({ page }) => page)

/** A version of readFences that throws for a page with a backtick. */
const throwing = (page: string) =>
  readFences(page.includes("`") ? alwaysThrows() : page)

describe("readFences, totality", () => {
  it.prop(
    "returns a value for any text",
    [Schema.String, markdown, pages],
    ([text, page, lost]) => reads(text) && reads(page) && reads(lost),
  )

  // Every lost page has a backtick, so the throwing version fails on the
  // first page it gets.
  it.effect("finds a page that a throwing version fails on", () =>
    Effect.gen(function* () {
      const result = yield* Arbitrary.checkEffect(pages, returnsValue(throwing))
      expect(result).toMatchObject({ _tag: "Falsified" })
    }),
  )

  // Every lost page starts with both new kinds of result, at offsets counted
  // by hand, so no run depends on how often the generator reaches them.
  it.effect("reaches both new kinds of result on every lost page", () =>
    Effect.gen(function* () {
      const check = ({ page, first }: LostPage) => {
        const readings = readFences(page)
        expect(readings.slice(0, 2), JSON.stringify(page)).toEqual(first)
        return true
      }
      const result = yield* Arbitrary.checkEffect(lostPages, check, {
        runs: 500,
      })
      expect(result).toMatchObject({ _tag: "Passed" })
    }),
  )
})
