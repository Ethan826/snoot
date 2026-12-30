import { writeFileSync } from "node:fs"
const is = Object.is,
  isArray = Array.isArray,
  keys = Object.keys,
  proto = Object.getPrototypeOf,
  P = Object.prototype,
  str = JSON.stringify,
  own = Object.hasOwn,
  write = writeFileSync
const same = (a, b) => {
  if (is(a, b)) return "equal"
  if (typeof a !== "object" || typeof b !== "object" || !a || !b)
    return "unequal"
  const plain = (v) => isArray(v) || proto(v) === P || proto(v) === null
  if (!plain(a) || !plain(b)) return "unsupported"
  if (isArray(a) !== isArray(b) || keys(a).length !== keys(b).length)
    return "unequal"
  for (const k of keys(a)) {
    if (!own(b, k)) return "unequal"
    const r = same(a[k], b[k])
    if (r !== "equal") return r
  }
  return "equal"
}
export const start = (path) => {
  const results = []
  let done = false
  return {
    compare: (n, a, b) => {
      results[results.length] = [n, same(a, b)]
    },
    finish: () => {
      if (done) return
      done = true
      write(path, str({ results }))
    },
  }
}
