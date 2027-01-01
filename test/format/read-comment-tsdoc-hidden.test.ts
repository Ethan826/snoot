import { describe, it } from "@effect/vitest"
import { hiddenRows } from "../domain/tsdoc-rows-hidden.ts"
import { checkReadings } from "./tsdoc-rows.ts"

describe("readComment, the fences of TSDoc and of Markdown together", () => {
  it.each(hiddenRows)("reads %#: $lines", checkReadings)
})
