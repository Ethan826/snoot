import { Option, Schema } from "effect"
import type { Decision, Example, Problem } from "../../src/domain/decision.ts"
import { ProblemKind } from "../../src/domain/decision.ts"
import { inSourceTestMarker } from "../../src/domain/fence-marker.ts"
import { FenceMode } from "../../src/domain/fence-mode.ts"
import type { ContentLine, FenceReading } from "../../src/domain/fence.ts"
import { buildDetails, buildLost, LostPart } from "./lost-example-plan.ts"

/** Where a part sits: what starts its first line, its later lines, a blank. */
interface Container {
  readonly first: string
  readonly later: string
  readonly blank: string
  readonly mayStayOpen: boolean
}

/** What a part of a page must read as, with what Snoot must decide. */
export interface Entry {
  readonly reading: FenceReading
  readonly decision: Decision
}

/** A page, and what each of its parts must read and decide as. */
export interface Built {
  readonly page: string
  readonly entries: ReadonlyArray<Entry>
}

/** An opening line, and what Snoot decides for it, by construction. */
interface Opening {
  readonly words: ReadonlyArray<string>
  readonly isPassedOver: boolean
  readonly example: Example
  readonly title: Option.Option<string>
  readonly problems: ReadonlyArray<readonly [ProblemKind, number]>
}

const containers = {
  edge: { first: "", later: "", blank: "", mayStayOpen: false },
  list: { first: "- ", later: "  ", blank: "", mayStayOpen: false },
  ordered: { first: "1. ", later: "   ", blank: "", mayStayOpen: false },
  quote: { first: "> ", later: "> ", blank: ">", mayStayOpen: true },
  quotedList: { first: "> - ", later: ">   ", blank: ">", mayStayOpen: true },
} satisfies Record<string, Container>

const ordinary: Example = { _tag: "Ordinary", title: Option.none() }
const none = Option.none<string>()
const { NoRun, CompileFail, Ignore } = FenceMode.enums

/** Builds an opening that Snoot selects, or refuses for its problems. */
const typescript = (
  words: ReadonlyArray<string>,
  example: Example,
  problems: Opening["problems"] = [],
  title = none,
): Opening => ({ words, isPassedOver: false, example, title, problems })

/** Builds an opening that Snoot passes over. */
const other = (words: ReadonlyArray<string>): Opening => ({
  words,
  isPassedOver: true,
  example: ordinary,
  title: none,
  problems: [],
})

const titled: Example = { _tag: "Ordinary", title: Option.some("T") }

const openings = {
  plain: typescript(["ts"], ordinary),
  noRun: typescript(["typescript", NoRun], { _tag: "Moded", mode: NoRun }),
  ignored: typescript(["ts", Ignore, 'reason="r"'], {
    _tag: "Ignored",
    reason: "r",
  }),
  titled: typescript(
    ["ts", inSourceTestMarker, 'name="T"'],
    titled,
    [],
    Option.some("T"),
  ),
  javascript: other(["js", "x"]),
  bare: other([]),
  unknown: typescript(["ts", "bogus"], ordinary, [
    [ProblemKind.enums.UnknownWord, 1],
  ]),
  modes: typescript(["ts", NoRun, CompileFail], ordinary, [
    [ProblemKind.enums.SeveralModes, 2],
  ]),
} satisfies Record<string, Opening>

/** Content characters, as in the trial. Every line starts with `x`. */
const characters = ["a", "é", "😀", "\t", " ", "`", ">", "-"] as const

/** Lines that a reader cannot take for the parts of a fence. */
const failedLines = ["```ts x`", "````typescript `a`", "```ts sample ```"]

const containerNames = [
  "edge",
  "list",
  "ordered",
  "quote",
  "quotedList",
] as const

const Ending = Schema.Literals(["\n", "\r\n"])

const Line = Schema.Struct({
  isBlank: Schema.Boolean,
  characters: Schema.Array(Schema.Literals(characters)),
})

const FencePart = Schema.TaggedStruct("FencePart", {
  container: Schema.Literals(containerNames),
  marker: Schema.Literals(["```", "````", "~~~"]),
  opening: Schema.Literals([
    "plain",
    "noRun",
    "ignored",
    "titled",
    "javascript",
    "bare",
    "unknown",
    "modes",
  ]),
  lines: Schema.Array(Line),
  isClosed: Schema.Boolean,
  ending: Ending,
})

