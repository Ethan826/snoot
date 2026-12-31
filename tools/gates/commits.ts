// A commit that adds or fixes something says what its retrospective found, in
// a line such as `Retrospective: no failure to report.` The agent once made a
// commit before the retrospective it had promised, and nobody saw it.
//
// Blind spots: the line shows that somebody wrote it, and not that they looked
// back at the work. A commit with another type, such as `docs:` or `feature:`,
// needs none. `git commit --no-verify` skips the hook. `bun run check` then
// finds the commit, because it reads every commit after origin/main. After a
// push to main there is none to read, so nothing checks the message of a
// squash merge on GitHub, or of a commit that somebody pushed to main without
// a check.
//
// A fixup commit needs the line too, because it might never be squashed. Give
// it one with a second `-m`.

/** A subject of type feat or fix, also with a space too many. */
const needsLine =
  /^\s*(?:(?:fixup|squash|amend)! )*(?:feat|fix)\s*(?:\([^)]*\))?\s*!?\s*:/i

const retrospectiveLine = /^Retrospective: +[\p{L}\p{N}]/u

/** What is wrong with a commit message, if anything. */
export const messageProblem = (message: string): string | undefined => {
  const lines = message.split("\n").filter((line) => !line.startsWith("#"))
  const subject = lines.find((line) => line.trim() !== "")
  if (subject === undefined) return "the message is empty"
  return !needsLine.test(subject)
    || lines.some((line) => retrospectiveLine.test(line))
    ? undefined
    : "a feat or fix commit needs a line that starts with `Retrospective: `"
}
