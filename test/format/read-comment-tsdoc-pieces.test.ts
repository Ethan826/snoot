import { describe, it } from "@effect/vitest"
import { pieceRows } from "../domain/tsdoc-rows-pieces.ts"
import { checkReadings } from "./tsdoc-rows.ts"

describe("readComment, the pieces between the fences of TSDoc", () => {
  it.each(pieceRows)("reads %#: $lines", checkReadings)
})
