import { Array as Arr, identity, Match, Option, Schema } from "effect"
import type { CommentFence, CommentReading } from "../domain/comment-reading.ts"
import type { Decision, Problem } from "../domain/decision.ts"
import { ProblemKind } from "../domain/decision.ts"
import type { FailedOpening, Fence, PageText } from "../domain/fence.ts"
import { FenceLanguage } from "../domain/fence-language.ts"
import { closingProblems } from "./closing-problems.ts"
import { decideFence } from "./decide-fence.ts"
import { problemOrder } from "./opening-problems.ts"
import { classifyWord, firstGoodName } from "./opening-words.ts"

/** The decisions that can have a title. */
type Titled = Extract<Decision, { readonly title: Option.Option<string> }>

const isSelectedLanguage = Schema.is(FenceLanguage)

/**
 * Decides what Snoot does with one result of reading a documentation
 * comment. Snoot checks only the TypeScript fences of an `@example` block.
 *
 * In an example, a fence or a failed opening gets the decision that a
 * Markdown page would give it. A selected or refused one then takes the title
 * of the example if its opening line has no name that is not blank.
 *
 * Outside an example, Snoot does not read the opening line. It passes over a
 * closed fence in any language. It refuses a fence that nobody closed, with
 * `NeverClosed` only, and a closed fence that hides opening lines of
 * TypeScript fences, with one `HidesExample` for each. Such a refusal has a
 * title only if the fence is a TypeScript fence with a name that is not
 * blank. A failed opening is refused anywhere.
 *
 * An opening line on the line of `@example` is refused with `NotOpened`, and
 * has no title, since the text after the tag is that line and not a title.
 *
 * A line that starts with `@example` where TSDoc sees no tag is refused with
 * `TagNotSeen`, and has no title, since the example it starts is lost.
 */
export const decideCommentFence = (reading: CommentReading): Decision =>
  Match.valueTags(reading, {
    OpeningOnTagLine: ({ offset }) =>
      decideFence({ _tag: "FailedOpening", offset }),
    CommentFence: decideInBlock,
    TagNotSeen: refuseUnseen,
  })

/** Refuses an `@example` that TSDoc does not see, with no title. */
const refuseUnseen = ({ offset }: { readonly offset: number }): Decision => ({
  _tag: "Refused",
  offset,
  problems: [{ kind: ProblemKind.enums.TagNotSeen, offset }],
  title: Option.none(),
})

const decideInBlock = ({ reading, block }: CommentFence): Decision => {
  const inExample = ({ title }: { readonly title: Option.Option<string> }) =>
    withTitle(decideFence(reading), title)
  return Match.valueTags(block, {
    InExample: inExample,
    OutsideExample: () => decideOutside(reading),
  })
}

/** Gives the title of the example to a decision whose line has no name. */
const withTitle = (
  decision: Decision,
  title: Option.Option<string>,
): Decision => {
  const titled = (named: Titled): Decision => ({
    ...named,
    title: Option.orElse(named.title, () => title),
  })
  return Match.valueTags(decision, {
    Selected: titled,
    Refused: titled,
    PassedOver: identity,
  })
}

const decideOutside = (reading: Fence | FailedOpening): Decision =>
  Match.valueTags(reading, {
    FailedOpening: decideFence,
    Fence: decideOutsideFence,
  })

/** Passes over a fence outside an example unless its closing has a problem. */
const decideOutsideFence = (fence: Fence): Decision => {
  const refuse = (problems: Arr.NonEmptyReadonlyArray<Problem>): Decision => ({
    _tag: "Refused",
    offset: fence.offset,
    problems,
    title: typescriptName(fence.words),
  })
  const passOver = (): Decision => ({
    _tag: "PassedOver",
    offset: fence.offset,
    language: Option.map(Arr.head(fence.words), (word) => word.text),
  })
  return Arr.match(Arr.sort(closingProblems(fence), problemOrder), {
    onEmpty: passOver,
    onNonEmpty: refuse,
  })
}

/** The first good name of a TypeScript fence. Other languages have none. */
const typescriptName = (
  words: ReadonlyArray<PageText>,
): Option.Option<string> => {
  const nameOf = (opening: Arr.NonEmptyReadonlyArray<PageText>) =>
    isSelectedLanguage(Arr.headNonEmpty(opening).text)
      ? firstGoodName(Arr.map(Arr.tailNonEmpty(opening), classifyWord))
      : Option.none()
  return Arr.match(words, { onEmpty: Option.none, onNonEmpty: nameOf })
}
