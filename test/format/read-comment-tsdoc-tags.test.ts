import { describe, it } from "@effect/vitest"
import { tagRows } from "../domain/tsdoc-rows-tags.ts"
import { checkReadings } from "./tsdoc-rows.ts"

describe("readComment, the tags that TSDoc sees", () => {
  it.each(tagRows)("reads %#: $lines", checkReadings)
})