const ParagraphPart = Schema.TaggedStruct("ParagraphPart", { ending: Ending })

const FailedPart = Schema.TaggedStruct("FailedPart", {
  line: Schema.Literals(failedLines),
  ending: Ending,
})

/** The choices that make one page. `details` ends the page, if it is there. */
export const PagePlan = Schema.Struct({
  hasMark: Schema.Boolean,
  parts: Schema.Array(
    Schema.Union([FencePart, ParagraphPart, FailedPart, LostPart]),
  ),
  details: Schema.Option(Ending),
})

/** The choices that make one page. See {@link PagePlan}. */
export type PagePlan = typeof PagePlan.Type

/** What Snoot must decide for an opening, from the offsets of the build. */
const decisionFor = (
  opening: Opening,
  offset: number,
  wordOffsets: ReadonlyArray<number>,
  isClosed: boolean,
): Decision => {
  if (opening.isPassedOver && isClosed) {
    const language = Option.fromUndefinedOr(opening.words[0])
    return { _tag: "PassedOver", offset, language }
  }
  const neverClosed: Array<Problem> = isClosed
    ? []
    : [{ kind: ProblemKind.enums.NeverClosed, offset }]
  const own = opening.problems.map(([kind, index]) => ({
    kind,
    offset: wordOffsets[index] ?? -1,
  }))
  const [first, ...rest] = [...neverClosed, ...own]
  if (first === undefined) {
    return { _tag: "Selected", offset, example: opening.example }
  }
  const problems = [first, ...rest] as const
  return { _tag: "Refused", offset, problems, title: opening.title }
}

/**
 * Builds the page that a plan describes, and records every offset, word,
 * content line and decision while it writes them. A blank line, a comment
 * at the left edge, and another blank line keep each part apart. The
 * `<details>` part opens a fence that nobody closes, so it comes last.
 */
export const build = (plan: PagePlan): Built => {
  let page = plan.hasMark ? "\u{FEFF}" : ""
  const entries: Array<Entry> = []
  for (const part of plan.parts) {
    if (Schema.is(ParagraphPart)(part)) {
      page += `Some words here.${part.ending}`
    } else if (Schema.is(FailedPart)(part)) {
      const offset = page.length
      const kind = ProblemKind.enums.NotOpened
      const problems = [{ kind, offset }] as const
      entries.push({
        reading: { _tag: "FailedOpening", offset },
        decision: { _tag: "Refused", offset, problems, title: none },
      })
      page += `${part.line}${part.ending}`
    } else if (Schema.is(LostPart)(part)) {
      const lost = buildLost(page.length, part)
      entries.push(...lost.entries)
      page += lost.text
    } else {
      const container: Container = containers[part.container]
      const opening: Opening = openings[part.opening]
      const end = part.ending
      const isClosed = part.isClosed || !container.mayStayOpen
      page += container.first
      const offset = page.length
      page += part.marker
      const words = opening.words.map((text, index) => {
        page += index === 0 ? "" : " "
        const word = { text, offset: page.length }
        page += text
        return word
      })
      page += end
      const lines: Array<ContentLine> = part.lines.map((line) => {
        page += line.isBlank ? container.blank : container.later
        const text = line.isBlank ? "" : `x${line.characters.join("")}.`
        const offsetOfLine = page.length
        page += `${text}${end}`
        return { text, offset: offsetOfLine, spaces: 0 }
      })
      page += isClosed ? `${container.later}${part.marker}${end}` : ""
      const wordOffsets = words.map((word) => word.offset)
      const closing = isClosed
        ? { _tag: "Closed" as const, lines, hiddenOpenings: [] }
        : { _tag: "Unclosed" as const }
      entries.push({
        reading: { _tag: "Fence", offset, words, closing },
        decision: decisionFor(opening, offset, wordOffsets, isClosed),
      })
    }
    page += `${part.ending}<!-- -->${part.ending}${part.ending}`
  }
  if (Option.isSome(plan.details)) {
    const details = buildDetails(page.length, plan.details.value)
    entries.push(...details.entries)
    page += details.text
  }
  return { page, entries }
}
