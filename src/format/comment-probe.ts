import { Array as Arr, Number, Option } from "effect"
import type { Fence } from "../domain/fence.ts"
import type { Blank, Horizon } from "./comment-horizon.ts"
import {
  fenceAt,
  lastFenceBefore,
  lastInside,
  readBlanked,
} from "./comment-horizon.ts"
import type { Tag } from "./comment-tags.ts"
import { countBefore } from "./sorted-positions.ts"

/** The Markdown of a comment, its tags, and the start of each tag. */
export interface Comment {
  readonly text: string
  readonly tags: ReadonlyArray<Tag>
  readonly starts: ReadonlyArray<number>
}

/**
 * Whether the tag is in inline code, or after backticks that open no fence,
 * or in an HTML comment that starts in the part that starts at `partStart`
 * and ends later in the comment. A tag is after backticks that open no fence
 * if the text of its line before it is a prefix, three or more backticks,
 * and text with no backtick, and a backtick follows it on its line. That is
 * decided from the line alone, wherever the line is.
 */
export const isHidden = (partStart: number, tag: Tag): boolean => {
  const isInPart = (open: number) => open >= partStart
  const isInComment =
    Option.exists(tag.openComment, isInPart) && tag.hasCommentEnd
  return tag.isInInlineCode || tag.followsTicks || isInComment
}

/**
 * The fence of a longer reading that holds the tag: one that starts before
 * the tag and that nobody closed, or the last fence before the tag if its
 * last inside line is on the line before the tag or later. Fences do not
 * overlap, so no earlier closed fence can reach the tag.
 */
export const blockingFence = (
  horizon: Horizon,
  tag: Tag,
): Option.Option<Fence> => {
  const startsBefore = (fence: Fence) => fence.offset < tag.start
  const reaches = (inside: number) => inside >= tag.previousLineStart
  const isOpen = (fence: Fence) => Option.exists(lastInside(fence), reaches)
  const unclosed = Option.filter(horizon.firstUnclosed, startsBefore)
  const last = () => Option.filter(lastFenceBefore(horizon, tag.start), isOpen)
  return Option.orElse(unclosed, last)
}

/**
 * The longer reading of the part that starts at `partStart`, again, with the
 * line of each tag that follows a closing line, inside a fence that starts
 * on an earlier line, blanked from the tag on.
 *
 * Spaces after a closing line keep it one, so each such line closes its
 * fence in the probe exactly when the text up to its tag closes it. A line
 * inside a fence that does not close it is a content line either way, so
 * the probe reads as the comment does up to the first line that closes a
 * fence. Reading up to the tag of that line ends the part there, so one
 * probe decides every such tag that the longer reading covers. After a
 * fence that nobody closed in a quote or list that has ended, the probe can
 * differ from the comment, but that fence stays unclosed in both, and no
 * later tag of the part counts.
 *
 * With no line to blank, the probe is the longer reading itself, and nothing
 * is read again.
 */
export const probeOf = (
  comment: Comment,
  partStart: number,
  horizon: Horizon,
): Horizon => {
  const low = countBefore(comment.starts, partStart)
  const high = countBefore(comment.starts, horizon.end)
  const isInsideBefore = (tag: Tag) => (fence: Fence) =>
    fence.offset < tag.lineStart
  const isBlanked = (tag: Tag) =>
    tag.followsClosing
    && !isHidden(partStart, tag)
    && Option.exists(blockingFence(horizon, tag), isInsideBefore(tag))
  const blankOf = (tag: Tag): Blank => ({
    from: tag.start,
    to: Number.min(tag.lineEnd, horizon.end),
  })
  const tags = Arr.filter(between(comment.tags, low, high), isBlanked)
  const blanks = Arr.map(tags, blankOf)
  return Arr.isReadonlyArrayNonEmpty(blanks)
    ? readBlanked(comment.text, partStart, horizon.end, blanks)
    : horizon
}

/** The items from index `low` up to `high`, copied in time `high - low`. */
const between = <A>(
  items: ReadonlyArray<A>,
  low: number,
  high: number,
): ReadonlyArray<A> => {
  const itemAt = (index: number) => Arr.get(items, low + index)
  return high > low ? Arr.getSomes(Arr.makeBy(high - low, itemAt)) : Arr.empty()
}

/**
 * Whether the fence may close on the tag's line, by the probe. It does not if
 * the probe's fence at its offset goes on past that line, or if nobody closed
 * it there. In any other case the text must be read up to the tag.
 */
export const mayCloseAt = (probe: Horizon, fence: Fence, tag: Tag): boolean => {
  const goesOn = (blanked: Fence) =>
    Option.match(lastInside(blanked), {
      onNone: () => true,
      onSome: (inside) => inside >= tag.lineStart,
    })
  return !Option.exists(fenceAt(probe, fence.offset), goesOn)
}

/**
 * Whether the probe shows that the tag is inside the fence: a line of the
 * probe closes the fence, and its last inside line is the tag's line or
 * later. The probe reads as the comment does up to the first line that
 * closes a fence in it, and no line before that one closes this fence, so
 * the text up to the tag leaves the fence open, and the tag does not count.
 * A later tag that the probe covers is decided from it too, and nothing
 * more needs to be read for this tag.
 */
export const holdsAt = (probe: Horizon, fence: Fence, tag: Tag): boolean => {
  const reaches = (inside: number) => inside >= tag.lineStart
  const holds = (probed: Fence) => Option.exists(lastInside(probed), reaches)
  return Option.exists(fenceAt(probe, fence.offset), holds)
}
