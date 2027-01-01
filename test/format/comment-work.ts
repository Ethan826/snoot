import { Option } from "effect"
import { vi } from "vitest"
import { readClosing } from "../../src/format/fence-line.ts"
import { readFences } from "../../src/format/markdown-fences.ts"
import { readComment } from "../../src/format/read-comment.ts"

/**
 * How many times the tests of work repeat a line or a tag. Both
 * `read-comment-many.test.ts` and the tests that count work use it, so a
 * wrong program can run at a small count after one edit here.
 */
export const count = 10_000

/**
 * `readFences` may read at most this many times the length of the comment,
 * in every test that counts work. It reads the whole comment once, each
 * piece between the tags and the fences of TSDoc once, and the text of each
 * fence of TSDoc once more, so about three times the length is enough.
 */
export const budget = 10

/** The characters of the first argument of every recorded call. */
const charactersGiven = (calls: ReadonlyArray<readonly [string]>) =>
  calls.reduce((sum, [text]) => sum + text.length, 0)

/**
 * Reads a comment, and gives how many readings and characters it took. The
 * test file that calls it must mock `markdown-fences.ts` and `fence-line.ts`
 * with `{ spy: true }`, so that each function is the real one, wrapped in a
 * spy that records its calls. The counts then do not depend on the speed of
 * the computer.
 */
export const measure = (text: string) => {
  vi.mocked(readFences).mockClear()
  vi.mocked(readClosing).mockClear()
  const readings = Option.map(readComment(text, 0), (each) => each.length)
  return {
    readings,
    fences: charactersGiven(vi.mocked(readFences).mock.calls),
    closing: charactersGiven(vi.mocked(readClosing).mock.calls),
  }
}
