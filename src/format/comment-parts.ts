import { Array as Arr, Number, Option, String } from "effect"
import type { Fence, FenceReading } from "../domain/fence.ts"
import type { Grown, Horizon } from "./comment-horizon.ts"
import { grow, isOpenAt, readSpan } from "./comment-horizon.ts"
import type { Comment } from "./comment-probe.ts"
import {
  blockingFence,
  holdsAt,
  isHidden,
  mayCloseAt,
  probeOf,
} from "./comment-probe.ts"
import type { Tag } from "./comment-tags.ts"

/**
 * A part of the Markdown of a comment, from `start` up to `end`, and what
 * `readFences` found in it, with offsets in the Markdown of the comment. A
 * part starts at the `@` of its tag, or at the start of the comment for the
 * first part, which has no tag.
 */
export interface Part {
  readonly start: number
  readonly end: number
  readonly tag: Option.Option<Tag>
  readonly readings: ReadonlyArray<FenceReading>
}

/**
 * A longer reading of the part, and the same span read with the line of each
 * tag that follows a closing line blanked from the tag on. The probe is made
 * while the reading grows, if the fence is still open in the reading, or
 * else once a tag needs it. See `probeOf` in `comment-probe.ts`.
 */
type Lookahead = Grown

/** The part that is still open, and the part that the last tag ended. */
interface Scan {
  readonly start: number
  readonly tag: Option.Option<Tag>
  readonly lookahead: Option.Option<Lookahead>
  readonly ended: Option.Option<Part>
}

/** A reading that is read again is at least twice as long. */
const growth = 2

/**
 * Splits the Markdown of a comment into parts at the block tags that count.
 *
 * A tag does not count if it is in inline code, or in an HTML comment that
 * starts in its part and ends later in the comment. It does not count if the
 * text of its line before it is a prefix of spaces, tabs, and the markers of
 * quotes and lists, then three or more backticks, then text with no
 * backtick, and a backtick follows it on its line, as in "```` @param `x`".
 * That is decided from the line alone, in a fence or out of one. Nor does it
 * count if
 * `readFences`, given the text from the start of its part up to the tag,
 * finds a fence that nobody closed. That fence holds the tag, or the tag is
 * on its opening line, or it is a fence that nobody closed in a quote or list
 * that has ended, after which no tag counts.
 *
 * When a tag is inside a fence, the text read for it grows to twice its
 * length, and again, until the fence is closed in the reading or in its
 * probe, or the comment ends. The probe closes the fence at a closing line
 * with a tag after it, which the reading does not. A later tag that the
 * longer reading already covers is decided from that reading and its probe,
 * so the number of characters read grows with the length of the comment.
 * Each tag gives the part that it ends, if any, and the parts are gathered
 * once at the end, so a new part does not copy the parts before it.
 */
export const splitParts = (
  text: string,
  tags: ReadonlyArray<Tag>,
): ReadonlyArray<Part> => {
  const comment: Comment = {
    text,
    tags,
    starts: Arr.map(tags, (tag) => tag.start),
  }
  const first: Scan = {
    start: 0,
    tag: Option.none(),
    lookahead: Option.none(),
    ended: Option.none(),
  }
  const [last, ended] = Arr.mapAccum(tags, first, (scan, tag) => {
    const next = step(comment, { ...scan, ended: Option.none() }, tag)
    return [next, next.ended]
  })
  return Arr.append(Arr.getSomes(ended), finalPart(text, last))
}

const step = (comment: Comment, scan: Scan, tag: Tag): Scan =>
  isHidden(scan.start, tag) ? scan : checkFences(comment, scan, tag)

/** Decides from a reading that covers the tag, or reads up to the tag. */
const checkFences = (comment: Comment, scan: Scan, tag: Tag): Scan => {
  const covers = (lookahead: Lookahead) => lookahead.horizon.end >= tag.start
  return Option.match(Option.filter(scan.lookahead, covers), {
    onNone: () => readToTag(comment, scan, tag),
    onSome: (lookahead) => byHorizon(comment, scan, lookahead, tag),
  })
}

/**
 * Decides from a longer reading of the part. If none of its fences holds the
 * tag, the tag is read up to, to give the reading of its part. A fence that
 * holds the tag could close on the tag's line only if the text up to the tag
 * there is a closing line. Only then does the probe say whether it closes.
 */
