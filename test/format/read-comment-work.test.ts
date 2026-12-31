import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { vi } from "vitest"
import { budget, count, measure } from "./comment-work.ts"

// Each function of the two modules is the real one, wrapped in a spy that
// records its calls, so the tests count the characters that each reader of
// lines was given, and do not depend on the speed of the computer.
vi.mock(import("../../src/format/markdown-fences.ts"), { spy: true })
vi.mock(import("../../src/format/fence-line.ts"), { spy: true })

/**
 * Lines whose text before the tag looks like a closing line, but does not
 * close the fence around it: the marks are too few, or of the other
 * character, or indented too far, or after a quote or list marker that the
 * fence does not have.
 */
const lookAlikes = [
  { name: "three backticks in a fence of four", fence: "````", line: "```" },
  { name: "three tildes in a fence of four", fence: "~~~~", line: "~~~" },
  { name: "backticks indented by four", fence: "```", line: "    ```" },
  { name: "backticks after a quote marker", fence: "```", line: "> ```" },
  { name: "backticks after a list marker", fence: "```", line: "- ```" },
] as const

/** A closed fence, and one that the comment ends inside. */
const closings = [
  { kind: "closed", closing: (fence: string) => ` * ${fence}\n` },
  { kind: "never closed", closing: () => "" },
] as const

describe("readComment, work that grows with the comment", () => {
  for (const { name, fence, line } of lookAlikes) {
    for (const { kind, closing } of closings) {
      it(`reads ${name} before ten thousand tags, ${kind}`, () => {
        const lines = ` * ${line} @param x\n`.repeat(count)
        const opening = ` * ${fence}js\n`
        const text = `/**\n * @remarks\n${opening}${lines}${closing(fence)} */`
        const { readings, fences } = measure(text)
        expect(readings).toEqual(Option.some(1))
        expect(fences).toBeLessThanOrEqual(budget * text.length)
      }, 60_000)
    }
  }

  it("reads ten thousand block tags within the budget", () => {
    const text = `/**\n * @remarks\n${" * @param x\n".repeat(count)} */`
    const { readings, fences } = measure(text)
    expect(readings).toEqual(Option.some(0))
    expect(fences).toBeLessThanOrEqual(budget * text.length)
  }, 60_000)

  it.each(["", "> ", "- "])(
    "reads ten thousand tags after %j and backticks that open no fence",
    (prefix) => {
      const lines = ` * ${prefix}\`\`\`\` @param \`x\`\n`.repeat(count)
      const text = `/**\n * @remarks\n${lines} */`
      const { readings, fences } = measure(text)
      expect(readings).toEqual(Option.some(0))
      expect(fences).toBeLessThanOrEqual(budget * text.length)
    },
    60_000,
  )

  it("reads ten thousand tags inside one fence within the budget", () => {
    const lines = " * @example x\n".repeat(count)
    const text = `/**\n * @remarks\n * \`\`\`js\n${lines} * \`\`\`\n */`
    const { readings, fences } = measure(text)
    expect(readings).toEqual(Option.some(1))
    expect(fences).toBeLessThanOrEqual(budget * text.length)
  }, 60_000)

  it("reads ten thousand fences that each hold a tag within the budget", () => {
    const block = " * ```js\n * @example x\n * ```\n"
    const text = `/**\n * @remarks\n${block.repeat(count)} */`
    const { readings, fences } = measure(text)
    expect(readings).toEqual(Option.some(count))
    expect(fences).toBeLessThanOrEqual(budget * text.length)
  }, 60_000)

  it("ends a part at the one line of ten thousand that closes the fence", () => {
    const lines = " * ``` @param x\n".repeat(count)
    const example = " * ```` @example T\n * ```ts\n * a\n * ```\n"
    const text = `/**\n * @remarks\n * \`\`\`\`js\n${lines}${example} */`
    const { readings, fences } = measure(text)
    expect(readings).toEqual(Option.some(2))
    expect(fences).toBeLessThanOrEqual(budget * text.length)
  }, 60_000)

  it("checks ten thousand tags on one line of a fence once each", () => {
    const tags = "x @param ".repeat(count)
    const text = `/**\n * @remarks\n * \`\`\`js\n * ${tags}\n * \`\`\`\n */`
    const { readings, fences, closing } = measure(text)
    expect(readings).toEqual(Option.some(1))
    expect(fences).toBeLessThanOrEqual(budget * text.length)
    expect(closing).toBeLessThanOrEqual(budget * text.length)
  }, 60_000)

  it("checks ten thousand tags that each follow a run of marks once", () => {
    const tags = "``` @param ".repeat(count)
    const text = `/**\n * @remarks\n * \`\`\`\`js\n * ${tags}\n * \`\`\`\`\n */`
    const { readings, fences, closing } = measure(text)
    expect(readings).toEqual(Option.some(1))
    expect(fences).toBeLessThanOrEqual(budget * text.length)
    expect(closing).toBeLessThanOrEqual(budget * text.length)
  }, 60_000)

  it("reads ten thousand examples after one <!-- within the budget", () => {
    const example = " * @example T\n * ```ts\n * a\n * ```\n"
    const text = `/**\n * <!--\n${example.repeat(count)} * -->\n */`
    const { readings, fences } = measure(text)
    expect(readings).toEqual(Option.some(count))
    expect(fences).toBeLessThanOrEqual(budget * text.length)
  }, 60_000)

  it("checks ten thousand tags after one run of marks once each", () => {
    const tags = "@param x ".repeat(count)
    const text = `/**\n * @remarks\n * \`\`\`\`js\n * \`\`\` ${tags}\n * \`\`\`\`\n */`
    const { readings, fences, closing } = measure(text)
    expect(readings).toEqual(Option.some(1))
    expect(fences).toBeLessThanOrEqual(budget * text.length)
    expect(closing).toBeLessThanOrEqual(budget * text.length)
  }, 60_000)
})
