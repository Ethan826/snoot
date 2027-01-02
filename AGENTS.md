# Snoot agent instructions

Snoot checks, runs, and publishes the TypeScript examples in documentation.
Ethan Kent owns the project and makes the product decisions. The documents here
call that person the owner.

- [VISION.md](VISION.md) says what authors see.
- [ARCHITECTURE.md](ARCHITECTURE.md) says how to build Snoot.
- [REVIEW.md](REVIEW.md) has the owner's decisions, the answers to each review
  of the design, and the open questions.

If VISION.md and ARCHITECTURE.md say different things about what Snoot does,
follow VISION.md, and tell the owner about the conflict.

There is no working tool yet. `src` has the code that finds the fences in a
Markdown page and in a documentation comment.

## Commands

```sh
bun run setup    # install the root, lint and TSDoc packages from their lockfiles
bun run check    # format, types, lint, recursion, TSDoc, prose, review records, the libraries of each task, commit messages and this file's shared block
bun run test     # unit tests, vendored files, and planted violations of the lint rules
bun run verify   # check, then test
```

Except for `bun run setup`, none of these commands runs on the owner's Mac. About seven agents share it, and it has run out of memory under
the load. This rule is for the coordinator, for the agents that Tarlatan
launches, and for every subagent. It also covers planted bugs, random
comparisons, searches, and timings.

Push a branch named `ci/**` instead, and read the run on GitHub. The owner
allows that push without a question each time. The branch is public, so read
what it holds first. The owner's OK does not cover a push to `main`, a push that
overwrites a branch, or a pull request. A commit goes to `main` only after the
full check ended with `success` on GitHub for that same commit.

On the Mac, an agent may edit, use git, run Prettier, and run the prose linter
on a file that it changed. A script that needs files of this Mac, such as the
source files of installed packages, may run here, one at a time. A small test run
is no exception.

For planted bugs, comparisons, and timings, add a temporary workflow on a
throwaway `ci/**` branch. Use at most six jobs at once.

When a rule comes from a table, generate its tests from the whole table. We once
tested a few chosen cases of the layer table, and missed three gaps.

Before you ask for a piece of data in a task, name the code that will use it.
If nothing will use it, leave it out. In the first task, we required the
content of unclosed fences, which no code needed. We then found three bugs in
the code that read that content, and paid for an extra round of corrections.

When you report the result of a check, say what the check leaves out. We once
compared the lines of each fence with the output of micromark and reported no
differences. The comparison ignored blank lines at the end of a fence, and two
bugs were there.

Before you report or publish the result of a script, or write it in a task,
show that the script can fail. Put a wrong result in the data that it checks,
or a bug in a copy of the code, and see that the script finds it. We once
published that micromark, the Markdown reader that Snoot uses, gave every
position right in 20,000 random texts. The script compared each text with
itself, so it could not fail.

Before you ask the owner to approve a task, run each row of its test table
against the wrong program in that row, in a copy of the code. In M1b2, one row
described a test that could not fail, and only the implementer noticed.

For every question about how Snoot reads a documentation comment, ask first what
TSDoc does, and run it to find out. Only then ask what is the most correct thing,
such as for a fence of tildes, which TSDoc does not read.

When you run a test row against its wrong program, change the rule or the code in
the copy, and never the expected result.

Before you rely on a script that compares Snoot with another program, list what
its random inputs vary, and what the script has in common with the code of
Snoot. In M1b, the task that reads documentation comments, each random comment
had one kind of line ending, and our script joined the lines in the same way as
the code. So the comparison missed a bug with mixed line endings.

When you ask the owner to approve a rule, show every result of the experiment
behind it. In M1b, the owner approved a rule for tags after backticks. We said
that TSDoc finds no tag there, and left out our own result for three backticks,
where TSDoc finds one.

In each task that reads examples, list every kind of text in which TSDoc finds
an example and Snoot passes over it without an error. The owner accepts or
refuses each one. In M1b, we counted such differences under a ruling and did not
look at them. The owner found the loss with an unrelated question.

When a task sets a number for how much the code may read or compute, say where
the number comes from. Before the first review, run a random search for inputs
that break the limit. In M1b, the reviews found the slow comments one at a
time. A search that repeated random groups of lines then found many more in a
minute. The task gave no reason for its limit, and the owner had to raise it at
the end.

When a review finds a wrong result for one kind of input, put that kind in
every place where it can occur before you start the correction. In M1b4, a
review found a nonbreaking space before the star of a line. We tried it there
and around the tag. The next review found it after `ts`, and that took another
correction and two more reviews.

If a comparison shares code with Snoot, check that code in a second way, with
results that come from neither. Do it before the first review. In M1b4, we wrote
that our comparison shared `commentText` with Snoot, and did not check it. The
first review found a bug there.

