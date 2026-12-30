# Experiments

We ran four experiments on 2026-12-29 on one Mac, with TypeScript 7.1.2, Node 26.6.0, Bun 1.5.0 and Deno 2.9.10. The experiment under "Does one example work from end to end?" also ran on Node 24.13.0. The scripts are throwaway code, and Snoot does not use them.

## Is an editor snapshot current?

In each trial, the script made an edit and took a snapshot. The script then checked whether the snapshot's contents matched the edit, and whether the checker's answer matched the edit.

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

We later repeated four of the rows, with 20 or 30 trials each. The results were the same, except that one of 30 snapshots was current after a request for another project. So the result of a request for another project depends on timing.

The contents and the checker's answer agreed in all 1,700 trials. In the trials of the first seven rows, the script also checked a snapshot taken before the edit. The contents of this older snapshot did not match the edit, all 1,240 times, so a program can tell that it is stale.

We did not test removed files, project references, a large workspace, or other versions of TypeScript.

## Do imports resolve the same way in a mirror?

One example ran inside a full copy of a small workspace, and again inside a mirror made of links. The example imported the package that contains it, a relative file, a `#` import, a linked workspace package, and an installed package. Every import gave the same result in both places, on all three runtimes. The package has a separate build for each runtime, and each runtime loaded the right one. When the example imported one file by two different paths, the runtime loaded the file once.

Node refused an example with an `enum`, while Bun and Deno ran it.

## Does one example work from end to end?

A small program rewrote `// =>` comments, ran the result in a mirror on four runtimes, and read a report file.

- An example passed when the value was right. It failed when the value was wrong, and when the value was `0` and the comment said `-0`. A `Map` also failed, as intended, because the program cannot compare one.
- The program evaluated the expression before the expected value, and evaluated each of them once.
- We wrote three examples to find out whether a wrong value could pass. One replaces `Object.is` and `JSON.stringify`, one prints a false report, and one exits early with code zero. All three failed.
- Two packages with the same example text gave different results, so Snoot cannot use the text alone to look up a stored result.
- A build that did not list one of its inputs exited with zero and kept its old output, and the example passed. Then we deleted the old output and ran the same build again. The build wrote nothing, and the example failed.

The program did not check types, hide setup, or stop a leftover process.

## Does a Markdown parser give exact positions?

We tried micromark 4.0.3. The script compared the text of each fenced line with the text of the source at the position that micromark gave.

- The lines and positions were right for a fence in a list, in a nested list, and in a block quote. They were also right after a tab, after an emoji, and with CRLF line endings.
- In four Markdown files from Hodos, micromark found 50 TypeScript fences, as many as a text search had found, and every position was right.
- In 20,000 random texts, every position was right, and micromark never threw an error.

CommonMark does not allow another backtick in the opening line of a fence that starts with backticks. We tried a page with such a backtick. There, micromark read the closing line as the start of a new fence. The new fence then contained the next example, so Snoot would not have checked that example.
