import {
  Array as Arr,
  HashSet,
  Number,
  Option,
  Order,
  pipe,
  Record,
} from "effect"
import type { Problem } from "../domain/decision.ts"
import { ProblemKind } from "../domain/decision.ts"
import { FenceMode } from "../domain/fence-mode.ts"
import type { Fence, Offset } from "../domain/fence.ts"
import { isClosed } from "../domain/fence.ts"
import { isBlank, OpeningWord } from "./opening-words.ts"

const {
  UnknownWord,
  RepeatedWord,
  SeveralModes,
  MarkerWithMode,
  MissingReason,
  ReasonWithoutIgnore,
  EmptyName,
  NameWithoutMarker,
  NeverClosed,
} = ProblemKind.enums

/**
 * What the words before a word hold: the {@link sameness} of each, and
 * whether one of them is a mode.
 */
interface Seen {
  readonly keys: HashSet.HashSet<string>
  readonly hasMode: boolean
}

/** The kinds in the order of the table: the order for a shared offset. */
const kinds: ReadonlyArray<ProblemKind> = Record.values(ProblemKind.enums)

/** What comes before the first word. */
const nothingSeen: Seen = { keys: HashSet.empty(), hasMode: false }

/** Problems by offset, and by the order of the kinds at one offset. */
export const problemOrder: Order.Order<Problem> = Order.combine(
  Order.mapInput(Order.Number, (problem: Problem) => problem.offset),
  Order.mapInput(Order.Number, (problem: Problem) =>
    Arr.findFirstIndex(kinds, (kind) => kind === problem.kind).pipe(
      Option.getOrElse(() => Arr.length(kinds)),
    ),
  ),
)

/** Builds a problem. */
export const problemAt = (kind: ProblemKind, offset: Offset): Problem => ({
  kind,
  offset,
})

/**
 * Every problem of the words after the language of a TypeScript fence, and of
 * a fence that nobody closed, in the order of {@link problemOrder}.
 */
export const openingProblems = (
  fence: Fence,
  words: ReadonlyArray<OpeningWord>,
): ReadonlyArray<Problem> => {
  const [, perWord] = Arr.mapAccum(words, nothingSeen, wordProblems)
  const perLine = Arr.getSomes([
    markerWithMode(words),
    missingReason(words),
    reasonWithoutIgnore(words),
    emptyName(words),
    nameWithoutMarker(words),
    neverClosed(fence),
  ])
  return Arr.sort(Arr.appendAll(Arr.flatten(perWord), perLine), problemOrder)
}

/** The first `ignore` of the line. */
export const firstIgnore = (words: ReadonlyArray<OpeningWord>) =>
  Arr.findFirst(words, isIgnore)

/** The value of the first reason, unless it is blank. */
export const goodReason = (
  words: ReadonlyArray<OpeningWord>,
): Option.Option<string> =>
  pipe(
    Arr.findFirst(words, OpeningWord.$is("Reason")),
    Option.map((reason) => reason.value),
    Option.filter((value) => !isBlank(value)),
  )

const isIgnore = (word: OpeningWord) =>
  OpeningWord.$is("Mode")(word) && word.mode === FenceMode.enums.Ignore

/**
 * What makes two words the same: the same mode word, or both the marker, or
 * both a reason, or both a name, whatever their values.
 */
const sameness = (word: OpeningWord): Option.Option<string> =>
  OpeningWord.$match(word, {
    Mode: ({ mode }) => Option.some(`mode ${mode}`),
    Marker: () => Option.some("marker"),
    Reason: () => Option.some("reason"),
    Name: () => Option.some("name"),
    Unknown: () => Option.none(),
  })

/**
 * The problems of one word, given what the words before it hold, and what
 * the words up to this one hold. One pass over the words carries this, so
 * the work does not grow with the square of their number.
 */
const wordProblems = (
  seen: Seen,
  word: OpeningWord,
): readonly [Seen, ReadonlyArray<Problem>] => {
  const key = sameness(word)
  const isKnown = (known: string) => HashSet.has(seen.keys, known)
  const isRepeated = Option.exists(key, isKnown)
  const isMode = OpeningWord.$is("Mode")(word)
  const isLaterMode = isMode && seen.hasMode && !isRepeated
  const next: Seen = {
    keys: Option.match(key, {
      onNone: () => seen.keys,
      onSome: (known) => HashSet.add(seen.keys, known),
    }),
    hasMode: seen.hasMode || isMode,
  }
  const problems = Arr.getSomes([
    problemIf(OpeningWord.$is("Unknown")(word), UnknownWord, word.offset),
    problemIf(isRepeated, RepeatedWord, word.offset),
    problemIf(isLaterMode, SeveralModes, word.offset),
  ])
  return [next, problems]
}

const problemIf = (
  condition: boolean,
  kind: ProblemKind,
  offset: Offset,
): Option.Option<Problem> =>
  condition ? Option.some(problemAt(kind, offset)) : Option.none()

/**
 * One problem, at the first marker or the first mode, whichever is later. The
 * words of a fence are in the order of the page, so the later one is the one
 * with the larger offset. For words in another order, which reading a page
 * never gives, the result is still a value.
 */
const markerWithMode = (words: ReadonlyArray<OpeningWord>) =>
  Option.zipWith(
    Arr.findFirst(words, OpeningWord.$is("Marker")),
    Arr.findFirst(words, OpeningWord.$is("Mode")),
    (marker, mode) =>
      problemAt(MarkerWithMode, Number.max(marker.offset, mode.offset)),
  )

const missingReason = (words: ReadonlyArray<OpeningWord>) =>
  pipe(
    firstIgnore(words),
    Option.filter(() => Option.isNone(goodReason(words))),
    Option.map((ignore) => problemAt(MissingReason, ignore.offset)),
  )

const reasonWithoutIgnore = (words: ReadonlyArray<OpeningWord>) =>
  pipe(
    Arr.findFirst(words, OpeningWord.$is("Reason")),
    Option.filter(() => Option.isNone(firstIgnore(words))),
    Option.map((reason) => problemAt(ReasonWithoutIgnore, reason.offset)),
  )

const emptyName = (words: ReadonlyArray<OpeningWord>) =>
  pipe(
    Arr.findFirst(words, OpeningWord.$is("Name")),
    Option.filter((name) => isBlank(name.value)),
    Option.map((name) => problemAt(EmptyName, name.offset)),
  )

const nameWithoutMarker = (words: ReadonlyArray<OpeningWord>) =>
  pipe(
    Arr.findFirst(words, OpeningWord.$is("Name")),
    Option.filter(() => !Arr.some(words, OpeningWord.$is("Marker"))),
    Option.map((name) => problemAt(NameWithoutMarker, name.offset)),
  )

const neverClosed = (fence: Fence) =>
  problemIf(!isClosed(fence), NeverClosed, fence.offset)
