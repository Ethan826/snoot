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

- An example passed when the value was right. It failed when the value was wrong, and when the value was `0` and the comment said `-0`. An example whose value was a `Map` also failed, as intended, because the program cannot compare a `Map`.
- The program evaluated the expression before the expected value, and evaluated each of them once.
- We wrote three examples to find out whether a wrong value could pass. One replaces `Object.is` and `JSON.stringify`, one prints a false report, and one exits early with code zero. All three failed.
- We ran the same example text in two packages, and the results were different, so Snoot cannot use the text alone to look up a stored result.
- We left one input out of a build's list of inputs. The build exited with zero and kept its old output, and the example passed. Then we deleted the old output and ran the same build again. The build wrote nothing, and the example failed.

The program did not check types, hide setup, or stop a leftover process.

## Does a Markdown parser give exact positions?

We tried micromark 4.0.3. The script builds pages with fences in them, and notes the text and the position of each fenced line while it builds. It then compares those notes with what micromark reports.

- In eight small pages, every line and position was right. The fences were in a list, in a nested list, and in a block quote. Some pages had tabs, an emoji, or CRLF line endings, and in one page nobody closed the fence.
- In 20,000 random pages, every line and position was right. The pages had about 124,500 fenced lines.
- When a page starts with a byte order mark, every position is one too small. The mark is an invisible character that some editors write at the start of a file. We put a byte order mark at the start of 20,000 random pages, and the positions were wrong in all of them.
- As a control, we moved each position by one before the comparison. The script then found all 20,000 pages wrong, so it does notice a wrong position.
- In four Markdown files from Hodos, micromark found 50 TypeScript fences, as many as a text search had found. We did not check the positions in those files.

An earlier version of this page said that every position was right in 20,000 random texts and in the files from Hodos. The script that we used then compared each piece of text with itself, so it could not have found a wrong position. The results above come from a new script.

An author can also write a fence that CommonMark does not accept:

- The opening line starts with backticks and has another backtick later. micromark then read the closing line as the start of a new fence. The new fence contained the next example, so Snoot would not have checked that example.
- The fence is in a list and is indented too far. micromark then read the whole fence as part of a paragraph.
