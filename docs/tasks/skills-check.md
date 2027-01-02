# Check that agents opened the required skills

Ethan Kent, the owner of Snoot, approved this task for implementation on 2027-01-01.

Tarlatan is the tool that starts the agents that write and review Snoot's code. The coordinator is the agent that runs Tarlatan for the owner, and that commits the work. The coordinator also writes the code of this task, because Tarlatan does not let its agents change `.claude`, and the settings of the hooks go there.

## Problem

[AGENTS.md](../../AGENTS.md) names skills that an agent must load before some kinds of work. A skill is a file of instructions, `SKILL.md`. No check shows whether an agent loaded one. On 2027-01-01 the coordinator read the session records on the owner's Mac. Of 21 sessions in which an agent of Tarlatan wrote or corrected code, 10 opened no skill. For 7 of 16 commits on `main` that needed skills for code or checks, the coordinator's session had not opened every skill that the commit needed. A script matched each commit to a session by its time, so a few matches may be wrong.

The new check refuses an edit or a commit by an agent that forgot to open a required skill. An agent can still open a skill and not follow it, and the check does not notice that.

In this task, a skill is open while its text is in the context of the agent. Opening the skill puts the text there. The skill closes when a session starts or is cleared, and when Claude Code compacts the context, which means that it replaces the context with a summary.

## Required skills

| File | Skills |
| --- | --- |
| Code in `src` | effect-v4, readable-functional-code, test-first, exact-and-total |
| Code in `src` that is not in the last commit | also decision-core-architecture |
| Code in `tools` | effect-v4, readable-functional-code, test-first, exact-and-total |
| Code in `test` | effect-v4, readable-functional-code, test-first |
| A file that defines a check | also gate-integrity |

Code is a file that ends in `.ts`, `.mts`, `.cts`, `.js`, `.mjs` or `.cjs`. These files define a check: everything in `tools/gates`, `.githooks` and `.github/workflows`, `eslint.config.js`, `eslint.layers.json`, `tsconfig.json`, `tsconfig.core.json`, `vitest.config.ts`, `package.json`, and `.claude/settings.json`. If several rows fit a file, it needs the skills of all of them.

Files that a `VENDORED.json` lists need no skill. Nobody may edit them, and another test compares their hashes.

A commit that needs a `Retrospective:` line also needs the retrospective skill. That skill must be open in the main agent at the commit, and the agent must have opened it after the last commit or merge of the session. The main agent is the one that the owner talks to. It can start subagents, and each has its own context.

## The log

The hooks of Claude Code write to `snoot-skills/<session>.jsonl` in the common Git directory, which all worktrees share. Each line is a JSON object with a `kind` and an `agent`, which is `null` for the main agent.

| `kind` | Event of Claude Code | Other fields and effect |
| --- | --- | --- |
| `started` | SessionStart, for each source | None |
| `reset` | SessionStart with the source `startup`, `clear` or `compact`, and PostCompact | Closes every skill of the agent |
| `opened` | PostToolUse of Skill or Read, and UserPromptExpansion | `skill`. The skill counts only after the next `batch` of the agent |
| `batch` | PostToolBatch, when a group of tool calls ends. After a slash command, the hook writes this line itself, right after `opened` | The skills that the agent opened before now count |
| `editing` | PreToolUse of Edit, Write or NotebookEdit, if the table covers the file and the hook allows the edit | `id` of the call, `path` from the root of the worktree, and `before`, Git's hash of the file, or `null` if there is none |
| `edited` | PostToolUse of the same tools | `id` of the call, and `after`, Git's hash of the file |
| `committed` | The post-commit and post-merge hooks of Git | None |

The hook writes `opened` in these cases:

- A Read returned the whole of `.claude/skills/<name>/SKILL.md` in a worktree of this repository. The hook resolves links before it compares the path.
- The agent called Skill, or the user typed a slash command, and `~/.claude/skills/<name>/SKILL.md` does not exist or has the same bytes as the copy in this repository. If both copies exist, Claude Code loads the personal one, which can differ from ours.

The hook counts a skill only after the next `batch`, because an agent can open a skill and edit a file in one message. The agent wrote that edit before it read the skill. In a trial on 2027-01-01, the Skill tool had finished before the hook of such an edit ran, so the order of the events does not show the problem.

