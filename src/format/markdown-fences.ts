import { Array as Arr, Order } from "effect"
import type { FenceReading } from "../domain/fence.ts"
import { failedOpenings } from "./failed-openings.ts"
import { fenceOf } from "./fenced-code.ts"
import { markdownEvents, offsetShift, spansOf } from "./markdown-events.ts"

/** Fences and failed openings in the order of the page. */
const pageOrder = Order.mapInput(
  Order.Number,
  (reading: FenceReading) => reading.offset,
)

/**
 * Finds every code fence of a Markdown page, as CommonMark reads it, and
 * every failed opening: a line that looks like the start of a TypeScript
 * fence where CommonMark finds none. The result is in the order of the page.
 *
 * A fence inside an HTML block, inside indented code, or inside another fence
 * is not a fence, because a reader of the page does not see it as one.
 * Offsets count UTF-16 units of the page, a byte order mark included.
 */
export const readFences = (page: string): ReadonlyArray<FenceReading> => {
  const events = markdownEvents(page)
  const shift = offsetShift(page)
  const fences = Arr.map(spansOf(events, ["codeFenced"]), (span) =>
    fenceOf(page, shift, span),
  )
  return Arr.sort(
    Arr.appendAll(fences, failedOpenings(page, shift, events)),
    pageOrder,
  )
}
