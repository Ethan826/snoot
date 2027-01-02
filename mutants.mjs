// node mutants.mjs check | node mutants.mjs run SHARD COUNT
import { readFileSync, writeFileSync, appendFileSync } from "node:fs"
import { spawnSync } from "node:child_process"
const L="skill-log",H="skill-hook",C="skill-commit",K="check-skills",P="skill-project",G="staged",O="owner-questions"
const M=[]
const m=(name,file,from,to,tests,want)=>M.push({name,file,from,to,tests:[tests].flat(),want:[want].flat()})
const model=[["skill-model"],"agrees with the reference"]
// table
const end='/\\.[mc]?[jt]s$/'
m("no .cts/.cjs",L,end,'/\\.m?[jt]s$/',L,["ends in .cts","ends in .cjs"])
m("no .mts/.mjs",L,end,'/\\.c?[jt]s$/',L,["ends in .mts","ends in .mjs"])
m("no .js",L,end,'/\\.[mc]?ts$/',L,"ends in .js")
m("no .ts",L,end,'/\\.[mc]?js$/',L,"ends in .ts")
m("tsx too",L,end,'/\\.[mc]?[jt]sx?$/',L,"wants nothing for src/a.tsx")
for(const [part,path] of [["tools\\/gates\\/.*|","tools/gates/recursion.sh"],["\\.githooks\\/.*|",".githooks/commit-msg"],["\\.github\\/workflows\\/.*|",".github/workflows/check.yml"],["eslint\\.config\\.js|","eslint.config.js"],["eslint\\.layers\\.json|","eslint.layers.json"],["(?:\\.core)?","tsconfig.core.json"],["tsconfig(?:\\.core)?\\.json|","tsconfig.json"],["vitest\\.config\\.ts|","vitest.config.ts"],["package\\.json|","package.json"],["|\\.claude\\/settings\\.json",".claude/settings.json"]])
  m("no "+path,L,part,"",L,"wants gate-integrity for "+path)
m("check files anywhere",L,"/^(?:tools\\/gates","/(?:tools\\/gates",L,"wants nothing for docs/package.json")
m("no src for code",L,'[codeIn("src") || codeIn("tools") || codeIn("test"), forCode]','[codeIn("tools") || codeIn("test"), forCode]',L,"ends in .ts")
m("no tools for code",L,'[codeIn("src") || codeIn("tools") || codeIn("test"), forCode]','[codeIn("src") || codeIn("test"), forCode]',L,"ends in .ts")
m("no test for code",L,'[codeIn("src") || codeIn("tools") || codeIn("test"), forCode]','[codeIn("src") || codeIn("tools"), forCode]',L,"ends in .ts")
m("no exact-and-total in tools",L,'[codeIn("src") || codeIn("tools"), ["exact-and-total"]]','[codeIn("src"), ["exact-and-total"]]',L,"ends in .ts")
m("no exact-and-total in src",L,'[codeIn("src") || codeIn("tools"), ["exact-and-total"]]','[codeIn("tools"), ["exact-and-total"]]',L,"ends in .ts")
m("no row for a new file",L,'["decision-core-architecture"]','[]',L,"ends in .ts")
m("architecture for old files",L,'codeIn("src") && isNew','codeIn("src")',L,"ends in .ts")
m("folder only",L,'isCode.test(path) && path','path',L,"wants nothing for src/a.md")
m("ending only",L,'isCode.test(path) && path.startsWith(`${folder}/`)','isCode.test(path)',L,"wants nothing for docs/a.ts")
m("folder without slash",L,'`${folder}/`','folder',L,"wants nothing for srcs/a.ts")
// fold
const f=".filter((event) => event.agent === agent)"
for(const [n,to,t] of [["counts at once",null,"counts a skill after the next group"],["ignores agent in batch",'.filter((event) => event.agent === agent || event.kind === "batch")',"after the group of another agent"],["resets every agent",'.filter((event) => event.agent === agent || event.kind === "reset")',"closes the skills of the agent that a reset names"]]){
  const a=to===null?["waiting.add(event.skill)","open.add(event.skill)"]:[f,to]
  m(n,L,...a,L,t); m(n+" (model)",L,...a,...model)}
