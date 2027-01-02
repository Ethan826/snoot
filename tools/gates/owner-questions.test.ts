import { describe, expect, it } from "vitest"
import { ownerQuestions } from "./owner-questions.ts"

describe("ownerQuestions", () => {
  it("gives the section with its table and its smaller headings", () => {
    const section =
      "## Questions for the owner\n\n- One?\n\n### More\n\n| A |\n| - |\n\n"
    expect(ownerQuestions(`# T\n\n${section}## Next\n\ntext\n`)).toBe(
      section.trimEnd(),
    )
  })

  it("gives the section at the end of a page", () => {
    const section = "## Questions for the owner\n\n- One?"
    expect(ownerQuestions(`# T\n\n${section}\n`)).toBe(section)
  })

  it("passes over a heading in a fence", () => {
    const section =
      "## Questions for the owner\n\n```md\n## Not a heading\n```\n\n- One?"
    expect(ownerQuestions(`${section}\n\n# Next\n`)).toBe(section)
  })

  it("finds nothing if only a fence has the heading", () => {
    const page = "```md\n## Questions for the owner\n```\n"
    expect(ownerQuestions(page)).toBeUndefined()
    expect(ownerQuestions("# T\n")).toBeUndefined()
  })
})
