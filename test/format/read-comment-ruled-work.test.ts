import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { vi } from "vitest"
import { budget, measure } from "./comment-work.ts"

// Each function of the two modules is the real one, wrapped in a spy that
// records its calls, so the tests count the characters that each reader of
// lines was given, and do not depend on the speed of the computer.
vi.mock(import("../../src/format/markdown-fences.ts"), { spy: true })
vi.mock(import("../../src/format/fence-line.ts"), { spy: true })

/** How many times each comment repeats its group of lines. */
const repeats = 200

/**
 * The groups of lines of the two comments in REVIEW.md, under
 * "Implementation of the comment task", for which the reader of tags that
 * TSDoc replaced had `readFences` read more than ten times the length of the
 * comment.
 */
const groups = [
  {
    name: "the comment that Codex found",
    lines: [
      "  ```",
      "x".repeat(99),
      "- ```",
      `${" ".repeat(14)}@param x`,
      "   ``` @param t",
      "````",
      "```ts",
      `${" ".repeat(199)}\`\`\` @param x`,
    ],
  },
  {
    name: "the worst comment of the search",
    lines: [
      "  ```",
      "- ```",
      `${" ".repeat(6)}@param x`,
      "   ``` @param t",
      "x".repeat(321),
      "````",
      "x".repeat(900),
      "```ts",
      "x".repeat(300),
      "x".repeat(485),
      `${" ".repeat(199)}\`\`\` @param x`,
    ],
  },
] as const

describe("readComment, work within the limit of the rulings", () => {
  it.each(groups)(
    "reads $name within ten times its length",
    (group) => {
      const lines = group.lines.map((each) => `${each}\n`).join("")
      const text = `/**\n${lines.repeat(repeats)}*/`
      const { readings, fences } = measure(text)
      expect(Option.isSome(readings)).toBe(true)
      expect(fences).toBeLessThanOrEqual(budget * text.length)
    },
    60_000,
  )
})
