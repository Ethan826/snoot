# Experiments

These ran on 2026-12-29 on one Mac, with TypeScript 7.1.2, Node 26.6.0, Bun 1.5.0 and Deno 2.9.10. The third also ran on Node 24.13.0. The scripts are throwaway code, and Snoot does not use them.

## Is an editor snapshot current?

Each trial made an edit, took a snapshot, and compared two things: whether the snapshot's contents matched the edit, and whether the checker's answer did.

| Edit | Request before the snapshot | Trials | Stale |
| --- | --- | --- | --- |
| Unsaved file | None | 200 | 200 |
| Unsaved file | Same project | 200 | 0 |
| File on disk | None | 200 | 200 |
| File on disk | Same project | 200 | 0 |
| tsconfig | None | 200 | 113 |
| tsconfig | Same project | 200 | 0 |
| File on disk, server not told | None | 40 | 40 |
| Unsaved file | Another project | 200 | 200 |
| Five more edits after the request | Same project | 200 | 200 |
| Added file | Same project | 60 | 0 |

A shorter rerun gave the same pattern, except that one of 30 snapshots was current after a request for another project. That case depends on timing.

The contents and the checker's answer agreed in all 1,700 trials. The first seven rows also checked a snapshot from before each edit, and the contents exposed it as stale all 1,240 times.

Not tested: removed files, project references, a large workspace, and other versions of TypeScript.

## Do imports resolve the same way in a mirror?

One example ran inside a full copy of a small workspace, and again inside a mirror made of links. It imported its own package, a relative file, a `#` import, a linked workspace package, and an installed package. Every import gave the same result in both places, on all three runtimes. Each runtime chose its own build of the package. A file imported in two ways was loaded once. This experiment has no script here.

Node refused an example with an `enum`, while Bun and Deno ran it.

## Does one example work from end to end?

A small program rewrote `// =>` comments, ran the result in a mirror on four runtimes, and read a report file.

- Correct values passed. Wrong values, `0` against `-0`, and a `Map` failed.
- The subject ran before the expected value, and each ran once.
- Replacing `Object.is` and `JSON.stringify`, printing a false report, and exiting early with code zero all failed to produce a pass.
- Two packages with the same example text gave different results, so the text alone cannot identify a result.
- A build that did not list one of its inputs exited with zero and kept its old output, and the example passed. After the old output was removed first, the same build wrote nothing and the example failed.

The program did not check types, hide setup, or stop a leftover process.
