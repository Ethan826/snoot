import { Array as Arr, Match, Option, pipe, Result, Schema } from "effect"
import type { Decision, Example, Problem } from "../domain/decision.ts"
import { Moded, ProblemKind } from "../domain/decision.ts"
import type { FailedOpening, Fence, PageText } from "../domain/fence.ts"
import { isClosed } from "../domain/fence.ts"
import { FenceLanguage } from "../domain/fence-language.ts"
import type { FenceMode } from "../domain/fence-mode.ts"
import { goodReason, openingProblems, problemAt } from "./opening-problems.ts"
import { classifyWord, isBlank, OpeningWord } from "./opening-words.ts"

const isPlainMode = Schema.is(Moded.fields.mode)
const isSelectedLanguage = Schema.is(FenceLanguage)

/**
 * Decides what Snoot does with a fence or a failed opening.
 *
 * Snoot selects a fence whose language is `ts` or `typescript`, when its
 * other words and its closing line are acceptable. It passes over every other
 * language, and a fence with none, without reading the other words. It
 * refuses a failed opening, and a TypeScript fence with problems, and lists
 * every problem at once so that an author can fix them together.
 *
 * It returns a decision for every value that the schemas `Fence` and
 * `FailedOpening` accept. An array with an empty slot, such as
 * `new Array<PageText>(1)`, is not one of those values, because the schema
 * refuses `undefined` where it expects a `PageText`. TypeScript's types
 * cannot rule such an array out, so a caller that builds a fence itself
 * must decode it with the schema first.
 */
export const decideFence = (reading: Fence | FailedOpening): Decision =>
  Match.valueTags(reading, {
    Fence: decideOpening,
    FailedOpening: refuseFailed,
  })

const refuseFailed = ({ offset }: FailedOpening): Decision => ({
  _tag: "Refused",
  offset,
  problems: [problemAt(ProblemKind.enums.NotOpened, offset)],
  title: Option.none(),
})

const decideOpening = (fence: Fence): Decision =>
  Arr.match(fence.words, {
    onEmpty: () => passOver(fence, Option.none()),
    onNonEmpty: (words) => byLanguage(fence, words),
  })

/** The first word is the language. Snoot reads the others only for its own. */
const byLanguage = (
  fence: Fence,
  words: Arr.NonEmptyReadonlyArray<PageText>,
): Decision => {
  const language = Arr.headNonEmpty(words).text
  return isSelectedLanguage(language)
    ? judge(fence, Arr.map(Arr.tailNonEmpty(words), classifyWord))
    : passOver(fence, Option.some(language))
}

const passOver = (fence: Fence, language: Option.Option<string>): Decision => ({
  _tag: "PassedOver",
  offset: fence.offset,
  language,
  isClosed: isClosed(fence),
})

/**
 * Selects a TypeScript fence that has no problem, and refuses one that has.
 * An `ignore` with no good reason is always a problem, so the refusal in
 * `onFailure` gives the same answer as the list of problems would.
 */
const judge = (fence: Fence, words: ReadonlyArray<OpeningWord>): Decision => {
  const refuse = (problems: Arr.NonEmptyReadonlyArray<Problem>) =>
    refused(fence, problems, words)
  const select = (example: Example): Decision => ({
    _tag: "Selected",
    offset: fence.offset,
    example,
  })
  const selectOrRefuse = () =>
    Result.match(exampleOf(words), {
      onSuccess: select,
      onFailure: (problem) => refuse([problem]),
    })
  return Arr.match(openingProblems(fence, words), {
    onEmpty: selectOrRefuse,
    onNonEmpty: refuse,
  })
}

/** The title of a refusal is the first name that is not blank. */
const refused = (
  { offset }: Fence,
  problems: Arr.NonEmptyReadonlyArray<Problem>,
  words: ReadonlyArray<OpeningWord>,
): Decision => ({
  _tag: "Refused",
  offset,
  problems,
  title: firstGoodName(words),
})

const firstGoodName = (words: ReadonlyArray<OpeningWord>) =>
  pipe(
    Arr.filter(words, OpeningWord.$is("Name")),
    Arr.findFirst((name) => !isBlank(name.value)),
    Option.map((name) => name.value),
  )

/** What the first mode asks for, or an ordinary example if there is none. */
const exampleOf = (
  words: ReadonlyArray<OpeningWord>,
): Result.Result<Example, Problem> =>
  Option.match(Arr.findFirst(words, OpeningWord.$is("Mode")), {
    onNone: () => Result.succeed(ordinaryExample(words)),
    onSome: ({ mode, offset }) => modeExample(mode, offset, words),
  })

const ordinaryExample = (words: ReadonlyArray<OpeningWord>): Example => ({
  _tag: "Ordinary",
  title: pipe(
    Arr.findFirst(words, OpeningWord.$is("Name")),
    Option.map((name) => name.value),
  ),
})

const modeExample = (
  mode: FenceMode,
  offset: number,
  words: ReadonlyArray<OpeningWord>,
): Result.Result<Example, Problem> => {
  const missing = () => problemAt(ProblemKind.enums.MissingReason, offset)
  const ignored = (reason: string): Example => ({ _tag: "Ignored", reason })
  return isPlainMode(mode)
    ? Result.succeed({ _tag: "Moded", mode })
    : Result.fromOption(Option.map(goodReason(words), ignored), missing)
}
