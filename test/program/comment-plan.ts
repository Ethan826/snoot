import { Option, Schema } from "effect"
import type { CommentReading } from "../../src/domain/comment-reading.ts"
import type { Decision, Example, Problem } from "../../src/domain/decision.ts"
import { ProblemKind } from "../../src/domain/decision.ts"
import { inSourceTestMarker } from "../../src/domain/fence-marker.ts"
import { FenceMode } from "../../src/domain/fence-mode.ts"
import type { ContentLine, PageText } from "../../src/domain/fence.ts"
import { endingCycle, marginParts, margins } from "./comment-margins.ts"

/** What one fence of a comment must read and decide as. */
export interface CommentEntry {
  readonly reading: CommentReading
  readonly decision: Decision
}

/** A comment, where it starts in its file, and what it must give. */
export interface BuiltComment {
  readonly text: string
  readonly offset: number
  readonly entries: ReadonlyArray<CommentEntry>
}

/** A fence as the plan writes it, and the block that it is in. */
interface Placed {
  readonly kind: FenceKind
  readonly offset: number
  readonly words: ReadonlyArray<PageText>
  readonly hidden: ReadonlyArray<number>
  readonly isInExample: boolean
  readonly title: Option.Option<string>
}

const fenceKinds = [
  "plain",
  "noRun",
  "named",
  "javascript",
  "unknown",
  "hiding",
] as const

type FenceKind = (typeof fenceKinds)[number]

/** The words of the opening line of each kind of fence. */
const openings = {
  plain: ["ts"],
  noRun: ["ts", FenceMode.enums.NoRun],
  named: ["ts", inSourceTestMarker, 'name="N"'],
  javascript: ["js"],
  unknown: ["ts", "bogus"],
  hiding: ["js"],
} satisfies Record<FenceKind, ReadonlyArray<string>>

/** Pieces of content lines. A tag inside a fence is not a tag. */
const pieces = ["a", "é", "😀", " ", "`", " @param", " @example "] as const

const tagLines = {
  example: "@example",
  titled: "@example T😀 i",
  remarks: "@remarks",
  param: "@param x",
} as const

/**
 * A content line: text, a blank line with the margin's blank, or a blank
 * line with only a star. The line before a star line ends with a lone CR,
 * and the star line ends with LF, so that removing the star leaves two line
 * endings that must not join into one CRLF.
 */
const ContentPart = Schema.Struct({
  blank: Schema.Literals(["none", "margin", "star"]),
  pieces: Schema.Array(Schema.Literals(pieces)),
})

const FencePlan = Schema.Struct({
  kind: Schema.Literals(fenceKinds),
  lines: Schema.Array(ContentPart),
})

/** A block: its tag line, and the fences after it. */
export const BlockPlan = Schema.Struct({
  tag: Schema.Literals(["example", "titled", "remarks", "param"]),
  fences: Schema.Array(FencePlan),
})

/** A block. See {@link BlockPlan}. */
export type BlockPlan = typeof BlockPlan.Type

/** The choices that make one comment. */
export const CommentPlan = Schema.Struct({
  margin: Schema.Literals([
    "star",
    "deepStar",
    "starAndSpace",
    "tight",
    "bare",
    "indented",
  ]),
  ending: Schema.Literals(["\n", "\r\n", "\r"]),
  hasSummary: Schema.Boolean,
  blocks: Schema.Array(BlockPlan),
})

/** The choices that make one comment. See {@link CommentPlan}. */
export type CommentPlan = typeof CommentPlan.Type

/** The text in the file before the comment. */
export const before = "const 😀 = 1\n"

/** What Snoot decides for a fence, by construction. */
const decide = (fence: Placed): Decision => {
  const { offset, title } = fence
  const language = Option.some(fence.words[0]?.text ?? "")
  const passOver: Decision = { _tag: "PassedOver", offset, language }
  const refuse = (
    problems: readonly [Problem, ...Array<Problem>],
    named: Option.Option<string>,
  ): Decision => ({ _tag: "Refused", offset, problems, title: named })
  const select = (example: Example, named = title): Decision => ({
    _tag: "Selected",
    offset,
    example,
    title: named,
  })
  const { HidesExample, UnknownWord } = ProblemKind.enums
  const [hidden] = fence.hidden
  if (fence.kind === "hiding" && hidden !== undefined) {
    const hides = { kind: HidesExample, offset: hidden }
    return refuse([hides], fence.isInExample ? title : Option.none())
  }
  if (!fence.isInExample || fence.kind === "javascript") return passOver
  if (fence.kind === "plain") return select({ _tag: "Ordinary" })
  if (fence.kind === "named") return select({ _tag: "Ordinary" }, nameTitle)
  if (fence.kind === "noRun") return select(noRun)
  const unknown = { kind: UnknownWord, offset: fence.words[1]?.offset ?? -1 }
  return refuse([unknown], title)
}

