import { Array as Arr, Data, Option, pipe, Schema, String } from "effect"
import { inSourceTestMarker } from "../domain/fence-marker.ts"
import { FenceMode } from "../domain/fence-mode.ts"
import type { Offset, PageText } from "../domain/fence.ts"

/** A word after the language of a TypeScript fence, read for its meaning. */
export type OpeningWord = Data.TaggedEnum<{
  Mode: { readonly mode: FenceMode; readonly offset: Offset }
  Marker: { readonly offset: Offset }
  Reason: { readonly value: string; readonly offset: Offset }
  Name: { readonly value: string; readonly offset: Offset }
  Unknown: { readonly offset: Offset }
}>

/** Constructors and guards for {@link OpeningWord}. */
export const OpeningWord = Data.taggedEnum<OpeningWord>()

/** `reason="..."`, where the value has no double quote. */
const reasonPattern = /^reason="([^"]*)"$/

/** `name="..."`, where the value has no double quote. */
const namePattern = /^name="([^"]*)"$/

/** A value that is empty or has only spaces and tabs. */
const blankPattern = /^[ \t]*$/

const decodeMode = Schema.decodeUnknownOption(FenceMode)

/** Whether a value is empty or has only spaces and tabs. */
export const isBlank = (value: string): boolean => blankPattern.test(value)

/** The value of the first name that is not blank, which names an example. */
export const firstGoodName = (
  words: ReadonlyArray<OpeningWord>,
): Option.Option<string> =>
  pipe(
    Arr.filter(words, OpeningWord.$is("Name")),
    Arr.findFirst((name) => !isBlank(name.value)),
    Option.map((name) => name.value),
  )

/**
 * Reads one word for its meaning: a mode, the marker, a reason, a name, or a
 * word that has none of these forms. `reason="a"name="b"` is one unknown word.
 */
export const classifyWord = ({ text, offset }: PageText): OpeningWord => {
  const modeOf = (mode: FenceMode) => OpeningWord.Mode({ mode, offset })
  const reasonOf = (value: string) => OpeningWord.Reason({ value, offset })
  const nameOf = (value: string) => OpeningWord.Name({ value, offset })
  const isMarker = text === inSourceTestMarker
  const markerOf = () =>
    Option.liftPredicate(OpeningWord.Marker({ offset }), () => isMarker)
  return pipe(
    decodeMode(text),
    Option.map(modeOf),
    Option.orElse(markerOf),
    Option.orElse(() => Option.map(quotedValue(reasonPattern, text), reasonOf)),
    Option.orElse(() => Option.map(quotedValue(namePattern, text), nameOf)),
    Option.getOrElse(() => OpeningWord.Unknown({ offset })),
  )
}

/** The value between the quotes, if the text has the form of the pattern. */
const quotedValue = (pattern: RegExp, text: string): Option.Option<string> =>
  pipe(
    String.match(text, pattern),
    Option.flatMap((found) => Arr.get(found, 1)),
  )