m("reset keeps waiting skills",L,'if (event.kind === "batch" || event.kind === "reset") waiting.clear()','if (event.kind === "batch") waiting.clear()',L,"forgets a skill that was opened right before")
m("batch keeps waiting... closes old",L,'if (event.kind === "batch") waiting','if (event.kind === "batch") open.clear(), waiting',L,"keeps a skill open through later groups")
m("parse: last line may be cut",L,'lines.at(-1) === "" && ','',L,"a last line with no end")
m("parse: any agent",L,'const hasAgent = isText("agent") || isNull("agent")','const hasAgent = true',L,["a missing agent","an agent that is a number"])
m("parse: no before",L,'return hasAgent && hasBefore &&','return hasAgent &&',L,"a missing earlier hash")
m("parse: fields unchecked",L,'?.every(isText)','',L,["a missing skill","a missing path","a missing hash"])
// hook
m("resume resets",H,'["resume", "fork"]','["fork"]',"skill-opened","keeps the skills at a resume")
m("PostCompact ignored",H,'return [{ kind: "reset", agent }]','return []',"skill-opened","has the compaction of the agent")
m("part from the start",H,'part("startLine") === 1 && part("numLines") === part("totalLines")','part("startLine") === 1',"skill-opened","is not a part of a file, { numLines: 2")
m("part to the end",H,'part("startLine") === 1 && part("numLines") === part("totalLines")','Number(part("startLine")) + Number(part("numLines")) - 1 === part("totalLines")',"skill-opened","is not a part of a file, { numLines: 3")
m("links as text",H,"const real = realpathSync.native(found)","const real = found","skill-opened","read through a link")
m("any repository",H,"isDone && common === shared","isDone","skill-opened","is not a file of another repository")
m("failed Skill call",H,"return isLoaded && skill !== undefined","return skill !== undefined","skill-opened","failed to load")
m("personal copy unseen",H,"!existsSync(personal) || readFileSync(ours).equals(readFileSync(personal))","true || personal === ours","skill-opened","is not a personal copy")
m("any command",H,"|| !existsSync(ours)) return false",") return false","skill-opened","is not a command that is no skill")
m("command waits",H,'[...opened(call, skill), { kind: "batch", agent }]','opened(call, skill)',"skill-opened","which counts at once")
m("Git in the folder of the file",H,"while (!existsSync(found)) found = dirname(found)","","skill-hook","folder that does not exist yet")
m("outside is an error",H,"if (!isDone && !isOutside.test(stderr))","if (!isDone)","skill-hook","is allowed outside the repository")
m("new if not on disk",H,'!gitIn(root, "cat-file", "-e", `HEAD:${path}`).isDone',"!existsSync(join(root, path))","skill-hook","calls a file new until")
m("vendored not read (edit)",H,"&& !isVendored(call.rules, root, path)","","skill-hook","is allowed without a line in the log")
m("vendored folder",H,'return rules.fieldOf(files, parts.slice(index).join("/")) !== undefined',"return files !== undefined","skill-hook","beside the vendored ones")
m("damaged log passed over",H,"const events = rules.parseLog(text)","const events = rules.parseLog(text) ?? []","skill-hook","is refused if the log is damaged")
m("agent ignored",H,'const agent = typeof named === "string" ? named : null',"const agent = null","skill-hook","judged by the skills of its own agent")
m("notebook path unread",H,'named ?? textAt(call, "tool_input", "notebook_path")','named ?? "/nowhere"',"skill-hook","is checked for a notebook")
m("hash of the path alone",H,'"hash-object", `--path=${path}`, "--", real','"hash-object", "--", join(root, "REVIEW.md")',"skill-hook","is refused until the skills are open")
m("lines in two writes",H,'appendFileSync(file, events.map((e) => `${JSON.stringify(e)}\\n`).join(""))','events.forEach((e) => { const old = existsSync(file) ? readFileSync(file, "utf8") : ""; appendFileSync(file + ".x", old); writeFileSync(file, `${old}${JSON.stringify(e)}\\n`) })',"skill-opened","has whole lines when")
m("runs the file on the disk",P,'git -C "$CLAUDE_PROJECT_DIR" show HEAD:tools/gates/skill-log.ts HEAD:tools/gates/skill-hook.ts','cd "$CLAUDE_PROJECT_DIR" && cat tools/gates/skill-log.ts tools/gates/skill-hook.ts',"skill-hook","broken on the disk")
m("starts Node with no code",P,"skill-hook.ts) && node","skill-hook.ts); node","skill-hook","fails if the last commit")
// commit
const ex="return change.after !== null && reached.has(change.after)"
const both=(n,file,from,to,tests,want)=>{m(n,file,from,to,tests,want);m(n+" (model)",file,from,to,...model)}
both("last edit only",C,ex,"return change.after !== null && ours.at(-1)?.after === change.after",C,"refuses an edit after a change by a shell")
both("own session only",C,"const logs = [log, ...others.map((text) => parseLog(text) ?? [])]","const logs = [log, ...others.slice(0, 0).map((text) => parseLog(text) ?? [])]",C,"chain of edits from two sessions")
m("refuses after any shell change",C,ex,ex+" && ours.at(0)?.before === change.before",C,"took back a shell change")
m("any path",C,"edits.filter(({ path }) => path === change.path)","edits.filter(({ path }) => path !== null)",C,"does not use an edit of another file")
m("one round only",C,"while (size < reached.size) {","for (const _ of [1]) {",C,"chain of edits from two sessions")
m("ids joined across logs",C,"const edits = logs.flatMap(editsIn)","const edits = editsIn(logs.flat())",C,"two edits of different sessions with one id")
m("deleted file skipped",C,"(change) =>\n      !change.required","(change) =>\n      change.after !== null\n      && !change.required",C,"refuses a deletion")
both("every agent",C,"const open = openSkills(log, null)",'const open = new Set(log.flatMap((e) => (e.kind === "opened" ? [e.skill] : [])))',C,"only a subagent has the skills")
m("first file only",C,"refusal(refused)","refusal(refused.slice(0, 1))",C,"lists each file")
m("no early pass",C,"if (changes.length === 0 && !needsRetrospective) return []","",C,"commit of other files with no log")
m("no log passes",C,"if (own === undefined) return [notStarted]","if (own === undefined) return []",C,"if the hooks did not start")
m("no started passes",C,'if (!log.some(({ kind }) => kind === "started")) return [notStarted]',"",C,"if the hooks did not start")
m("damaged own log passes",C,"if (log === undefined) return [damagedLog]","if (log === undefined) return []",C,"log of the session is damaged")
m("no retrospective passes",C,"needsRetrospective && !lookedBack(log)","false",C,"wants the skill open in the main agent")
m("refused file passes",C,"refused.length > 0","false",C,"refuses a deletion")
both("every log is this one",C,"const edits = logs","if (others.some((text) => parseLog(text) === undefined)) return [damagedLog]\n  const edits = logs",C,"only the log of another session is damaged")
both("other lines of a bad log",C,"parseLog(text) ?? []",'text.split("\\n").flatMap((l) => parseLog(`${l}\\n`) ?? [])',C,"does not use an edit in a damaged log")
m("committed ignored",C,"log.slice(last + 1)","log.slice(last - last)",C,"wants the skill again after a commit")
// Git
m("log in the worktree",H,'answerOf(folder, ...absolute, "--git-common-dir")','answerOf(folder, ...absolute, "--git-dir")',K,"in a linked worktree uses the log")
m("questions lost passes",K,"[lostQuestions]","[]",K,"REVIEW.md has lost the section")
m("vendored not read (commit)",K,"    .filter(({ path }) => !isVendored({ fieldOf }, root, path))\n","",K,"of a vendored file")
m("person refused",K,'process.env["CLAUDE_CODE_SESSION_ID"]','process.env["CLAUDE_CODE_SESSION_ID"] ?? "person"',K,"by a person passes")
m("one parent only",G,"others.every((paths) => paths.has(path))","others.length >= 0 && path !== null",K,"takes a whole file of one side")
m("pre-commit alone",P,'"commit-msg":','"pre-commit":',K,"that joins both sides")
m("no post-commit",P,'  "post-commit": "exec node tools/gates/check-skills.ts committed",\n',"",K,"again after another commit")
m("no post-merge",P,'  "post-merge": "exec node tools/gates/check-skills.ts committed",\n',"",K,"closes the retrospective")
m("bad session name",H,"if (!/^[\\w-]+$/.test(session)) throw new Error(`bad session: ${session}`)","",K,"no file name")
m("questions end at any heading",O,"!/^###/.test(text)","text !== null",O,"its smaller headings")
m("questions by text",O,"const first = headings.findIndex(({ text }) => text.trimEnd() === title)\n  const start = headings.at(first)","const first = page.includes(title) ? 0 : -1\n  const start = headings.at(0) ?? { text: title, offset: 0 }",O,"only a fence has the heading")

