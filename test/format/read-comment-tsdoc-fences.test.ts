import { describe, it } from "@effect/vitest"
import { fenceRows } from "../domain/tsdoc-rows-fences.ts"
import { checkReadings } from "./tsdoc-rows.ts"

describe("readComment, the fences that TSDoc finds", () => {
  it.each(fenceRows)("reads %#: $lines", checkReadings)
})
