import { Schema } from "effect"
import { Offset } from "./fence.ts"
import { FenceMode } from "./fence-mode.ts"

/**
 * What can be wrong with the opening of a fence. The order of the members is
 * the order of a refusal's problems that share an offset.
 */
export const ProblemKind = Schema.Enum({
  UnknownWord: "UnknownWord",
  RepeatedWord: "RepeatedWord",
  SeveralModes: "SeveralModes",
  MarkerWithMode: "MarkerWithMode",
  MissingReason: "MissingReason",
  ReasonWithoutIgnore: "ReasonWithoutIgnore",
  EmptyName: "EmptyName",
  NameWithoutMarker: "NameWithoutMarker",
  NeverClosed: "NeverClosed",
  HidesExample: "HidesExample",
  NotOpened: "NotOpened",
  TagNotSeen: "TagNotSeen",
})

/** One of the {@link ProblemKind} members. */
export type ProblemKind = typeof ProblemKind.Type

/** A problem and the offset of the word, or the fence, that has it. */
export const Problem = Schema.Struct({ kind: ProblemKind, offset: Offset })

/** A problem of an opening line. See {@link Problem}. */
export type Problem = typeof Problem.Type

/** The modes that need nothing beside them. */
const plainModes = [
  FenceMode.enums.NoRun,
  FenceMode.enums.CompileFail,
  FenceMode.enums.ShouldThrow,
] as const

/** An example with no mode. */
export const Ordinary = Schema.TaggedStruct("Ordinary", {})

/** An example with a mode other than ignore. */
export const Moded = Schema.TaggedStruct("Moded", {
  mode: Schema.Literals(plainModes),
})

/** An example that Snoot leaves alone, with the author's reason. */
export const Ignored = Schema.TaggedStruct("Ignored", {
  reason: Schema.String,
})

/** What a selected fence asks Snoot to do with its example. */
export const Example = Schema.Union([Ordinary, Moded, Ignored])

/** What a selected fence asks for. See {@link Example}. */
export type Example = typeof Example.Type

/**
 * Snoot checks this fence as the example describes. The title, if there is
 * one, lets a report name the example. On a Markdown page it comes from a
 * name beside the marker. In a documentation comment it can also come from
 * the text after the tag of the example.
 */
export const Selected = Schema.TaggedStruct("Selected", {
  offset: Offset,
  example: Example,
  title: Schema.Option(Schema.String),
})

/**
 * A closed fence that Snoot does not check, and that hides no example: on a
 * Markdown page, a fence in another language or with none; in a
 * documentation comment, also a TypeScript fence outside an example.
 */
export const PassedOver = Schema.TaggedStruct("PassedOver", {
  offset: Offset,
  language: Schema.Option(Schema.String),
})

/**
 * A fence or an opening that Snoot cannot accept. The problems are in the
 * order of their offsets. The title, if there is one, lets a report name the
 * example.
 */
export const Refused = Schema.TaggedStruct("Refused", {
  offset: Offset,
  problems: Schema.NonEmptyArray(Problem),
  title: Schema.Option(Schema.String),
})

/** What Snoot does with one fence or failed opening. */
export const Decision = Schema.Union([Selected, PassedOver, Refused])

/** A decision. See {@link Decision}. */
export type Decision = typeof Decision.Type
