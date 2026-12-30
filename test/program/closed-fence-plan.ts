import { Schema } from "effect"
import type { ContentLine, FenceReading } from "../../src/domain/fence.ts"

/**
 * Where a fence sits: what starts its opening line, what starts each later
 * line, and the shorter starts that a blank line may have and still stay in
 * the container.
 */
interface Container {
  readonly first: string
  readonly later: string
  readonly blanks: ReadonlyArray<string>
}

/** A page of closed fences, and what each must read as. */
export interface BuiltFences {
  readonly page: string
  readonly readings: ReadonlyArray<FenceReading>
  readonly shortBlanks: number
}

const containers = {
  edge: { first: "", later: "", blanks: [""] },
  list: { first: "- ", later: "  ", blanks: ["", " "] },
  ordered: { first: "1. ", later: "   ", blanks: ["", " ", "  "] },
  quote: { first: "> ", later: "> ", blanks: [">"] },
  quotedList: { first: "> - ", later: ">   ", blanks: [">", "> ", ">  "] },
  listedQuote: { first: "- > ", later: "  > ", blanks: ["  >"] },
} satisfies Record<string, Container>

const containerNames = [
  "edge",
  "list",
  "ordered",
  "quote",
  "quotedList",
  "listedQuote",
] as const

/** Characters of a content line, spaces, tabs and fence markers among them. */
const characters = ["a", " ", "\t", "`", "~", ">", "-", "é", "😀"] as const

/** A line that a reader could take for a closing line. */
const closesFence = /^[ \t]*(`{3,}|~{3,})[ \t]*$/u

const TextLine = Schema.TaggedStruct("TextLine", {
  characters: Schema.Array(Schema.Literals(characters)),
})

const BlankLine = Schema.TaggedStruct("BlankLine", {
  pick: Schema.Literals([0, 1, 2]),
})

const ClosedFencePart = Schema.Struct({
  container: Schema.Literals(containerNames),
  marker: Schema.Literals(["```", "````", "~~~", "~~~~"]),
  lines: Schema.Array(Schema.Union([TextLine, BlankLine])),
})

/** The choices that make one page of closed fences. */
export const ClosedFencePlan = Schema.Struct({
  hasMark: Schema.Boolean,
  ending: Schema.Literals(["\n", "\r\n", "\r"]),
  fences: Schema.Array(ClosedFencePart),
})

/** The choices that make one page. See {@link ClosedFencePlan}. */
export type ClosedFencePlan = typeof ClosedFencePlan.Type

/**
 * The text of a line of characters. A line that could close the fence gets
 * a letter at the end, so that every line of the plan stays content.
 */
const textOf = (line: typeof TextLine.Type): string => {
  const text = line.characters.join("")
  return closesFence.test(text) ? `${text}a` : text
}

/**
 * Builds a page of closed fences, and records each content line while it
 * writes it: one line for each physical line between the opening line and
 * the closing line. A blank line has an empty text, at the offset of its
 * line ending. `shortBlanks` counts the blank lines that leave out some of
 * the container's indentation.
 */
export const buildClosedFences = (plan: ClosedFencePlan): BuiltFences => {
  const end = plan.ending
  let page = plan.hasMark ? "\u{FEFF}" : ""
  let shortBlanks = 0
  const readings: Array<FenceReading> = []
  for (const part of plan.fences) {
    const container: Container = containers[part.container]
    page += container.first
    const offset = page.length
    page += part.marker
    const words = [{ text: "ts", offset: page.length }]
    page += `ts${end}`
    const lines: Array<ContentLine> = part.lines.map((line) => {
      const isText = Schema.is(TextLine)(line)
      const blanks = container.blanks
      const start = isText
        ? container.later
        : (blanks[line.pick % blanks.length] ?? "")
      if (start.length < container.later.length) shortBlanks += 1
      page += start
      const text = isText ? textOf(line) : ""
      const lineOffset = page.length
      page += `${text}${end}`
      return { text, offset: lineOffset, spaces: 0 }
    })
    page += `${container.later}${part.marker}${end}`
    const closing = { _tag: "Closed" as const, lines, hiddenOpenings: [] }
    readings.push({ _tag: "Fence", offset, words, closing })
    page += `${end}<!-- -->${end}${end}`
  }
  return { page, readings, shortBlanks }
}
