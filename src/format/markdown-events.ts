import { Array as Arr, Iterable, Option, String } from "effect"
import { parse, postprocess, preprocess } from "micromark"

/**
 * One event of micromark: whether a token starts or ends, the token, and
 * the context that can serialize it.
 */
export type MarkdownEvent = ReturnType<typeof postprocess>[number]

/** A token of micromark, with its type and its start and end points. */
export type MarkdownToken = MarkdownEvent[1]

/** A token and the events strictly between its start and its end. */
export interface Span {
  readonly token: MarkdownToken
  readonly inner: ReadonlyArray<MarkdownEvent>
}

/** An event, and the token of the span that it falls in. */
interface Owned {
  readonly event: MarkdownEvent
  readonly token: MarkdownToken
}

/** The invisible character U+FEFF that may start a page. */
const byteOrderMark = "\u{FEFF}"

/** Every event that micromark reports for a page, in the order of the page. */
export const markdownEvents = (page: string): ReadonlyArray<MarkdownEvent> => {
  const chunks = preprocess()(page, undefined, true)
  return postprocess(parse().document().write(chunks))
}

/**
 * What to add to each offset of micromark to get the offset in the page.
 * micromark drops a byte order mark at the start and does not count it.
 */
export const offsetShift = (page: string): number =>
  String.startsWith(page, byteOrderMark) ? 1 : 0

/** Whether the event starts a token of one of the types. */
export const entersOneOf =
  (types: ReadonlyArray<string>) =>
  ([kind, token]: MarkdownEvent): boolean =>
    kind === "enter" && Arr.contains(types, token.type)

/**
 * Whether the event starts a line ending. Inside inline code, micromark
 * calls a line ending at the start or the end of the code `codeTextPadding`,
 * the type it also gives a single space there, so that token counts only
 * when it reaches the next line.
 */
export const startsLineBreak = (event: MarkdownEvent): boolean =>
  entersOneOf(["lineEnding"])(event)
  || (entersOneOf(["codeTextPadding"])(event) && spansLines(event[1]))

/**
 * Each token of one of the types, with the events inside it. The tokens of
 * these types must not nest, as paragraphs and fenced code do not. One pass
 * marks each event with the token it falls in, and one more groups them, so
 * the work grows with the number of events and not with the number of
 * tokens. `Array.groupWith` would copy the rest of the events for each
 * group, and `Iterable.groupWith` does not.
 */
export const spansOf = (
  events: ReadonlyArray<MarkdownEvent>,
  types: ReadonlyArray<string>,
): ReadonlyArray<Span> => {
  const isStart = entersOneOf(types)
  const mark = (open: Option.Option<MarkdownToken>, event: MarkdownEvent) => {
    const next = nextOpen(isStart, open, event)
    const owner = Option.orElse(open, () => next)
    return [next, Option.map(owner, (token) => ({ event, token }))] as const
  }
  const [, marked] = Arr.mapAccum(events, Option.none<MarkdownToken>(), mark)
  const groups = Iterable.groupWith(Arr.getSomes(marked), sameOwner)
  return Arr.map(Arr.fromIterable(groups), spanOf)
}

const spansLines = (token: MarkdownToken): boolean =>
  token.end.line > token.start.line

/** The token whose span the next event falls in, if any. */
const nextOpen = (
  isStart: (event: MarkdownEvent) => boolean,
  open: Option.Option<MarkdownToken>,
  event: MarkdownEvent,
): Option.Option<MarkdownToken> =>
  Option.match(open, {
    onNone: () => (isStart(event) ? Option.some(event[1]) : open),
    onSome: (token) => (isOwnEnd(token, event) ? Option.none() : open),
  })

const isOwnEnd = (token: MarkdownToken, [kind, other]: MarkdownEvent) =>
  kind === "exit" && other === token

const sameOwner = (one: Owned, other: Owned): boolean =>
  one.token === other.token

/** The events of one token, without its own start and end. */
const spanOf = (owned: Arr.NonEmptyReadonlyArray<Owned>): Span => {
  const { token } = Arr.headNonEmpty(owned)
  const isInner = ({ event }: Owned) => event[1] !== token
  return { token, inner: Arr.map(Arr.filter(owned, isInner), eventOf) }
}

const eventOf = ({ event }: Owned): MarkdownEvent => event
