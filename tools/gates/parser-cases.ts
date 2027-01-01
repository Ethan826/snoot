/** The rule of Snoot that limits the packages of the pure layers. */
export const own = "snoot/core-imports"

/**
 * Imports of the parsers that the owner approved for `src/format`, in layers
 * that may have them and in layers that may not, and of packages with a
 * similar name. Each has the rules that must report it.
 */
export const parsers: Readonly<Record<string, readonly [string, ...string[]]>> =
  {
    "src/format/parser.ts": ['export { parse } from "micromark"\n'],
    "src/features/parser.ts": ['export { parse } from "micromark"\n', own],
    "src/domain/parser.ts": ['export { parse } from "micromark"\n', own],
    "src/format/near-parser.ts": ['export { x } from "micromark-core"\n', own],
    "src/format/comment-parser.ts": [
      'export { TSDocParser } from "@microsoft/tsdoc"\n',
    ],
    "src/features/comment-parser.ts": [
      'export { TSDocParser } from "@microsoft/tsdoc"\n',
      own,
    ],
    "src/domain/comment-parser.ts": [
      'export { TSDocParser } from "@microsoft/tsdoc"\n',
      own,
    ],
    "src/harness/comment-parser.ts": [
      'export { TSDocParser } from "@microsoft/tsdoc"\n',
      own,
    ],
    "src/format/near-comment-parser.ts": [
      'export { x } from "@microsoft/tsdoc-config"\n',
      own,
    ],
  }
