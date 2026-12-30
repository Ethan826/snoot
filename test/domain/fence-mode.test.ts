import { describe, expect, it } from "@effect/vitest"
import { Option, Schema } from "effect"
import { FenceMode } from "../../src/domain/fence-mode.ts"

const decode = Schema.decodeUnknownOption(FenceMode)
const words = Object.values(FenceMode.enums)

describe("FenceMode", () => {
  it("spells the words as the vision does", () => {
    expect(words.join(" ")).toBe("no_run compile_fail should_throw ignore")
  })

  it.each(words)("accepts %s", (word) => {
    expect(decode(word)).toEqual(Option.some(word))
  })

  it.each(["", "norun", "NO_RUN", "compile_fail "])("refuses %j", (word) => {
    expect(decode(word)).toEqual(Option.none())
  })
})
