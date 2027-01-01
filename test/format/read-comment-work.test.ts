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
 * The fences of TSDoc among the lines of three backticks. TSDoc does not
 * close a fence on the line after its opening line, so each takes three.
 */
const tsdocFences = (count - 1) / 3

/**
 * Lines whose text before the tag looks like a closing line, but does not
 * close the fence around it in Markdown: the marks are too few, or of the
 * other character, or indented too far, or after a quote or list marker that
 * the fence does not have. Each has the number of readings of the comment
 * with the closing line of the fence, and of the one without it.
 *
 * TSDoc opens a fence at a line of three backticks, and closes it at one
 * after spaces. So after the fence of four, the fences of TSDoc come as well:
 * with the closing line, in the outer fence, and without it, between the
 * fence that nobody closed and the last line, which opens another. TSDoc
 * closes the fence of three at the second line indented by four, and the
 * closing line after the indented lines then opens a fence that nobody
 * closed.
 */
const lookAlikes = [
  {
    name: "three backticks in a fence of four",
    fence: "````",
    line: "```",
    readings: [tsdocFences + 1, tsdocFences + 2],
  },
  {
    name: "three tildes in a fence of four",
    fence: "~~~~",
    line: "~~~",
    readings: [1, 1],
  },
  {
    name: "backticks indented by four",
    fence: "```",
    line: "    ```",
    readings: [2, 1],
  },
  {
    name: "backticks after a quote marker",
    fence: "```",
    line: "> ```",
    readings: [1, 1],
  },
  {
    name: "backticks after a list marker",
    fence: "```",
    line: "- ```",
    readings: [1, 1],
  },
] as const

/** A closed fence, and one that the comment ends inside. */
const closings = [
  { kind: "closed", index: 0, closing: (fence: string) => ` * ${fence}\n` },
  { kind: "never closed", index: 1, closing: () => "" },
] as const

describe("readComment, work that grows with the comment", () => {
  for (const { name, fence, line, readings: counts } of lookAlikes) {
    for (const { kind, index, closing } of closings) {
      it(`reads ${name} before ten thousand tags, ${kind}`, () => {
        const lines = ` * ${line} @param x\n`.repeat(count)
        const opening = ` * ${fence}js\n`
        const text = `/**\n * @remarks\n${opening}${lines}${closing(fence)} */`
        const { readings, fences } = measure(text)
        expect(readings).toEqual(Option.some(counts[index]))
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
    // TSDoc reads the lines of three backticks as fences, three lines each,
    // and the last of them holds the line of the tag. Markdown never closes
    // the fence of four, nor the last ``` after the fences of TSDoc.
    expect(readings).toEqual(Option.some(tsdocFences + 3))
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
