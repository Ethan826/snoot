import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { readComment } from "../../src/format/read-comment.ts"
import { count } from "./comment-work.ts"

/** How many times as many tags the longer comment has as the shorter one. */
const longer = 8

/**
 * The longer comment may take this many times as long as the shorter one. The
 * number is about as far from the eight of work that grows in step with the
 * comment as from the slow version that the test must catch.
 */
const limit = 14

/** The time of one reading varies, and the shortest of three varies less. */
const readings = [1, 2, 3]

const commentWith = (tags: number) => `/**\n${" * @param x\n".repeat(tags)} */`

/** The time to read a comment once, in milliseconds. */
const timeOf = (text: string) => {
  const start = performance.now()
  expect(readComment(text, 0)).toEqual(Option.some([]))
  return performance.now() - start
}

/**
 * Copying the list of parts for each tag gives `readFences` nothing more to
 * read, so the tests that count characters cannot see it. This test compares
 * two times on one computer, and reads the two comments in turn, so that a
 * busy computer slows both. Another program can still slow only one of them.
 * The test does not see a version that is slower by the same factor at each
 * size.
 */
describe("readComment, the time for many tags", () => {
  it("grows in step with the number of tags", () => {
    const [short, long] = [commentWith(count), commentWith(longer * count)]
    const times = readings.map(() => [timeOf(short), timeOf(long)] as const)
    const shortest = Math.min(...times.map(([time]) => time))
    const longest = Math.min(...times.map(([, time]) => time))
    expect(longest / shortest).toBeLessThan(limit)
  }, 120_000)
})