## Check at the edit

The hook runs before each of the three editing tools. It allows a file outside this repository, and a file that the table does not cover. Otherwise it refuses the edit if the agent lacks a skill, and writes this, with one line for each missing skill:

```text
skills: src/domain/a.ts needs skills that you have not opened. Read each whole file, then edit in your next message:
  .claude/skills/effect-v4/SKILL.md
```

For the hook, a file is new if the last commit of the worktree does not have that file. If the log of the session has a line that the hook cannot read, the hook refuses each edit of a covered file, with the message for that case below.

In the settings, this is the command of the hook:

```sh
code=$(git -C "$CLAUDE_PROJECT_DIR" show HEAD:tools/gates/skill-log.ts HEAD:tools/gates/skill-hook.ts) || {
  echo "skills: the last commit does not have the code of this hook. Go back to a commit that has it, or ask the owner." >&2
  exit 1
}
node --input-type=module-typescript -e "$code
runHook({ damagedLog, editRefusal, fieldOf, missingSkills, parseLog, requiredSkills })"
```

So Claude Code runs the hook from the last commit, and not from the files on the disk. If an agent breaks the code of the hook during an edit, the committed hook still works, and the agent can repair the file. If somebody commits a bug in the hook, Claude Code may refuse every edit. The coordinator then repairs the file with a shell command, and opens the required skills before the commit. The command joins two files, because the hook does not fit in the 250 lines of one. `skill-log.ts` has the rules and imports nothing. `skill-hook.ts` reads the files, imports only from Node, and gets the rules as an argument.

On PreToolUse, the hook has `onFailure: "block"`. Claude Code then refuses the edit if the hook fails, or if the last commit does not have the code of the hook. In the second case, the command writes what to do. In a trial without this setting, the hook crashed and Claude Code made the edit. The other events do not have the setting, because there it would stop the agent or a slash command.

A hook of another event can fail before it writes its line. Without an `opened` or `batch` line, the skill does not count, so the hook refuses the next edit, and the agent opens the skill again. Without a `reset` line, the skills stay open in the log, and the hook allows an edit that it should refuse. So the hook writes `reset` at two events after a compaction.

## Check at the commit

Git's commit-msg hook does the whole check. In a trial with Git 2.50.1, it ran for a commit, an amended commit, a commit of one path, and a merge, and could see the other parent of a merge. It already checks the `Retrospective:` line.

The hook takes each staged file that the table covers. In a merge, it takes only the files that differ from every parent, as `tools/gates/check-commits.ts` does for commit messages. A file passes in one of two ways:

1. The mode of the file is the same as before, and the logs have a chain of edits from the content of the file in the last commit to the staged content. The edits can come from several sessions. The commit hook does not look at the skills again, because the edit hook logs only the edits that it allowed. A change through a shell command is in no log, and breaks the chain.
2. The required skills are open in the main agent of the session in which somebody commits.

The second way is for a file that a shell command changed, that Prettier reformatted, that Git merged from both sides, or that was moved or deleted. The coordinator opens the skills, and reviews the change against them.

The mode says, for example, whether Git may run a file. The logs do not have it, so a changed mode needs the second way. A new file has no old mode.

If a shell command changes a file, and a later edit brings back the earlier content, the next edit continues the chain from that content.

`CLAUDE_CODE_SESSION_ID` names the session. Without it, the Git hooks pass, because the owner also commits by hand. They ask for it in the shell, before they start the code of the check. So the owner can commit where no packages are installed, and while an agent has broken a file of the check.

The hook refuses a commit in these cases, and each case has a different message. In the first two cases, it refuses only if the table covers a staged file, or if the commit needs a `Retrospective:` line.

| Case | What the message says to do |
| --- | --- |
| The log of this session has no `started` | Start a new session of Claude Code in this repository |
| The log of this session has a line that the hook cannot read | Start a new session, and do not resume this one |
| The retrospective skill is not open, or was opened before the last commit | Read `.claude/skills/retrospective/SKILL.md` in the main agent, and look back at this commit |
| A file passes in neither way | Read each listed `SKILL.md` in the main agent, and review the file against it. Skills that a subagent reads do not count |
| The packages are not installed in this worktree. The hook refuses every commit by an agent there | Run `bun run setup` in this worktree, and commit again |
| The staged REVIEW.md has no section "Questions for the owner" | Restore the section |

