// Harder cases for research/freshness.mjs.
// node research/freshness-hard.mjs <otherProject|burst|added> none <trials>
import { spawn } from "node:child_process"
import {
  mkdtempSync,
  writeFileSync,
  realpathSync,
  rmSync,
  mkdirSync,
} from "node:fs"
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

const config = JSON.stringify({
  compilerOptions: {
    strict: true,
    module: "nodenext",
    noEmit: true,
    types: [],
  },
  include: ["*.ts"],
})
const put = (n, t) => {
  mkdirSync(p(n).replace(/\/[^/]*$/, ""), { recursive: true })
  writeFileSync(p(n), t)
}
const dep = (i) => `export const v = { k${i}: 1 }\n`
const main =
  scenario === "added"
    ? Array.from(
        { length: trials + 1 },
        (_, i) => `import * as m${i} from "./new${i}.js"`,
      ).join("\n")
    : 'import { v } from "./dep.js"\nv.'
put("package.json", '{"type":"module"}')
for (const d of ["a", "b"]) {
  put(d + "/tsconfig.json", config)
  put(d + "/other.ts", "export const o = 1\n")
}
put("a/main.ts", main)
put("a/dep.ts", dep(0))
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

const out = { scenario, trials: 0, stale: 0, disagree: 0 }
const finish = (extra = {}) => {
  console.log(JSON.stringify({ ...out, ...extra }))
  proc.kill()
  rmSync(dir, { recursive: true, force: true })
  process.exit()
}
setTimeout(() => finish({ timedOut: true }), 40000)
const hover = (n) =>
  req("textDocument/hover", {
    textDocument: { uri: uri(n) },
    position: { line: 0, character: 14 },
  })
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
  open("a/main.ts", main)
  open("a/dep.ts", dep(0))
  open("b/other.ts", "export const o = 1\n")
  await hover("a/main.ts")
  await hover("b/other.ts")
  const api = await API.fromLSPConnection({
    pipe: (await req("custom/initializeAPISession", {})).pipe,
  })
  let version = 1
  const edit = (i) =>
    send({
      method: "textDocument/didChange",
      params: {
        textDocument: { uri: uri("a/dep.ts"), version: ++version },
        contentChanges: [{ text: dep(i) }],
      },
    })
  for (let i = 1; i <= trials; i++) {
    let want = i
    if (scenario === "otherProject") {
      edit(i)
      await hover("b/other.ts")
    }
    if (scenario === "burst") {
      edit(i * 10)
      const f = hover("a/main.ts")
      for (let k = 1; k <= 5; k++) edit((want = i * 10 + k))
      await f
    }
    if (scenario === "added") {
      put(`a/new${i}.ts`, "export const x = 1\n")
      send({
        method: "workspace/didChangeWatchedFiles",
        params: { changes: [{ uri: uri(`a/new${i}.ts`), type: 1 }] },
      })
      await hover("a/main.ts")
    }
    const snap = await api.getCurrentLanguageServerSnapshot(),
      project = await snap.getDefaultProjectForFile(p("a/main.ts"))
    let evidence, answer
    if (scenario === "added") {
      evidence = (await project.program.getSourceFileNames()).includes(
        p(`a/new${i}.ts`),
      )
      const missing = (
        await project.program.getSemanticDiagnostics(p("a/main.ts"))
      ).filter((d) => d.code === 2307).length
      answer = missing === trials + 1 - i
    } else {
      evidence =
        (await project.program.getSourceFile(p("a/dep.ts")))?.text === dep(want)
      answer = (
        (
          await project.languageService.getCompletionsAtPosition(
            p("a/main.ts"),
            main.length,
          )
        )?.entries.map((e) => e.name) ?? []
      ).includes("k" + want)
    }
    out.trials++
    if (!answer) out.stale++
    if (evidence !== answer) out.disagree++
    await snap.dispose()
  }
  finish()
} catch (e) {
  finish({ error: String(e.stack ?? e).slice(0, 400) })
}
