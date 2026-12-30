// Which layer may import which, for source files and for their tests.
//
// The vendored lint bundle also checks the layer table, but only for files in
// src, and it cannot tell a type-only import from a value. This rule adds
// both. A file in test/<layer> may import what that layer may, and the layer
// itself.
//
// Blind spot: it reads the path as written, so an import through a package
// name or a path alias escapes it. Snoot has neither for its own layers.
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"

const table = JSON.parse(
  readFileSync(new URL("../../eslint.layers.json", import.meta.url), "utf8"),
)

/** Edges that allow types only. */
const typeOnly = { format: ["features"], facade: ["domain"] }

const layerAt = (path) => {
  const layer = /[\\/](?:src|test)[\\/](\w+)[\\/]/.exec(path)?.[1]
  return layer !== undefined && Object.hasOwn(table, layer) ? layer : undefined
}

const isTypeOnly = (node) => {
  const specifiers = node.specifiers ?? []
  const kind = node.importKind ?? node.exportKind
  const kindOf = (each) => each.importKind ?? each.exportKind
  return (
    kind === "type"
    || (specifiers.length > 0
      && specifiers.every((each) => kindOf(each) === "type"))
  )
}

export const layerEdges = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      edge: "{{from}} may not import {{to}}.",
      value: "{{from}} may import only types from {{to}}.",
    },
  },
  create(context) {
    const from = layerAt(context.filename)
    if (from === undefined) return {}
    const check = (node, source) => {
      if (typeof source !== "string" || !source.startsWith(".")) return
      const to = layerAt(resolve(dirname(context.filename), source))
      if (to === undefined || to === from) return
      const data = { from, to }
      if (!table[from].includes(to)) {
        context.report({ node, messageId: "edge", data })
      } else if (typeOnly[from]?.includes(to) && !isTypeOnly(node)) {
        context.report({ node, messageId: "value", data })
      }
    }
    return {
      ImportDeclaration: (node) => check(node, node.source.value),
      ExportNamedDeclaration: (node) => check(node, node.source?.value),
      ExportAllDeclaration: (node) => check(node, node.source.value),
      ImportExpression: (node) => check(node, node.source.value),
    }
  },
}
