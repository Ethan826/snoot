// A commit says what its retrospective found, in a line such as
// `Retrospective: no failure to report.`, if its type is feat or fix, or if it
// changes a file in src, test or tools. The agent once made a commit before
// the retrospective it had promised, and nobody saw it. It then wrote the
// first version of this check in a `build:` commit, with no retrospective, and
// that version looked only at feat and fix.
//
// Blind spots: the line shows that somebody wrote it, and not that they looked
// back at the work. A commit that changes only other files, such as
// package.json, .githooks or a document, needs none if it has another type.
// `git commit --no-verify` skips the hook, and with `--amend` the hook sees
// only the files that the amendment changes. `bun run check` then finds the
// commit, because it reads every commit after origin/main. A merge commit needs
// the line if a file of code differs from every parent, also when Git joined
// the changes of both sides in that file by itself. A merge that takes the
// whole file of one side needs none, even if the other side had changed it.
// After a push to main there is none to read, so nothing checks the message of
// a squash merge on GitHub, or of a commit that somebody pushed to main without
// a check.
//
// A fixup commit needs the line too, because it might never be squashed. Give
// it one with a second `-m`.

/** A subject of type feat or fix, also with a space too many. */
const hasTypeOfChange =
  /^\s*(?:(?:fixup|squash|amend)! )*(?:feat|fix)\s*(?:\([^)]*\))?\s*!?\s*:/i

/**
 * A path, from the root of the repository, of code or of a check. The folder
 * itself is a path when a link or a submodule takes its place.
 */
const isCode = /^(?:src|test|tools)(?:\/|$)/

/** The text may start with a quotation mark, a backtick or a parenthesis. */
const retrospectiveLine = /^Retrospective: +["'`(]*[\p{L}\p{N}]/u

/** The lines of a message, without the comments that Git removes. */
const linesOf = (message: string) =>
  message.split("\n").filter((line) => !line.startsWith("#"))

const subjectOf = (message: string) =>
  linesOf(message).find((line) => line.trim() !== "")

/** Whether a commit with this message and these paths needs the line. */
export const needsRetrospective = (
  message: string,
  paths: ReadonlyArray<string>,
): boolean =>
  hasTypeOfChange.test(subjectOf(message) ?? "")
  || paths.some((path) => isCode.test(path))

/**
 * What is wrong with the message of a commit that changes the files at these
 * paths, if anything.
 */
export const messageProblem = (
  message: string,
  paths: ReadonlyArray<string>,
): string | undefined => {
  if (subjectOf(message) === undefined) return "the message is empty"
  const hasLine = linesOf(message).some((line) => retrospectiveLine.test(line))
  return hasLine || !needsRetrospective(message, paths)
    ? undefined
    : "a commit of type feat or fix, or one that changes src, test or tools, "
        + "needs a line that starts with `Retrospective: `"
}