const byHorizon = (
  comment: Comment,
  scan: Scan,
  lookahead: Lookahead,
  tag: Tag,
): Scan => {
  const holding = (fence: Fence) =>
    fence.offset < tag.lineStart && tag.followsClosing
      ? byProbe(comment, scan, lookahead, fence, tag)
      : passFence(comment, scan, tag, fence)
  return Option.match(blockingFence(lookahead.horizon, tag), {
    onNone: () => readToTag(comment, scan, tag),
    onSome: holding,
  })
}

/**
 * The tag follows a closing line, inside a fence that starts on an earlier
 * line. The probe of the longer reading says whether that line closes the
 * fence, and only then is the text read up to the tag. The probe is kept
 * until the longer reading changes, so it is read once for each.
 */
const byProbe = (
  comment: Comment,
  scan: Scan,
  lookahead: Lookahead,
  fence: Fence,
  tag: Tag,
): Scan => {
  const { horizon } = lookahead
  const probe = Option.getOrElse(lookahead.probe, () =>
    probeOf(comment, scan.start, horizon),
  )
  const kept = { horizon, probe: Option.some(probe) }
  const probed: Scan = { ...scan, lookahead: Option.some(kept) }
  return mayCloseAt(probe, fence, tag)
    ? readToTag(comment, probed, tag)
    : passFence(comment, probed, tag, fence)
}

/** Reads the text of the part up to the tag, as the rule defines it. */
const readToTag = (comment: Comment, scan: Scan, tag: Tag): Scan => {
  const reading = readSpan(comment.text, scan.start, tag.start)
  return Option.match(reading.firstUnclosed, {
    onNone: () => accept(scan, tag, reading.readings),
    onSome: (fence) => passFence(comment, scan, tag, fence),
  })
}

/** The tag counts: its part ends, and a new one starts at the tag. */
const accept = (
  scan: Scan,
  tag: Tag,
  readings: ReadonlyArray<FenceReading>,
): Scan => {
  const { start } = scan
  const part: Part = { start, end: tag.start, tag: scan.tag, readings }
  return {
    start: tag.start,
    tag: Option.some(tag),
    lookahead: Option.none(),
    ended: Option.some(part),
  }
}

/**
 * The tag is inside a fence, and does not count. A longer reading that
 * covers the tag already answers for the later tags if it shows the fence
 * closed, or reaches the end of the comment, or if its probe shows the tag
 * inside the fence and the fence closed after it. Then the text is read no
 * further. Otherwise the part is read on, until the fence is closed.
 */
const passFence = (
  comment: Comment,
  scan: Scan,
  tag: Tag,
  fence: Fence,
): Scan => {
  const isAtEnd = (horizon: Horizon) =>
    horizon.end >= String.length(comment.text)
  const isClosedIn = (horizon: Horizon) => !isOpenAt(horizon, fence.offset)
  const isHeldIn = (probe: Horizon) => holdsAt(probe, fence, tag)
  const isEnough = ({ horizon, probe }: Lookahead) =>
    horizon.end >= tag.start
    && (isClosedIn(horizon)
      || isAtEnd(horizon)
      || Option.exists(probe, isHeldIn))
  const isKnown = Option.exists(scan.lookahead, isEnough)
  return isKnown ? scan : withLongerReading(comment, scan, tag.start, fence)
}

/**
 * Reads at least twice as far as before, until the fence is closed in the
 * reading or in its probe, and keeps the probe with the reading.
 */
const withLongerReading = (
  comment: Comment,
  scan: Scan,
  reached: number,
  fence: Fence,
): Scan => {
  const before = Option.match(scan.lookahead, {
    onNone: () => 0,
    onSome: ({ horizon }) => horizon.end - scan.start,
  })
  const length = Number.max(Number.max(reached - scan.start, before), 1)
  const probe = (span: Horizon) => probeOf(comment, scan.start, span)
  const { text } = comment
  const lookahead = grow(text, scan.start, growth * length, fence.offset, probe)
  return { ...scan, lookahead: Option.some(lookahead) }
}

/** The last part runs to the end of the comment. */
const finalPart = (text: string, scan: Scan): Part => {
  const end = String.length(text)
  const isWhole = ({ horizon }: Lookahead) => horizon.end >= end
  const readings = Option.match(Option.filter(scan.lookahead, isWhole), {
    onNone: () => readSpan(text, scan.start, end).readings,
    onSome: ({ horizon }) => horizon.readings,
  })
  return { start: scan.start, end, tag: scan.tag, readings }
}
