import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Schema } from "effect"
import type { FenceReading } from "../../src/domain/fence.ts"
import { Fence, Unclosed } from "../../src/domain/fence.ts"
import { readFences } from "../../src/format/markdown-fences.ts"
import { unclosed, word } from "../domain/readings.ts"
import { markdown } from "./markdown-pieces.ts"

// Every offset here was counted by hand from the page beside it. Each page
// ends in a line of container markers or indentation, with no line ending,
// inside a fence that nobody closed. Such a fence has no content lines.
describe("readFences, a fence never closed at the end of a page", () => {
  it("has no lines when the last line is only a quote marker", () => {
    expect(readFences("> ```ts\n>")).toEqual([unclosed(2, [word("ts", 5)])])
  })

  it("has no lines when the last line is only a list's indentation", () => {
    expect(readFences("- ```ts\n  ")).toEqual([unclosed(2, [word("ts", 5)])])
  })

  it("has no lines when the last line is only nested quote markers", () => {
    expect(readFences("> > ```ts\n> >")).toEqual([unclosed(4, [word("ts", 7)])])
  })

  it("has no lines when the last line is a quote and a list's indent", () => {
    expect(readFences("> - ```ts\n>   ")).toEqual([
      unclosed(4, [word("ts", 7)]),
    ])
  })

  it("has no lines when the last line is a list's indent and a quote", () => {
    expect(readFences("- > ```ts\n  >")).toEqual([unclosed(4, [word("ts", 7)])])
  })

  it("has no lines when the last line is one space in a list", () => {
    expect(readFences("- ```ts\n ")).toEqual([unclosed(2, [word("ts", 5)])])
  })

  it("has no lines when the last line has content", () => {
    expect(readFences("> ```ts\n> >")).toEqual([unclosed(2, [word("ts", 5)])])
  })

  it("has no lines after a line ending that ends the page", () => {
    expect(readFences("> ```ts\n")).toEqual([unclosed(2, [word("ts", 5)])])
  })

  it("has no lines after an opening line that ends the page", () => {
    expect(readFences("> ```ts")).toEqual([unclosed(2, [word("ts", 5)])])
  })
})

/** How each container opens, and the ways a later line can continue it. */
const continuations = {
  "> ": [">", "> ", ">\t", ">  ", "> >"],
  "- ": ["  ", " ", "", "\t", "   "],
  "1. ": ["   ", "  ", "", "\t", " "],
} as const

const openers = ["> ", "- ", "1. "] as const
const choices = [0, 1, 2, 3, 4] as const
const literals = <const A extends ReadonlyArray<string | number>>(values: A) =>
  Arbitrary.schema(Schema.Literals(values))

/** Takes every line ending off the end of a page. */
const withoutLastEndings = (page: string) => page.replace(/[\r\n]+$/u, "")

/**
 * A page with one fence in at least `fewest` containers, and a last line of
 * markers. No line of the page can close the fence, so the fence is never
 * closed, and the page never ends in a line ending.
 */
const endingPages = (fewest: number) =>
  Arbitrary.map(
    Arbitrary.all({
      containers: Arbitrary.array(literals(openers), {
        minLength: fewest,
        maxLength: 3,
      }),
      picks: Arbitrary.array(literals(choices), { minLength: 3, maxLength: 3 }),
      depth: literals([0, 1, 2, 3]),
      fence: literals(["```", "~~~", "````"]),
      info: literals(["ts", " ts", "", "js"]),
      body: Arbitrary.array(literals(["a", "", "\t", " ", "  b"]), {
        maxLength: 2,
      }),
      tail: literals(["", " ", "\t", "  ", "\t\t", "x"]),
      ending: literals(["\n", "\r\n", "\r"]),
    }),
    (plan) => {
      const open = plan.containers.join("")
      const inner = plan.containers
        .map((each) => continuations[each][0])
        .join("")
      const last = plan.containers
        .slice(0, plan.depth)
        .map((each, index) => {
          const variants = continuations[each]
          return variants[(plan.picks[index] ?? 0) % variants.length]
        })
        .join("")
      const body = plan.body.map((text) => inner + text + plan.ending).join("")
      const opening = open + plan.fence + plan.info + plan.ending
      return withoutLastEndings(opening + body + last + plan.tail)
    },
  )

const isUnclosed = (reading: FenceReading) =>
  Schema.is(Fence)(reading) && Schema.is(Unclosed)(reading.closing)

/** Checks that a line ending at the end of the page changes nothing. */
const unchangedByLineEnding = (page: string) => {
  const readings = readFences(page)
  for (const ending of ["\n", "\r\n", "\r"]) {
    expect(readFences(page + ending), JSON.stringify(page)).toEqual(readings)
  }
  return true
}

// Each generator builds only pages that end without a line ending, so every
// run checks every page, and none depends on how often a case comes up.
describe("readFences, a line ending at the end of the page", () => {
  it.effect("changes nothing on pages that end in container markers", () =>
    Effect.gen(function* () {
      const check = (page: string) => {
        expect(readFences(page).some(isUnclosed), JSON.stringify(page)).toBe(
          true,
        )
        return unchangedByLineEnding(page)
      }
      const result = yield* Arbitrary.checkEffect(endingPages(0), check, {
        runs: 2000,
      })
      expect(result).toMatchObject({ _tag: "Passed" })
    }),
  )

  it.effect("changes nothing on pages built from Markdown pieces", () =>
    Effect.gen(function* () {
      const pages = Arbitrary.map(markdown, withoutLastEndings)
      const result = yield* Arbitrary.checkEffect(
        pages,
        unchangedByLineEnding,
        { runs: 2000 },
      )
      expect(result).toMatchObject({ _tag: "Passed" })
    }),
  )
})

// A line of text at the left edge ends every quote and list, and with them
// a fence inside them, since a fence cannot continue lazily. The fence stays
// as it was: its offset, its words, and whether its author closed it. Every
// generated page has its fence in at least one container.
describe("readFences, a paragraph after a fence in containers", () => {
  it.effect("changes nothing in the fence", () =>
    Effect.gen(function* () {
      const check = (page: string) => {
        const readings = readFences(page)
        for (const ending of ["\n", "\r\n", "\r"]) {
          const after = readFences(page + ending + "x")
          expect(after, JSON.stringify(page)).toEqual(readings)
        }
        return true
      }
      const result = yield* Arbitrary.checkEffect(endingPages(1), check, {
        runs: 2000,
      })
      expect(result).toMatchObject({ _tag: "Passed" })
    }),
  )
})
