// Is a TypeScript 7.1 snapshot current, and do its contents show it?
// node research/freshness.mjs <buffer|disk|config|unannounced> <none|fence> <trials>
import { spawn } from "node:child_process"
import { mkdtempSync, writeFileSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { fileURLToPath, pathToFileURL } from "node:url"
const ts = fileURLToPath(new URL("../node_modules/typescript", import.meta.url))
const { API } = await import(ts + "/dist/api/async/api.js")
const [scenario, mode, trials] = [
  process.argv[2],
  process.argv[3],
  Number(process.argv[4]),
]
const dir = realpathSync(mkdtempSync(tmpdir() + "/fresh-"))
const p = (n) => dir + "/" + n,
  uri = (n) => pathToFileURL(p(n)).href
const filler = Array.from(
  { length: 3000 },
  (_, i) => `export interface F${i} { a${i}: F${(i + 1) % 3000} }`,
).join("\n")
const dep = (i) => `export const v = { k${i}: 1 }\n${filler}\n`
const config = (strict) =>
  JSON.stringify({
    compilerOptions: { strict, module: "nodenext", noEmit: true, types: [] },
    include: ["*.ts"],
  })
const main = `import { v } from "./dep.js"\nexport const n: string = null\nv.`
writeFileSync(p("package.json"), '{"type":"module"}')
writeFileSync(p("tsconfig.json"), config(false))
writeFileSync(p("dep.ts"), dep(0))
writeFileSync(p("main.ts"), main)
const proc = spawn("node", [ts + "/bin/tsc", "--lsp", "--stdio"], {
  cwd: dir,
  stdio: ["pipe", "pipe", "ignore"],
})
let buf = Buffer.alloc(0),
  id = 0
const pending = new Map()
let watchers = 0
const send = (d) => {
  const m = JSON.stringify({ jsonrpc: "2.0", ...d })
  proc.stdin.write(`Content-Length: ${Buffer.byteLength(m)}\r\n\r\n${m}`)
}
const req = (method, params) =>
  new Promise((ok, no) => {
    pending.set(++id, (m) =>
      m.error ? no(new Error(JSON.stringify(m.error))) : ok(m.result),
    )
    send({ method, params, id })
  })
proc.stdout.on("data", (b) => {
  buf = Buffer.concat([buf, b])
  for (;;) {
    const i = buf.indexOf("\r\n\r\n")
    if (i < 0) return
    const end =
      i
      + 4
      + Number(/Content-Length: (\d+)/i.exec(buf.slice(0, i).toString())[1])
    if (buf.length < end) return
    const m = JSON.parse(buf.slice(i + 4, end))
    buf = buf.slice(end)
    if (m.method && m.id != null) {
      if (m.method === "client/registerCapability") watchers++
      send({
        id: m.id,
        result:
          m.method === "workspace/configuration"
            ? m.params.items.map(() => null)
            : null,
      })
    } else pending.get(m.id)?.(m)
  }
})
const out = {
  scenario,
  mode,
  trials: 0,
  stale: 0,
  staleAfter50ms: 0,
  disagree: 0,
  controlRefused: 0,
  errors: {},
}
const finish = (extra = {}) => {
  console.log(JSON.stringify({ ...out, watchers, ...extra }))
  proc.kill()
  rmSync(dir, { recursive: true, force: true })
  process.exit()
}
setTimeout(() => finish({ timedOut: true }), 45000)
try {
  await req("initialize", {
    processId: process.pid,
    rootUri: pathToFileURL(dir).href,
    workspaceFolders: [{ uri: pathToFileURL(dir).href, name: "x" }],
    capabilities: {
      workspace: {
        didChangeWatchedFiles: { dynamicRegistration: true },
        configuration: true,
      },
    },
  })
  send({ method: "initialized", params: {} })
  const open = (n, text) =>
    send({
      method: "textDocument/didOpen",
      params: {
        textDocument: {
          uri: uri(n),
          languageId: "typescript",
          version: 1,
          text,
        },
      },
    })
  open("main.ts", main)
  if (scenario === "buffer") open("dep.ts", dep(0))
  await req("textDocument/hover", {
    textDocument: { uri: uri("main.ts") },
    position: { line: 1, character: 14 },
  })
  const api = await API.fromLSPConnection({
    pipe: (await req("custom/initializeAPISession", {})).pipe,
  })
  const change = (i) => {
    if (scenario === "buffer")
      return send({
        method: "textDocument/didChange",
        params: {
          textDocument: { uri: uri("dep.ts"), version: i + 1 },
          contentChanges: [{ text: dep(i) }],
        },
      })
    const file = scenario === "config" ? "tsconfig.json" : "dep.ts"
    writeFileSync(p(file), scenario === "config" ? config(i % 2 === 1) : dep(i))
    if (scenario !== "unannounced")
      send({
        method: "workspace/didChangeWatchedFiles",
        params: { changes: [{ uri: uri(file), type: 2 }] },
      })
  }
  // evidence: contents of the snapshot. answer: what the checker says.
  const inspect = async (snap, i) => {
    const project = await snap.getDefaultProjectForFile(p("main.ts"))
    if (scenario === "config") {
      const want = i % 2 === 1
      const codes = (
        await project.program.getSemanticDiagnostics(p("main.ts"))
      ).map((d) => d.code)
      return {
        evidence: !!project.program.getCompilerOptions().strict === want,
        answer: codes.includes(2322) === want,
      }
    }
    const text = (await project.program.getSourceFile(p("dep.ts")))?.text
    const names =
      (
        await project.languageService.getCompletionsAtPosition(
          p("main.ts"),
          main.length,
        )
      )?.entries.map((e) => e.name) ?? []
    return { evidence: text === dep(i), answer: names.includes("k" + i) }
  }
  for (let i = 1; i <= trials; i++) {
    const old = await api.getCurrentLanguageServerSnapshot()
    change(i)
    if (mode === "fence")
      await req("textDocument/hover", {
        textDocument: { uri: uri("main.ts") },
        position: { line: 1, character: 14 },
      })
    const snap = await api.getCurrentLanguageServerSnapshot()
    const now = await inspect(snap, i),
      control = await inspect(old, i)
    out.trials++
    if (!now.answer) out.stale++
    if (now.evidence !== now.answer) out.disagree++
    if (!control.evidence && !control.answer) out.controlRefused++
    if (!now.answer) {
      await new Promise((r) => setTimeout(r, 50))
      const again = await api.getCurrentLanguageServerSnapshot()
      if (!(await inspect(again, i)).answer) out.staleAfter50ms++
      await again.dispose()
    }
    await snap.dispose()
    await old.dispose()
  }
  finish()
} catch (e) {
  finish({ error: String(e.stack ?? e).slice(0, 400) })
}
