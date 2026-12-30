import { cpSync, mkdirSync, symlinkSync, unlinkSync } from "node:fs"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { repository, temporaryFolder } from "./planted.ts"
import {
  directoryProblems,
  linkProblems,
  vendoredDirectories,
} from "./vendored.ts"

const removals: Array<() => void> = []
afterEach(() => removals.splice(0).forEach((remove) => remove()))

const copied = "exact-and-total/references/sources.md"

const skillsCopy = () => {
  const { root, remove } = temporaryFolder()
  removals.push(remove)
  cpSync(join(repository, ".claude/skills"), root, { recursive: true })
  return root
}

describe("vendored files", () => {
  it.each(vendoredDirectories)("%s matches its manifest", (directory) => {
    expect(directoryProblems(join(repository, directory))).toEqual([])
  })

  it("reports a changed file", () => {
    const root = skillsCopy()
    writeFileSync(join(root, copied), "changed")
    expect(directoryProblems(root)).toEqual([`${copied}: changed`])
  })

  it("reports a missing file", () => {
    const root = skillsCopy()
    unlinkSync(join(root, copied))
    expect(directoryProblems(root)).toEqual([`${copied}: missing`])
  })

  it("reports an added file", () => {
    const root = skillsCopy()
    writeFileSync(join(root, "extra.md"), "")
    expect(directoryProblems(root)).toEqual(["extra.md: not in the manifest"])
  })

  it("reports a file replaced by a link", () => {
    const root = skillsCopy()
    unlinkSync(join(root, copied))
    symlinkSync(join(repository, ".claude/skills", copied), join(root, copied))
    expect(directoryProblems(root)).toEqual([`${copied}: not a file`])
  })
})

describe("the Codex link", () => {
  it("leads to the vendored skills", () => {
    expect(linkProblems(repository)).toEqual([])
  })

  it("is refused when it leads elsewhere", () => {
    const { root, remove } = temporaryFolder()
    removals.push(remove)
    mkdirSync(join(root, ".agents"))
    symlinkSync("../elsewhere/skills", join(root, ".agents/skills"))
    expect(linkProblems(root)).toHaveLength(1)
  })
})
