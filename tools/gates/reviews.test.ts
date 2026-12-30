import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { repository, temporaryFolder } from "./planted.ts"
import { reviewProblems, stagedDocuments } from "./reviews.ts"

const hash = (text: string) => createHash("sha256").update(text).digest("hex")

const reviewed = (text: string) => ({
  sha256: hash(text),
  size: "M",
  result: "clean",
  date: "2026-12-29",
})

const problems = (
  documents: Readonly<Record<string, string>>,
  records: object,
) =>
  reviewProblems(
    new Map(Object.entries(documents).map(([path, t]) => [path, hash(t)])),
    JSON.stringify({ reviewed: {}, awaiting: {}, ...records }),
  )

describe("review records", () => {
  it("accept a document whose text is the text that was reviewed", () => {
    const records = { reviewed: { "a.md": reviewed("one") } }
    expect(problems({ "a.md": "one" }, records)).toEqual([])
  })

  it("refuse a document that changed after its review", () => {
    const records = { reviewed: { "a.md": reviewed("one") } }
    expect(problems({ "a.md": "two" }, records)).toEqual([
      "a.md: changed since its review",
    ])
  })

  it("refuse a document with no record", () => {
    expect(problems({ "a.md": "one" }, {})).toEqual(["a.md: never reviewed"])
  })

  it("accept a waiting document only while its text stays the same", () => {
    const records = { awaiting: { "a.md": hash("one") } }
    expect(problems({ "a.md": "one" }, records)).toEqual([])
    expect(problems({ "a.md": "two" }, records)).toEqual([
      "a.md: changed while it waits for its review",
    ])
  })

  it("refuse a record for a document that does not exist", () => {
    const records = {
      reviewed: { "a.md": reviewed("one"), "gone.md": reviewed("one") },
      awaiting: { "old.md": hash("one") },
    }
    expect(problems({ "a.md": "one" }, records)).toEqual([
      "gone.md: has a record and is not a document",
      "old.md: has a record and is not a document",
    ])
  })

  it("refuse a document that is both reviewed and waiting", () => {
    const records = {
      reviewed: { "a.md": reviewed("one") },
      awaiting: { "a.md": hash("one") },
    }
    expect(problems({ "a.md": "one" }, records)).toEqual([
      "a.md: is both reviewed and waiting",
    ])
  })

  it("need a note when the owner accepted open findings", () => {
    const accepted = { ...reviewed("one"), result: "accepted by the owner" }
    const wrong = { reviewed: { "a.md": accepted } }
    const right = { reviewed: { "a.md": { ...accepted, note: "why" } } }
    expect(problems({ "a.md": "one" }, wrong)).toEqual([
      "a.md: the record is not valid",
    ])
    expect(problems({ "a.md": "one" }, right)).toEqual([])
  })

  it.each([
    ["another result", { result: "linter" }],
    ["a short hash", { sha256: "abc" }],
    ["an unknown size", { size: "tiny" }],
    ["an unknown key", { extra: 1 }],
  ])("refuse a record with %s", (_, change) => {
    const records = { reviewed: { "a.md": { ...reviewed("one"), ...change } } }
    expect(problems({ "a.md": "one" }, records)).toEqual([
      "a.md: the record is not valid",
    ])
  })

  it("refuse an empty list of documents and a file that is not JSON", () => {
    expect(problems({}, {})).toEqual(["no documents found"])
    expect(reviewProblems(new Map([["a.md", hash("one")]]), "{")).toEqual([
      "the records are not valid JSON",
    ])
  })
})

const removals: Array<() => void> = []
afterEach(() => removals.splice(0).forEach((remove) => remove()))

const git = (root: string, ...words: ReadonlyArray<string>) =>
  spawnSync(
    "git",
    ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t"].concat(words),
    {
      encoding: "utf8",
    },
  )

const repositoryWith = (files: Readonly<Record<string, string>>) => {
  const { root, remove } = temporaryFolder()
  removals.push(remove)
  git(root, "init", "-q")
  mkdirSync(join(root, "docs"))
  mkdirSync(join(root, "tools"))
  cpSync(join(repository, "tools/gates"), join(root, "tools/gates"), {
    recursive: true,
  })
  cpSync(join(repository, ".githooks"), join(root, ".githooks"), {
    recursive: true,
  })
  symlinkSync(join(repository, "node_modules"), join(root, "node_modules"))
  git(root, "config", "core.hooksPath", ".githooks")
  Object.entries(files).forEach(([path, text]) =>
    writeFileSync(join(root, path), text),
  )
  git(root, "add", ...Object.keys(files))
  return root
}

const recordsFor = (text: string) =>
  JSON.stringify({ reviewed: { "a.md": reviewed(text) }, awaiting: {} })

describe("a commit", () => {
  it("is refused when a staged document has no review", () => {
    const root = repositoryWith({
      "a.md": "new",
      "docs/reviews.json": recordsFor("old"),
    })
    const commit = git(root, "commit", "-q", "-m", "x")
    expect(commit.stderr).toContain("a.md: changed since its review")
    expect(commit.status).not.toBe(0)
    expect(git(root, "rev-parse", "--verify", "-q", "HEAD").status).not.toBe(0)
  })

  it("goes ahead when the staged text was reviewed", () => {
    const root = repositoryWith({
      "a.md": "same",
      "docs/reviews.json": recordsFor("same"),
    })
    writeFileSync(join(root, "a.md"), "a later draft")
    writeFileSync(join(root, "draft.md"), "not staged")
    expect(git(root, "commit", "-q", "-m", "x").stderr).toBe("")
    expect(git(root, "rev-parse", "--verify", "-q", "HEAD").status).toBe(0)
  })

  it("reads the staged text, and not the file in the folder", () => {
    const root = repositoryWith({
      "a.md": "staged",
      "docs/reviews.json": recordsFor("reviewed"),
    })
    writeFileSync(join(root, "a.md"), "reviewed")
    expect(git(root, "commit", "-q", "-m", "x").status).not.toBe(0)
  })
})

describe("the documents of Snoot", () => {
  it("include the README and leave out vendored copies", () => {
    const paths = [...stagedDocuments(repository).keys()]
    expect(paths).toContain("README.md")
    expect(paths).toContain("ARCHITECTURE.md")
    expect(paths.filter((path) => path.startsWith(".claude/"))).toEqual([])
  })
})