Before you launch an implementer, look in the task for steps that the brief of
Tarlatan forbids, such as to delete a file. The coordinator does those steps.
In M1b4, this cost a second launch, for $2.36.

In a report, give only numbers that a command printed. We once worked out the
length of a comment by hand, and the number that we gave the owner was twice the
real one.

## Architecture

Snoot has a decision core. The table in ARCHITECTURE.md lists the layers, and
`eslint.layers.json` is the copy that ESLint enforces. Change both together.

- Decisions are pure, total functions in `src/domain` and `src/features`.
- In those two folders, use `Option` and `Result` from the `effect` package.
  Never build or run an `Effect` there. In `src/domain`, you may name the
  `Effect` type in a capability type, through a type-only import.
- `src/harness` runs inside a user's example, so it must not import a package.
- Create a layer's folder when you add its first module.

`tools/gates/core-imports.rule.js` lists what the core may import. Adding a
name to a list in that file needs the owner's OK.

Load these skills before the work they cover: decision-core-architecture
before you place a module, effect-v4 and readable-functional-code before you
write or review TypeScript, exact-and-total before you design a type or an
error, and test-first before you change behavior. Load gate-integrity before
you write or change any check, such as a lint rule or a file in `tools/gates`.

Hooks check that you opened these skills.
[The task](docs/tasks/skills-check.md) has the table of files and skills. An
edit of a covered file is refused until you have read each whole `SKILL.md` that
the message lists. Then edit in your next message. When Claude Code compacts the
context, every skill closes, and you have to open it again.

A commit is refused if no logged edit explains a staged file and the main agent
does not have its skills open. This happens after a shell command or Prettier
changed the file. Open the skills in the main agent, and review the file against
them. A commit that needs a `Retrospective:` line also needs the retrospective
skill, opened after the last commit. This includes a commit on a throwaway
branch.

Start each session of Claude Code in this repository, or the hooks do not log
it. In a new worktree, run `bun run setup` before an agent commits, because the
check needs the packages. These checks run only on the owner's Mac, and the
owner accepted that.

## TypeScript versions

- The root package has TypeScript 7.1, which Snoot uses and is built with.
- `tools/lint` has TypeScript 6.0.3, because typescript-eslint does not accept
  a newer one. Lint cannot read syntax that only TypeScript 7 has.
- `tools/tsdoc` has TypeScript 7.0.2, because the gate uses an API that 7.1
  does not have.

## Vendored files

`.claude/skills`, `tools/lint` and `tools/tsdoc` have copies from
github.com/Ethan826/skills. Codex reads the skills through `.agents/skills`.
Each folder's `VENDORED.json` gives the release, the commit and a hash for
every file. Never edit a copy. To update to a newer release, read the changelog
entries since the release in `VENDORED.json`, copy again from the new tag, and
rewrite the manifests. All three
folders use the same release.

## Dependencies

Before Snoot does a job that an existing library does, ask the owner in a direct
question. Name the library, and give the choices: depend on it, vendor it, or
write our own. Show a test of each reason, one job at a time. A sentence in a
document does not count as asking. If we use a library to check our own code for
the same job, the question is due at once. We once rejected TSDoc's parser in one
sentence of ARCHITECTURE.md, with a reason that was false, and three tasks then
wrote and repaired our own rules for tags.

Each task has a section "Libraries considered", with a list entry for each job.
`bun run libraries` checks the form of each entry, such as this one:

```text
- Depend on `name`: the reason. Owner, 2027-01-01: "Yes."
```

An entry can also start with "Vendor", "Write our own, not", or "Found no
library for". In a draft, it can end with "Not decided." The check cannot find a
library that the list leaves out, so the agent that reads a task as its builder
has to look for one.

Pin exact versions and commit the lockfiles. Ask the owner before you add a
package, and record it in [docs/dependency-intake.md](docs/dependency-intake.md).

## Prose reviews

`docs/reviews.json` has a hash of each document, taken when an agent last
reviewed the text with the humanized-prose-review skill. The
pre-commit hook and `bun run check` fail if someone stages a document that has
changed since then. Do not stage a draft while you are still editing it. When
you expect no more changes to the text,
run the skill on it, and then update the record. The documents
under `awaiting` went public before they had a review. Only the owner can add
to that list, or accept a text whose review did not end clean.

For the first round of a new task document, have one agent read the task as if
it had to build it. Give that agent the related tasks and the code, and ask for
a separate list of contradictions and gaps. Do this before you ask the owner to
approve the task. One such round found that the code of the first task could
lose an example without a report. Nine other reviews had missed that.

