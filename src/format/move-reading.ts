import { Array as Arr, Match } from "effect"
import type {
  Closed,
  ContentLine,
  FailedOpening,
  Fence,
  FenceReading,
  PageText,
  Unclosed,
} from "../domain/fence.ts"

/** A change of position, such as from a part of a text to the whole text. */
export type Move = (position: number) => number

/** The same reading, with `move` applied to every offset in it. */
export const moveReading = (reading: FenceReading, move: Move): FenceReading =>
  Match.valueTags(reading, {
    FailedOpening: ({ offset }): FailedOpening => ({
      _tag: "FailedOpening",
      offset: move(offset),
    }),
    Fence: (fence) => moveFence(fence, move),
  })

/** The same fence, with `move` applied to every offset in it. */
export const moveFence = (fence: Fence, move: Move): Fence => {
  const word = (each: PageText): PageText => ({
    ...each,
    offset: move(each.offset),
  })
  return {
    _tag: "Fence",
    offset: move(fence.offset),
    words: Arr.map(fence.words, word),
    closing: moveClosing(fence.closing, move),
  }
}

const moveClosing = (closing: Closed | Unclosed, move: Move) => {
  const line = (each: ContentLine): ContentLine => ({
    ...each,
    offset: move(each.offset),
  })
  const closed = ({ lines, hiddenOpenings }: Closed): Closed => ({
    _tag: "Closed",
    lines: Arr.map(lines, line),
    hiddenOpenings: Arr.map(hiddenOpenings, (offset) => move(offset)),
  })
  return Match.valueTags(closing, {
    Closed: closed,
    Unclosed: (unclosed): Closed | Unclosed => unclosed,
  })
}
