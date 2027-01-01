import { execFileSync, spawnSync } from "node:child_process"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { earlierTasks, librariesProblems } from "./libraries.ts"
import { plant, repository, temporaryFolder } from "./planted.ts"

const earlier = earlierTasks.map((path) => [path, "# Earlier\n"] as const)
const path = "docs/tasks/new.md"

const problemsOf = (text: string) =>
  librariesProblems(new Map([...earlier, [path, text]]))

const page = (...lines: ReadonlyArray<string>) => [...lines, ""].join("\n")

/** A task that the owner approved, with these lines in its section. */
const task = (...lines: ReadonlyArray<string>) =>
  page("# New", "", "## Libraries considered", "", ...lines, "", "## Tests")

const decided = '- Depend on `tsdoc`: it finds tags. Owner, 2027-01-01: "Yes."'
const open = "- Vendor `tsdoc`: it finds tags. Not decided."
const noSection = `${path}: has no section "Libraries considered"`
const noEntry = `${path}: names no library and no search for one`
const badEntry = (text: string) => `${path}: cannot read the entry: ${text}`

describe("the libraries of a task", () => {
  it.each([
    ["a package", decided],
    ["a copy", '- Vendor `a`: it is small. Owner, 2027-01-01: "Yes."'],
    [
      "our own code",
      '- Write our own, not `a`: too slow. Owner, 2027-01-01: "Yes."',
    ],
    [
      "an empty search",
      '- Found no library for `^?`: we searched npm. Owner, 2027-01-01: "Yes."',
    ],
    [
      "an entry on two lines",
      '- Vendor `a`: it is\n  small. Owner, 2027-01-01: "Yes."',
    ],
  ])("accept %s", (_, entry) => {
    expect(problemsOf(task(entry))).toEqual([])
  })

  it("accept several entries, with text around them", () => {
    const text = task("We looked at two.", "", decided, decided, "", "Done.")
    expect(problemsOf(text)).toEqual([])
  })

  it("accept a section at the end of the page", () => {
    const text = page("# New", "", "## Libraries considered", "", decided)
    expect(problemsOf(text)).toEqual([])
  })

  it.each([
    ["there is none", page("# New", "", decided)],
    ["it is in a fence", page("# New", "```md", task(decided), "```")],
    ["it has another level", task(decided).replace("## L", "### L")],
    ["it has another name", task(decided).replace("considered", "")],
    ["the page is empty", ""],
  ])("refuse a page whose section is missing: %s", (_, text) => {
    expect(problemsOf(text)).toEqual([noSection])
  })

  it.each([
    ["nothing", task()],
    ["a paragraph", task(decided.slice(2))],
    ["an entry in a fence", task("```md", decided, "```")],
    ["an entry in the next section", `${task()}\n${decided}\n`],
  ])("refuse a section with only %s", (_, text) => {
    expect(problemsOf(text)).toEqual([noEntry])
  })

  it.each([
    ["no choice", 'Look at `a`: it is small. Owner, 2027-01-01: "Yes."'],
    ["no library", 'Vendor: it is small. Owner, 2027-01-01: "Yes."'],
    ["no reason", 'Vendor `a`. Owner, 2027-01-01: "Yes."'],
    ["no decision", "Vendor `a`: it is small."],
    ["no date", 'Vendor `a`: it is small. Owner: "Yes."'],
    ["no words of the owner", "Vendor `a`: it is small. Owner, 2027-01-01."],
    [
      "the decision of an agent",
      'Vendor `a`: small. Coordinator, 2027-01-01: "Yes."',
    ],
  ])("refuse an entry with %s", (_, entry) => {
    expect(problemsOf(task(decided, `- ${entry}`))).toEqual([badEntry(entry)])
  })

  it("let only a draft wait for the owner", () => {
    const draft = task(open).replace("# New\n", "# New\n\nThis is a draft.\n")
    expect(problemsOf(draft)).toEqual([])
    expect(problemsOf(task(open))).toEqual([
      `${path}: is not a draft, and the owner has not decided: ${open.slice(2)}`,
    ])
  })

  it("leave the earlier tasks alone, and no file with a similar name", () => {
    expect(librariesProblems(new Map(earlier))).toEqual([])
    const near = "docs/tasks/m1b-read-comments-2.md"
    expect(librariesProblems(new Map([...earlier, [near, ""]]))).toEqual([
      `${near}: has no section "Libraries considered"`,
    ])
  })

  it("miss an earlier task that is gone", () => {
    expect(librariesProblems(new Map())).toEqual(
      earlierTasks.map((name) => `${name}: not found`),
    )
  })
})

describe("the command", () => {
  const temporary = temporaryFolder()
  afterEach(temporary.remove)

  it("fails on a task without the section, and passes with it", () => {
    const { root } = temporary
    const run = () =>
      spawnSync("node", [join(repository, "tools/gates/check-libraries.ts")], {
        cwd: root,
        encoding: "utf8",
      })
    plant(root, { ...Object.fromEntries(earlier), [path]: "# New\n" })
    execFileSync("git", ["init", "-q"], { cwd: root })
    const failed = run()
    expect(failed.stderr).toBe(
      `libraries: ${noSection}\nlibraries: FAIL. Ask the owner about each library, and write down the answer.\n`,
    )
    expect(failed.status).toBe(1)
    plant(root, { [path]: task(decided) })
    const passed = run()
    expect(passed.stdout).toBe(
      "libraries: OK. 5 tasks, 4 from before the rule.\n",
    )
    expect(passed.status).toBe(0)
  })
})
