import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Match, Option, Schema } from "effect"
import type { CommentReading } from "../../src/domain/comment-reading.ts"
import type {
  Closed,
  ContentLine,
  FenceReading,
  Unclosed,
} from "../../src/domain/fence.ts"
import { FailedOpening, Fence } from "../../src/domain/fence.ts"
import { readFences } from "../../src/format/markdown-fences.ts"
import { readComment } from "../../src/format/read-comment.ts"
import { lostPages } from "./markdown-pieces.ts"

/**
 * A page with a tilde in place of each backtick. TSDoc finds fences of
 * backticks, and reads them in its own way, but finds no fence of tildes.
 */
const withTildes = (page: string) => page.replaceAll("`", "~")

/**
 * Pages of the Markdown pieces, which hold no block tag and no `*\/`, with
 * tildes in place of backticks. Each starts with a closed fence and a failed
 * opening, as `lostPages` builds it, so it has no byte order mark at its
 * start, and every page has both kinds of reading.
 */
const pages = Arbitrary.map(lostPages, (lost) => withTildes(lost.page))

/** The page as a comment: ` * ` before each line, after a line of `/**`. */
const asComment = (page: string) => {
  const parts = page.split(/(\r\n|\r|\n)/)
  const starred = (part: string, index: number) =>
    index % 2 === 0 ? ` * ${part}` : part
  return `/**\n${parts.map(starred).join("")}*/`
}

const isFence = Schema.is(Fence)
const isFailed = Schema.is(FailedOpening)

const lineAtZero = (each: ContentLine) => ({ ...each, offset: 0 })

/** The closing with every offset set to 0. */
const closingAtZero = (closing: Closed | Unclosed): Closed | Unclosed =>
  Match.valueTags(closing, {
    Unclosed: (unclosed): Closed | Unclosed => unclosed,
    Closed: ({ lines, hiddenOpenings }): Closed => ({
      _tag: "Closed",
      lines: lines.map(lineAtZero),
      hiddenOpenings: hiddenOpenings.map(() => 0),
    }),
  })

/** The fence with every offset set to 0. */
const fenceAtZero = (fence: Fence): FenceReading => ({
  _tag: "Fence",
  offset: 0,
  words: fence.words.map((word) => ({ ...word, offset: 0 })),
  closing: closingAtZero(fence.closing),
})

/** The reading with every offset set to 0. */
const withoutOffsets = (reading: FenceReading): FenceReading =>
  Match.valueTags(reading, {
    FailedOpening: (failed): FenceReading => ({ ...failed, offset: 0 }),
    Fence: fenceAtZero,
  })

/**
 * The reading of a result outside every example, or nothing. A result with
 * no reading still counts in the number of results, so it fails the test.
 */
const outsideReading = (result: CommentReading) =>
  Match.valueTags(result, {
    OpeningOnTagLine: () => [],
    TagNotSeen: () => [],
    CommentFence: ({ reading, block }) =>
      Match.valueTags(block, {
        OutsideExample: () => [withoutOffsets(reading)],
        InExample: () => [],
      }),
  })

describe("readComment on a Markdown page in a comment", () => {
  it.effect("finds what readFences finds on the page", () =>
    Effect.gen(function* () {
      const check = (page: string) => {
        const expected = readFences(page).map(withoutOffsets)
        const kinds = [isFence, isFailed].map((is) => expected.some(is))
        expect(kinds, JSON.stringify(page)).toEqual([true, true])
        const readAll = (results: ReadonlyArray<CommentReading>) => [
          results.length,
          results.flatMap(outsideReading),
        ]
        const read = Option.map(readComment(asComment(page), 0), readAll)
        const name = JSON.stringify(page)
        expect(read, name).toEqual(Option.some([expected.length, expected]))
        return true
      }
      const result = yield* Arbitrary.checkEffect(pages, check, { runs: 500 })
      expect(result).toMatchObject({ _tag: "Passed" })
    }),
  )
})