If the log of another session has a line that the hook cannot read, the hook ignores that whole log.

When the check passes, the hook prints the section "Questions for the owner" of the staged REVIEW.md. The coordinator repeats those questions to the owner.

## Rulings

1. Owner, 2027-01-01: check both at the edit and at the commit.
2. Owner, 2027-01-01: the check runs only in hooks on the Mac. GitHub cannot see which skills an agent opened. The owner accepted this as an exception to the rule of the gate-integrity skill that hooks are never the only place a check runs.

## Libraries considered

- Found no library for checking that an agent opened a skill: the coordinator searched the web twice on 2027-01-01. The nearest tool, skill-developer, blocks one edit and cannot tell whether the skill was opened. Owner, 2027-01-01: "Yes."
- Write our own, not `effect`: its `Schema` could read the lines of the log, but the hook must also run where no packages are installed, and there the import failed in a trial. Owner, 2027-01-01: "Yes."
- Depend on `micromark`: Snoot already has this package, which reads headings as Markdown defines them, and the hook of a commit has to find a section of REVIEW.md. The commit-msg hook runs where the packages are installed. Owner, 2027-01-01: "Yes."
- Depend on `effect`: the last test below needs random histories. Two tests in `test/features` already use `Arbitrary` of this package for random inputs, so we do not need `fast-check`. Owner, 2027-01-01: "Yes."

## Blind spots

Write these in the header of the code:

- Only the commit-msg hook notices a change through a shell command.
- Git does not run the commit-msg hook for `git commit --no-verify`, a cherry-pick, or a rebase, or in a worktree whose branch does not have the hook yet. We have not tried `git am` or `git revert`.
- The Git hooks run the code on the disk, so an agent that changes the check also changes the check of its own commit.
- The commit-msg hook allows a commit by Codex, because Codex sets no Claude variable. A program that an agent starts inherits the variable, so a commit from there counts as a commit by that agent. Codex does not commit in this project.
- If a subagent commits, the commit-msg hook looks at the skills of the main agent.
- We have not seen a compaction that Claude Code starts by itself. If Claude Code compacts a subagent and sends no event that names the subagent, the skills of that subagent stay open in the log.
- Claude Code may remove old results of tools from the context, and the user may go back to an earlier message. We expect no event in either case, so the skills would stay open in the log. We have seen neither.
- An agent can write to the log.

## Tests

Compare the whole result or the whole message with a value written in the test. Each row passes with the finished code, and fails with its wrong program.

| Test | Wrong program |
| --- | --- |
| Each row of the table of skills, with each ending and each listed file, from a second copy of the table in the test | Leaves out one row, one ending or one file |
| `src/a.md` needs nothing | Looks only at the folder |
| A vendored file in `tools/lint` needs nothing | Does not read `VENDORED.json` |
| `opened`, and then an edit with no `batch` between them, is refused | Counts a skill at once |
| A `batch` of another agent does not count | Ignores `agent` in `batch` |
| `reset` of a subagent leaves the main agent's skills open | Resets every agent |
| SessionStart with `resume` or `fork` keeps the skills | Resets for each source |
| A Read of part of a skill does not count | Looks only at the path |
| A Read through `.agents/skills` counts | Compares the text of the path |
| A Read of a `SKILL.md` in another repository does not count | Looks only at the end of the path |
| A Skill call does not count if the personal copy differs | Looks only at the name |
| An edit of a file in a folder that does not exist yet is checked | Runs Git in the folder of the file |
| An edit outside the repository is allowed | Refuses a file that it cannot place |
| A new file, edited again after a reset without decision-core-architecture, is refused | Calls a file new if it is not on the disk |
| The hook refuses an edit if the log of this session is damaged | Passes over the line |
| The settings have the exact command for each event, and `onFailure` on PreToolUse alone | Leaves out `onFailure` |
| A working copy of the hook with a syntax error still allows an edit | Runs the file on the disk |
| The command fails if the last commit does not have the code | Starts Node with no code, which passes |
| A change by shell, and then an allowed edit, is refused at the commit | Looks only at the last edit |
| Two allowed edits by agents of two sessions pass | Reads only the log of this session |
| An edit in a linked worktree passes in the main one | Writes the log in the folder of the worktree |
| A shell change that a later edit reverts, and then an allowed edit, passes | Refuses after any shell change |
| A deleted file needs the skills of the main agent | Skips a file with no content |
| The hook refuses a changed file if only a subagent has the skills open | Looks at every agent |
| Each refusal in the table above, with its whole message, one test for each | Leaves out that case |
| If two staged files pass in neither way, the message lists both | Stops at the first file |
| A commit by a person passes while a file of the check is broken, and where no packages are installed | Starts the code before it asks who commits |
| A file that only became executable needs the skills of the main agent | Compares only the content |
| A commit of documents with no log passes | Refuses when there is no log |
| The hook allows a commit if only the log of another session has a bad line | Treats every log as the log of this session |
| An edit in the log of another session does not count if that log has a bad line | Reads the other lines of a log with a bad line |
| A clean merge with a bad file that differs from both sides is refused | Runs in pre-commit alone |
| A merge that takes whole files of one side passes | Compares only with the first parent |
| A second commit needs the retrospective skill again | Has no post-commit hook |
| A commit after a clean merge needs the retrospective skill again | Has no post-merge hook |