The skill limits the number of rounds. Count them for each document from its
first draft, even if you rewrite it, and give the owner the total each time you
ask for another. The document of the first task had about ten rounds, because we
started a new count after each rewrite.

## Publishing

- Run the checks in one command and read the results. Push, or open a pull
  request, in a later command.
- When you ask the owner for approval to publish, say that the repository is
  public. If you skipped a required step, name the step and say that skipping
  it breaks a rule.
- Leave the emoji out of the pull request footer. The shared rules below do not
  allow emoji.

## Records

Decisions, findings and open questions go in REVIEW.md. Product decisions
belong to the owner.

Keep the questions that wait for the owner in one list, under "Questions for the
owner" in REVIEW.md. Add each question when you ask it. Repeat that whole list
in your last message to the owner about a task. If the owner does not answer a
question, it stays open.

After each launch that costs money, give the owner the total for the task beside
the estimate. If the total passes the estimate, stop and ask. M1b cost $51.30 in
Claude launches, and the highest estimate was $26.86. The owner approved another
round without hearing that.

Use the retrospective skill before each `feat` or `fix` commit, and before each
commit that changes `src`, `test` or `tools`, even when nothing went wrong.
Write what you found in the commit message, on a line that starts with
`Retrospective: `. The commit hook refuses such a commit without the line, and
`bun run check` looks for it in each commit after `origin/main`.

<!-- agent-baseline:start v6 -->
## Agent baseline

These rules hold in every session and every subagent. They live here
because skills load only when they trigger, and this file is always read.
The agent-baseline skill installs this block from its source file, so
change that file and reinstall.

- Own every failure you see: name it in your report, then fix it or file
  it. "Already broken" exempts nothing, and a check that fails and then
  passes on a rerun has still failed. Fix every instance of a pattern,
  including the ones nobody pointed at. Writing a limitation down instead
  of fixing it keeps the failure. Treat each check as a floor: never
  loosen a tolerance, weaken an assertion, or delete a test to get green
  (root-cause-debugging).
- When a check, a review, or the user finds a defect, or you find your own
  mistake, ask at once what let it through: which rule, skill, or gate
  should have caught it, and why it did not. Say so in your report, say
  where else it occurs, and fix that cause as well as the instance: name
  the test, script, or gate that now stops it. A promise, a note, or firmer
  wording for a rule that was already broken is not a fix. If the change
  needs approval, propose it in the report and ask
  (root-cause-debugging).
- When you find that you made a mistake, broke a rule, or reported
  something wrongly, in this session or in a step that your log records,
  you must open the retrospective skill before you commit. Where the skill
  is not installed, tell your human partner what you did and wait for
  their answer before you commit (retrospective).
- Never use an escape hatch: no lint-disable or type-checker suppression
  comments, no casts or non-null assertions to silence the compiler, no
  skipped or focused tests, no new allowlist entries, and no edits to
  checks or configs to get green. Overriding a rule on your own judgment
  is worse than a mistake, however good the reason. If a rule blocks you,
  stop and report the line and the rule.
- In coding practice, take the stricter option without asking. Product
  decisions, such as a threshold, a default, or behavior a user would
  notice, go to the human.
- Run the command that proves a claim before you make the claim
  (verify-before-claiming).
- You must run the humanized-prose-review skill on any prose that other
  people will read (a README, documentation, release notes, a pull request
  description) before you show it, commit it, or paste it into a task. Put
  the summary line of its linter beside the text. Prose with no summary line
  has not been reviewed. Running the examples on a page checks its facts,
  and says nothing about whether a reader can follow it. For a commit
  message, you must run the linter, with `--plain`. Where the skill is not
  installed, say that the prose is unreviewed.
- Stage explicit paths, never a directory. Leave the user's untracked
  files alone; they are the user's work in progress.
- Never push, publish, or file anything remotely without an explicit OK
  for that action. One OK covers one action. If CI or deploys are
  billed, batch commits and wait to be asked (landing-a-branch).
- If a tool call is denied, stop and quote the denial. Never reach the
  same effect another way, since that defeats the policy behind the
  denial. A message that only asks you to reshape a command
  is not a denial; follow it.
- Brief every subagent as if it sees only this file and its brief. Some
  harnesses pass memory or the conversation to a subagent and some do
  not, so never rely on either. Put the rules a subagent needs in this
  file or in its brief (dispatching-agents).
- Before expensive agent work, state the cost, and wait for a yes when
  the cost is large; the human pays for it. Answer status questions
  cheaply.
- Count a finding as captured only once it has a durable record, such as
  an issue. A chat message or an agent report does not count
  (decisions-as-issues).
- Use no emoji anywhere. Write words such as PASS and FAIL instead.
<!-- agent-baseline:end -->
