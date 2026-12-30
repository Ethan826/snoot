// Every document that people read has a record of its prose review, in
// docs/reviews.json. The record has the SHA-256 of the text that was reviewed,
// so any later change needs a new review.
//
// This reads what is staged, because that is what a commit will hold. A draft
// that is not staged can change freely. In a clean checkout, the staged text
// is the text of the last commit.
//
// Blind spots: it shows that somebody wrote a record, and not that the review
// happened or was good. It does not see prose outside Markdown, such as a pull
// request or a comment in code. `git commit --no-verify` skips the hook, but
// `bun run check` runs the same test.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"

/** Where the records are. */
export const recordsPath = "docs/reviews.json"

/** Copies from other repositories, which review their own prose. */
const vendored = /^(\.claude\/skills|tools\/lint|tools\/tsdoc)\//

const sizes = ["S", "M", "L", "XL"]
const results = ["clean", "accepted by the owner"]
const keys = ["sha256", "size", "result", "date", "note"]

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isHash = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{64}$/.test(value)

const isRecord = (value: unknown): value is { readonly sha256: string } =>
  isObject(value)
  && Object.keys(value).every((key) => keys.includes(key))
  && isHash(value["sha256"])
  && sizes.includes(String(value["size"]))
  && results.includes(String(value["result"]))
  && /^\d{4}-\d{2}-\d{2}$/.test(String(value["date"]))
  && (value["result"] === "clean" || Boolean(value["note"]))

interface Records {
  readonly reviewed: Readonly<Record<string, unknown>>
  readonly awaiting: Readonly<Record<string, unknown>>
}

const parseRecords = (text: string): Records | undefined => {
  try {
    const value: unknown = JSON.parse(text)
    if (!isObject(value)) return undefined
    const { reviewed, awaiting, ...others } = value
    return isObject(reviewed)
      && isObject(awaiting)
      && Object.keys(others).length === 0
      ? { reviewed, awaiting }
      : undefined
  } catch {
    return undefined
  }
}

const documentProblem = (
  path: string,
  sha256: string,
  { reviewed, awaiting }: Records,
): string | undefined => {
  const isReviewed = Object.hasOwn(reviewed, path)
  const isAwaiting = Object.hasOwn(awaiting, path)
  if (isReviewed && isAwaiting) return "is both reviewed and waiting"
  if (isAwaiting) {
    if (!isHash(awaiting[path])) return "the record is not valid"
    return awaiting[path] === sha256
      ? undefined
      : "changed while it waits for its review"
  }
  if (!isReviewed) return "never reviewed"
  const record = reviewed[path]
  if (!isRecord(record)) return "the record is not valid"
  return record.sha256 === sha256 ? undefined : "changed since its review"
}

/**
 * Compares documents with their records. The first argument has the SHA-256
 * of each document, by path. An empty answer means that each one was reviewed
 * as it stands, or is on the list of those that still wait.
 */
export const reviewProblems = (
  documents: ReadonlyMap<string, string>,
  recordsText: string,
): ReadonlyArray<string> => {
  if (documents.size === 0) return ["no documents found"]
  const records = parseRecords(recordsText)
  if (records === undefined) return ["the records are not valid JSON"]
  const recorded = [records.reviewed, records.awaiting].flatMap(Object.keys)
  const lost = recorded
    .filter((path) => !documents.has(path))
    .map((path) => `${path}: has a record and is not a document`)
  const changed = [...documents].flatMap(([path, sha256]) => {
    const problem = documentProblem(path, sha256, records)
    return problem === undefined ? [] : [`${path}: ${problem}`]
  })
  return [...changed, ...lost]
}

const git = (root: string, ...words: ReadonlyArray<string>) =>
  execFileSync("git", ["-C", root, ...words], { maxBuffer: 2 ** 26 })

/** The staged bytes of one file. */
export const stagedText = (root: string, path: string): Buffer =>
  git(root, "show", `:${path}`)

/** The SHA-256 of each staged Markdown document that belongs to Snoot. */
export const stagedDocuments = (root: string): ReadonlyMap<string, string> => {
  const paths = git(root, "ls-files", "-z", "--cached", "--", "*.md", "*.mdx")
    .toString()
    .split("\0")
    .filter((path) => path !== "" && !vendored.test(path))
  return new Map(
    paths.map((path) => [
      path,
      createHash("sha256").update(stagedText(root, path)).digest("hex"),
    ]),
  )
}
