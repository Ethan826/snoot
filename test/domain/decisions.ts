import { Option } from "effect"
import type {
  Decision,
  Problem,
  ProblemKind,
} from "../../src/domain/decision.ts"
import type { FenceMode } from "../../src/domain/fence-mode.ts"
import type { FenceReading } from "../../src/domain/fence.ts"
import { fence, unclosed, word } from "./readings.ts"

/** The modes that need nothing beside them. */
type PlainMode = Exclude<FenceMode, typeof FenceMode.enums.Ignore>

/**
 * A fence at offset 0 whose words sit at offsets 10, 20, 30 and so on, so a
 * test can read each expected offset off the list of words. A closed fence
 * has the hidden opening lines that the test gives.
 */
export const opening = (
  words: ReadonlyArray<string>,
  isClosed = true,
  hiddenOpenings: ReadonlyArray<number> = [],
): FenceReading => {
  const placed = words.map((text, index) => word(text, 10 * (index + 1)))
  return isClosed ? fence(0, placed, [], hiddenOpenings) : unclosed(0, placed)
}

/** A problem at its offset. */
export const problem = (kind: ProblemKind, offset: number): Problem => ({
  kind,
  offset,
})

/** An ordinary example, with its title if it has one. */
export const ordinary = (title?: string): Decision => ({
  _tag: "Selected",
  offset: 0,
  example: { _tag: "Ordinary" },
  title: Option.fromUndefinedOr(title),
})

/** An example with a mode other than ignore. */
export const moded = (mode: PlainMode): Decision => ({
  _tag: "Selected",
  offset: 0,
  example: { _tag: "Moded", mode },
  title: Option.none(),
})

/** An ignored example with its reason. */
export const ignored = (reason: string): Decision => ({
  _tag: "Selected",
  offset: 0,
  example: { _tag: "Ignored", reason },
  title: Option.none(),
})

/** A closed fence that Snoot passes over. */
export const passedOver = (language: string | undefined): Decision => ({
  _tag: "PassedOver",
  offset: 0,
  language: Option.fromUndefinedOr(language),
})

/** A refusal, at offset 0 unless the test gives another. */
export const refused = (
  problems: readonly [Problem, ...ReadonlyArray<Problem>],
  title?: string,
  offset = 0,
): Decision => ({
  _tag: "Refused",
  offset,
  problems,
  title: Option.fromUndefinedOr(title),
})
