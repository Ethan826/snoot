import { execFileSync, spawnSync } from "node:child_process"
import { chmodSync, cpSync, existsSync } from "node:fs"
import { mkdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { plant, repository, temporaryFolder } from "./planted.ts"

/** The command of each hook in `.claude/settings.json`, which a test compares. */
export const hookCommand = [
  'code=$(git -C "$CLAUDE_PROJECT_DIR" show HEAD:tools/gates/skill-log.ts HEAD:tools/gates/skill-hook.ts) || {',
  '  echo "skills: the last commit does not have the code of this hook. Go back to a commit that has it, or ask the owner." >&2',
  '  exit 1',
  '}',
  'node --input-type=module-typescript -e "$code',
  'runHook({ damagedLog, editRefusal, fieldOf, missingSkills, parseLog, requiredSkills })"',
].join("\n")

/** Without this variable, a person commits, and the check does not start. */
const onlyInSession = '[ -n "$CLAUDE_CODE_SESSION_ID" ] || exit 0'
const logCommit = `${onlyInSession}\nexec node tools/gates/check-skills.ts committed`

/** The hooks of Git that run the check, which a test compares with the files. */
export const gitHooks = {
  "commit-msg": [
    'node tools/gates/check-commits.ts "$1" || exit 1',
    onlyInSession,
    'exec node tools/gates/check-skills.ts message "$1"',
  ].join("\n"),
  "post-commit": logCommit,
  "post-merge": logCommit,
}

export const skillText = (name: string) => `# ${name}\n\nDo this.\n`

const gates = join(repository, "tools/gates")

const skills = [
  "effect-v4",
  "readable-functional-code",
  "test-first",
  "exact-and-total",
  "decision-core-architecture",
  "gate-integrity",
  "retrospective",
]

const firstFiles = {
  ...Object.fromEntries(
    skills.map((name) => [`.claude/skills/${name}/SKILL.md`, skillText(name)]),
  ),
  "REVIEW.md": "# R\n\n## Questions for the owner\n\n- One?\n\n## Next\n",
  "test/a.ts": "A\n",
  "tools/lint/VENDORED.json": '{ "files": { "copy.ts": "hash" } }\n',
  "tools/lint/copy.ts": "copy\n",
}

const identity = [
  ...["-c", "user.name=T", "-c", "user.email=t@example.com"],
  ...["-c", "commit.gpgsign=false"],
]

type Facts = Readonly<Record<string, unknown>>

/** A repository with the hooks of Snoot, and a home folder beside it. */
export const skillProject = () => {
  const { root: folder, remove } = temporaryFolder()
  const root = join(folder, "project")
  const home = join(folder, "home")
  const git = (...args: ReadonlyArray<string>) =>
    execFileSync("git", [...identity, ...args], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
  const write = (files: Readonly<Record<string, string>>) => plant(root, files)
  plant(home, { "notes.txt": "" })
  write(firstFiles)
  mkdirSync(join(root, "tools/gates"), { recursive: true })
  const hookFiles = ["skill-log.ts", "skill-hook.ts"]
  hookFiles.forEach((name) =>
    cpSync(join(gates, name), join(root, "tools/gates", name)),
  )
  git("init", "-q", "-b", "main")
  git("add", "--all")
  git("commit", "-q", "-m", "docs: start")

  /** Gives an event to the hook, as Claude Code does. */
  const hook = (event: string, facts: Facts = {}, session = "s1") => {
    const { status, stderr } = spawnSync("sh", ["-c", hookCommand], {
      cwd: folder,
      encoding: "utf8",
      env: { PATH: process.env["PATH"], HOME: home, CLAUDE_PROJECT_DIR: root },
      input: JSON.stringify({
        session_id: session,
        hook_event_name: event,
        ...facts,
      }),
    })
    return { status, stderr }
  }
  const logPath = (session = "s1") =>
    join(root, `.git/snoot-skills/${session}.jsonl`)
  const log = (session = "s1"): ReadonlyArray<Facts> =>
    existsSync(logPath(session))
      ? readFileSync(logPath(session), "utf8")
          .trimEnd()
          .split("\n")
          .map((line) => JSON.parse(line))
      : []
  /** Reads a whole file with the Read tool. */
  const read = (path: string, facts: Facts = {}) =>
    hook("PostToolUse", {
      tool_name: "Read",
      tool_input: { file_path: path },
      tool_response: {
        type: "text",
        file: { filePath: path, numLines: 4, startLine: 1, totalLines: 4 },
      },
      ...facts,
    })
  const open = (...names: ReadonlyArray<string>) => {
    names.forEach((name) => read(join(root, `.claude/skills/${name}/SKILL.md`)))
    hook("PostToolBatch")
  }
  const askToEdit = (path: string, facts: Facts = {}) =>
    hook("PreToolUse", {
      tool_name: "Edit",
      tool_use_id: "t1",
      tool_input: { file_path: path },
      ...facts,
    })
  /** Edits a file as an agent does, with both events of the tool. */
  const edit = (path: string, text: string, top = root) => {
    const file = join(top, path)
    const { status, stderr } = askToEdit(file)
    if (status !== 0) return { status, stderr }
    plant(top, { [path]: text })
    return hook("PostToolUse", {
      tool_name: "Edit",
      tool_use_id: "t1",
      tool_input: { file_path: file },
    })
  }
  /**
   * Runs Git with the hooks, as an agent does in a session of Claude Code. The
   * code of the check comes from the folder `code`.
   */
  const gitAs = (
    session: string | undefined,
    args: ReadonlyArray<string>,
    top = root,
    code = gates,
  ) => {
    Object.entries(gitHooks).forEach(([name, command]) => {
      const text = command.replaceAll("tools/gates", code)
      plant(folder, { [`hooks/${name}`]: `#!/bin/sh\n${text}\n` })
      chmodSync(join(folder, "hooks", name), 0o755)
    })
    const hooks = ["-c", `core.hooksPath=${join(folder, "hooks")}`]
    const { status, stdout, stderr } = spawnSync(
      "git",
      [...identity, ...hooks, ...args],
      {
        cwd: top,
        encoding: "utf8",
        env: {
          PATH: process.env["PATH"],
          HOME: home,
          ...(session === undefined ? {} : { CLAUDE_CODE_SESSION_ID: session }),
        },
      },
    )
    return { status, output: `${stdout}${stderr}` }
  }
  const shown = { hook, log, logPath, read, open, askToEdit, edit }
  return { ...shown, gitAs, folder, root, home, git, write, remove }
}