/** The margins whose Markdown puts a space before the marks of a fence. */
const unseenMargins: ReadonlyArray<string> = ["starAndSpace", "indented"]

/** The last content line of every fence. */
const lastLine = "last"

/** A piece with `@Word` in place of a block tag. */
const hiddenTags = (piece: string) => piece.replace(/@(param|example)/, "@Word")

const nameTitle = Option.some("N")
const noRun: Example = { _tag: "Moded", mode: FenceMode.enums.NoRun }

/**
 * Builds the comment that a plan describes, after the text `before` in its
 * file, and records every offset, title, content line and decision while it
 * writes them. Offsets are positions in the file.
 */
export const buildComment = (plan: CommentPlan): BuiltComment => {
  const margin = margins[plan.margin]
  let lineCount = endingCycle.indexOf(plan.ending)
  let lastEnding = ""
  const end = () => {
    lastEnding = endingCycle[lineCount++ % endingCycle.length] ?? "\n"
    return lastEnding
  }
  const offset = before.length
  let text = `/**${end()}`
  const here = () => offset + text.length
  const entries: Array<CommentEntry> = []
  if (plan.hasSummary) text += `${margin.before}Adds 😀 numbers.${end()}`
  for (const block of plan.blocks) {
    text += `${margin.before}${tagLines[block.tag]}${end()}`
    const isInExample = block.tag === "example" || block.tag === "titled"
    const title =
      block.tag === "titled" ? Option.some("T😀 i") : Option.none<string>()
    for (const planned of block.fences) {
      // TSDoc finds no fence of tildes, and none after an extra space, so it
      // sees a block tag in the code of such a fence. There, the code has
      // @Word in place of each block tag.
      const marks = planned.kind === "hiding" ? "~~~" : "```"
      const isSeen = marks === "```" && !unseenMargins.includes(plan.margin)
      const pieceOf = (piece: string) => (isSeen ? piece : hiddenTags(piece))
      text += margin.before
      const fenceOffset = here()
      text += marks
      const words = openings[planned.kind].map((word, index) => {
        text += index === 0 ? "" : " "
        const placed = { text: word, offset: here() }
        text += word
        return placed
      })
      text += end()
      const lines: Array<ContentLine> = planned.lines.map((line, index) => {
        const start = margin[marginParts[line.blank]]
        const isBlank = line.blank !== "none"
        const content = isBlank ? "" : `x${line.pieces.map(pieceOf).join("")}.`
        // An empty line after a lone CR must not end with LF, which would
        // make the two one CRLF in the file.
        const isJoined = `${start}${content}` === "" && lastEnding === "\r"
        const isBeforeStar = planned.lines[index + 1]?.blank === "star"
        const own = line.blank === "star" ? "\n" : end()
        const chosen = isBeforeStar ? "\r" : own
        const ending = isJoined && chosen !== "\r" ? "\r" : chosen
        lastEnding = ending
        text += start
        const placed = { text: content, offset: here(), spaces: 0 }
        text += `${content}${ending}`
        return placed
      })
      const hidden: Array<number> = []
      if (planned.kind === "hiding") {
        text += margin.before
        hidden.push(here())
        lines.push({ text: `${marks}ts`, offset: here(), spaces: 0 })
        text += `${marks}ts${end()}`
      }
      // TSDoc does not close a fence on the line after its opening line, so
      // each fence ends its content with this line.
      text += margin.content
      lines.push({ text: lastLine, offset: here(), spaces: 0 })
      text += `${lastLine}${end()}`
      text += `${margin.before}${marks}${end()}`
      const reading: CommentReading = {
        _tag: "CommentFence",
        reading: {
          _tag: "Fence",
          offset: fenceOffset,
          words,
          closing: { _tag: "Closed", lines, hiddenOpenings: hidden },
        },
        block: isInExample
          ? { _tag: "InExample", title }
          : { _tag: "OutsideExample" },
      }
      const kind = planned.kind
      const fence = { kind, offset: fenceOffset, words, hidden, title }
      const decision = decide({ ...fence, isInExample })
      entries.push({ reading, decision })
    }
  }
  text += plan.margin === "bare" || plan.margin === "indented" ? "*/" : " */"
  return { text, offset, entries }
}
