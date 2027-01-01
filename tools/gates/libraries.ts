// Each task says which libraries could do its jobs, and what the owner chose.
//
// On 2026-12-29 an agent rejected TSDoc's parser in one sentence of a planning
// document, with a reason that was false, and wrote another parser. Nobody
// asked the owner. So a task needs a section "Libraries considered", with a
// list entry for each job. An entry gives the choice, the library, the reason,
// and the date and the words of the owner.
//
// Blind spots: it cannot tell whether a library is missing from the list,
// whether a reason is true, or whether the owner said the words. It reads only
// the files in docs/tasks, so it does not see a library that a plan rejects
// somewhere else. The tasks from before the rule are exempt by name.
import { parse, postprocess, preprocess } from "micromark"

/** The tasks that the owner approved before the rule. Add no name here. */
export const earlierTasks: ReadonlyArray<string> = [
  "docs/tasks/m1a-find-fences.md",
  "docs/tasks/m1a2-lost-examples.md",
  "docs/tasks/m1b-read-comments.md",
  "docs/tasks/m1b2-html-comments.md",
]

const title = "## Libraries considered"

const entryForm =
  /^(?:Depend on|Vendor|Write our own, not|Found no library for) .*?\S: \S.*\. (?:Owner, \d{4}-\d{2}-\d{2}: ".+"|Not decided\.)$/

/** The heading and the list entries of a part of a page. */
interface Section {
  readonly heading: string
  readonly entries: ReadonlyArray<string>
}

/** The sections of a page, as CommonMark reads them. */
const sectionsOf = (page: string): ReadonlyArray<Section> => {
  const chunks = preprocess()(page, undefined, true)
  const events = postprocess(parse().document().write(chunks))
  const sections: Array<{ heading: string; entries: Array<string> }> = []
  let lists = 0
  events.forEach(([kind, token, context]) => {
    const text = () => context.sliceSerialize(token).replace(/\s+/g, " ").trim()
    const isStart = kind === "enter"
    if (token.type === "listUnordered") lists += isStart ? 1 : -1
    if (!isStart) return
    if (token.type === "atxHeading" || token.type === "setextHeading") {
      sections.push({ heading: text(), entries: [] })
    }
    if (token.type === "paragraph" && lists > 0) {
      sections.at(-1)?.entries.push(text())
    }
  })
  return sections
}

const entryProblem = (entry: string, isDraft: boolean) => {
  if (!entryForm.test(entry)) return [`cannot read the entry: ${entry}`]
  return entry.endsWith("Not decided.") && !isDraft
    ? [`is not a draft, and the owner has not decided: ${entry}`]
    : []
}

const pageProblems = (page: string): ReadonlyArray<string> => {
  const found = sectionsOf(page).filter(({ heading }) => heading === title)
  if (found.length === 0) return ['has no section "Libraries considered"']
  const entries = found.flatMap((section) => section.entries)
  if (entries.length === 0) return ["names no library and no search for one"]
  const isDraft = /^This is a draft\./m.test(page)
  return entries.flatMap((entry) => entryProblem(entry, isDraft))
}

/** Every problem of the tasks. The argument has the text of each, by path. */
export const librariesProblems = (
  pages: ReadonlyMap<string, string>,
): ReadonlyArray<string> => {
  const lost = earlierTasks.filter((path) => !pages.has(path))
  const later = [...pages].filter(([path]) => !earlierTasks.includes(path))
  return [
    ...lost.map((path) => `${path}: not found`),
    ...later.flatMap(([path, page]) =>
      pageProblems(page).map((problem) => `${path}: ${problem}`),
    ),
  ]
}