const at=(x)=>`tools/gates/${x}.ts`
const apply=(x)=>{const s=readFileSync(at(x.file),"utf8");const n=s.split(x.from).length-1;if(n!==1)throw new Error(`${x.name}: found ${n} times`);return [s,s.replace(x.from,()=>x.to)]}
const [mode,shard,count]=process.argv.slice(2)
if(mode==="check"){let bad=0;for(const x of M)try{apply(x)}catch(e){bad++;console.log(e.message)};console.log(M.length,"mutants,",bad,"do not apply")}
else{let bad=0;M.splice(0,M.length,...M.filter(x=>x.tests.includes("skill-model")||x.name==="ignores agent in batch"))
  for(const x of M.filter((_,i)=>i%Number(count)===Number(shard))){
    const [old,now]=apply(x);writeFileSync(at(x.file),now)
    spawnSync("bunx",["vitest","run",...x.tests.map(t=>`tools/gates/${t}.test.ts`),"--reporter=json","--outputFile=/tmp/out.json"],{encoding:"utf8"})
    writeFileSync(at(x.file),old)
    const r=JSON.parse(readFileSync("/tmp/out.json","utf8"));const fails=r.testResults.flatMap(t=>t.assertionResults).filter(a=>a.status==="failed")
    const hits=x.want.map(w=>fails.find(a=>a.fullName.includes(w)))
    const ok=hits.every(h=>h&&/^AssertionError/.test(h.failureMessages[0]));if(!ok)bad++
    console.log(`${ok?"CAUGHT":"MISSED"} ${x.name} | ${fails.length} failed | ${hits.map(h=>h?h.failureMessages[0].split("\n")[0].slice(0,150):"wanted test did not fail").join(" ; ")}`)
  }
  console.log("missed:",bad);process.exitCode=bad>0?1:0}
