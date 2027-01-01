import { expect } from "@effect/vitest"
import { Option } from "effect"
import { readComment } from "../../src/format/read-comment.ts"
import type { Row } from "../domain/tsdoc-rows.ts"

/** The text of a comment with these lines, and one kind of line ending. */
export const commentWith = (lines: ReadonlyArray<string>, ending: string) =>
  ["/**", ...lines.map((each) => ` * ${each}`), " */"].join(ending)

/** Reads the comment of the row, and compares every reading. */
export const checkReadings = (row: Row) => {
  const text = commentWith(row.lines, row.ending ?? "\n")
  expect(readComment(text, 0)).toEqual(Option.some(row.readings))
}