The refusal of an edit when the hook fails happens in Claude Code, so a test cannot show it. The live trial below does.

The last test compares the check with a second, simple version of the rules, which we call the reference. The reference tracks which skills are open in each agent, and shares no code with the check. The test makes 20,000 random histories of one file in `test`, with two sessions of two agents each. Each history has 2 to 12 of these steps, and at least one step changes the file:

| Step | Weight |
| --- | --- |
| An agent opens all the skills that the file needs, and its group of calls ends | 4 |
| An agent opens all but one | 1 |
| An agent opens the skills and edits in one message | 1 |
| An agent edits | 6 |
| A shell command changes the file | 1 |
| Claude Code compacts an agent | 1 |

After the last step, the test damages a line of one log in 1 of 20 histories. Each edit and each shell command gives the file new content.

For each history, the reference decides which edits the hook refuses, and a refused edit leaves the file as it was. At the end, the reference decides whether the commit passes, and in which way. The test gives the same events to the code of the hook, and then gives the text of the logs to the code of the commit. Both versions must refuse the same edits and give the same result for the commit.

Among the 20,000 histories, each of these must occur at least 500 times:

- a refused edit
- a commit that passes only by a chain of one edit
- a commit that passes only by a longer chain
- a commit that passes only because of the skills of the main agent
- a refused commit

If one of them occurs less often, change the weights and not the 500. The coordinator also runs this test with each of these wrong programs from the table, and the test must fail each time:

- Counts a skill at once
- Ignores `agent` in `batch`
- Resets every agent
- Looks only at the last edit
- Reads only the log of this session
- Looks at every agent
- Treats every log as the log of this session
- Reads the other lines of a log with a bad line

The random histories do not have content that returns, several files, resumed sessions, or merges. The table has a test for each.

## Rules

- The decisions are pure functions. Only the code around them reads files, writes the log or starts Git.
- Each file has at most 250 lines. Do not add a package, and do not loosen a check or a test.
- Load gate-integrity and the skills that the table gives for `tools` before you write.
- All tests run on GitHub.
- Commit the code of the hook before the settings that start it. Until the code is in the last commit, the hook refuses every edit.

## Done when

- `bun run verify` ends with `success` on GitHub, and the coordinator has run each row of the table against its wrong program there.
- An agent that did not write the code has reviewed the code, and the coordinator has fixed what that agent found.
- In Claude Code on the Mac, an edit without the skills is refused, and passes after they are opened. Claude Code also refuses an edit if the hook fails.
- The coordinator has watched Claude Code compact the main agent and a subagent by itself. After each compaction, the log shows the skills as closed. If it does not, the coordinator has corrected the entry on compaction under "Blind spots".
- The owner has approved the cost of one small Tarlatan launch, and the launch shows that the hooks run there, and that Tarlatan accepts the log in the Git directory.
- AGENTS.md says what the check does, and REVIEW.md records the decisions. The owner has accepted both texts.
