import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { vi } from "vitest"
import { budget, count, measure } from "./comment-work.ts"

// Each function of the two modules is the real one, wrapped in a spy that
// records its calls, so the tests count the characters that each reader of
// lines was given, and do not depend on the speed of the computer.
vi.mock(import("../../src/format/markdown-fences.ts"), { spy: true })
vi.mock(import("../../src/format/fence-line.ts"), { spy: true })

/** Each line of the group, with a star before it, repeated. */
const repeated = (group: ReadonlyArray<string>, times: number) => {
  const once = group.map((each) => ` * ${each}\n`).join("")
  return once.repeat(times)
}

/**
 * A fence that a closing line with a tag after it closes, right before that
 * tag. The tag inside the fence makes the part read on, and the full closing
 * line does not close the fence in that reading.
 */
const closedBeforeTag = [
  "```js",
  "const a = @param inside the js fence",
  "``` @example Sample",
] as const

describe("readComment, fences that close right before a tag", () => {
  it("reads a fence that closes right before a tag, repeated", () => {
    const lines = repeated(closedBeforeTag, count)
    const text = `/**\n * @example Sample\n${lines} */`
    const { readings, fences } = measure(text)
    expect(readings).toEqual(Option.some(count))
    expect(fences).toBeLessThanOrEqual(budget * text.length)
  }, 60_000)

  it("reads a closing line with two tags, repeated", () => {
    const lines = repeated(["``` @param x @see y"], count)
    const text = `/**\n * @remarks\n${lines} */`
    const { readings, fences } = measure(text)
    // TSDoc does not close a fence on the line after its opening line, so
    // each fence of TSDoc takes three lines. The last line opens a fence that
    // nobody closed.
    expect(readings).toEqual(Option.some((count - 1) / 3 + 1))
    expect(fences).toBeLessThanOrEqual(budget * text.length)
  }, 60_000)
})

/** How many times each ordered pair of line forms is repeated. */
const pairRepeats = 200

/** Forms of a line that open, close, or hold a fence, with tags or none. */
const lineForms = [
  { name: "a backtick opening line", line: "```js" },
  { name: "a tilde opening line", line: "~~~js" },
  { name: "an opening line of four backticks", line: "````js" },
  { name: "a backtick closing line", line: "```" },
  { name: "a tilde closing line", line: "~~~" },
  { name: "a closing line with a tag", line: "``` @param x" },
  { name: "a closing line with two tags", line: "``` @param x @see y" },
  { name: "a content line with a tag", line: "const a = @param x" },
  { name: "an indented closing line with a tag", line: "    ``` @param x" },
  { name: "a quoted closing line with a tag", line: "> ``` @param x" },
  { name: "a blank line", line: "" },
] as const

const pairs = lineForms.flatMap((first) =>
  lineForms.map((second) => ({ first, second })),
)

describe("readComment, every ordered pair of line forms", () => {
  it.each(pairs)(
    "reads $first.name and then $second.name, repeated, within the budget",
    ({ first, second }) => {
      const lines = repeated([first.line, second.line], pairRepeats)
      const text = `/**\n * @example T\n${lines} */`
      const { readings, fences } = measure(text)
      expect(Option.isSome(readings)).toBe(true)
      expect(fences).toBeLessThanOrEqual(budget * text.length)
    },
  )
})
