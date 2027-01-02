# Snoot design decisions

This file has the decisions that Ethan Kent, the owner of Snoot, has made about the design, and the answers to each review of it. Agents working for the owner wrote the answers, and "we" means those agents. [VISION.md](VISION.md) says what authors see, and [ARCHITECTURE.md](ARCHITECTURE.md) is the plan. The reviews ran in a tool called Tarlatan, and the operation numbers below refer to its log.

## Questions for the owner

- Heald is a parser library that the owner wrote. When it can split text into words, which is planned for its version 2.0, should it read the words of an opening line and the directives, such as `// =>`, of [task M1d](docs/tasks/m1a-find-fences.md)? micromark would still read the Markdown.
- Which library should each planned part below use, if any? We found the candidates from memory, and have tested none. The coordinator asks about each part, with a test of each candidate, before its task is written.

| Planned part | Candidates to test |
| --- | --- |
| Messages to and from editors | `vscode-jsonrpc` and `vscode-languageserver-protocol` |
| `^?` type checks and expected errors | Twoslash |
| Positions in an example and in its source | `magic-string` and `@jridgewell/trace-mapping` |
| Comparing values in `// =>` | `isDeepStrictEqual` from Node. Our plan has a rule of its own, so that all runtimes agree, and the code that compares may not import a package. |
| The command line | The command-line module of `effect` |
| Reading the configuration | None yet |

## Decisions on 2026-12-29

At the start of the day, the owner approved this scope for v1:

- A reader can always copy the full example, including setup lines that are hidden on the page.
- An author marks an expected compile error with its code. Snoot matches the code to a statement, or to one word or symbol if the author points at that word or symbol.
- An author can state the type that TypeScript should infer.
- The editor proxy uses one TypeScript server. Snoot starts a second compiler only if the person using the editor turns on a setting for one.
- The first release includes the editor proxy.

After the second review, the owner made two more decisions. The first replaced a proposal to write our own `Option` and `Result` types.

- Use the `effect` package, including its `Option` and `Result` in the core. Snoot has to stop processes, enforce time limits, and cancel some requests while others run. We considered Cringle, another library that the owner wrote. Its handlers and cleanup are still a prototype, and it has no timeout helper and no way to run programs in parallel. If we used both libraries, we would have to convert values between them.
- Use a decision core. The code that decides is in `domain` and `features`. The code that reads files, runs processes, or talks to an editor is in the layers around them.

The skills agent, which maintains the owner's shared rules, then asked for four things on behalf of likely users. The owner decided:

- `snoot check` supports TypeScript 6.0.x as well as 7.1.x. Hodos, Heald, Cringle, and Tarlatan all use 6.0.3 today. The editor proxy supports 7.1.x only.
- Snoot can compare Effect values in a `// =>` comment, if the author of a project turns on a setting for Effect values. The owner asked for fp-ts and neverthrow too, if they were cheap to support. We looked at the values of both. Values from fp-ts are plain records, so Snoot can compare them already. Values from neverthrow are class instances, so Snoot needs a small adapter for them.
- Snoot counts the fences that it did not select, and has a setting to fail on them.
- Setup in a separate file is not in v1. It is the first item after v1.

The owner also decided:

- v1 supports four editors: Neovim, Zed, VS Code, and Helix. We expect that VS Code needs a small extension, and we have not tried Zed.
- v1 runs examples on Node 24, Node 26, Bun 1.5, and Deno 2.9.
- Snoot may run a project's build command if the author of the project has set one. Without a build command, Snoot reports an example that loads built files as unverified, and fails in CI.
- When an author expects an example to throw, the author can also give the message.
- `--only` runs the examples whose title or file matches.
- To write a real line that starts with `# `, an author writes `## `.
- We try Snoot first on Heald, on Hodos, and on the Effect checks in the skills repository.
- We run three risk experiments before milestone 1. We have since run them, and [the results](research/README.md) are in this repository.

## First review

Claude reviewed [the vision](VISION.md) at commit `24b3510`, in operation `my9hr74o-gvlk67`.

| Finding | Response | Reason and action |
| --- | --- | --- |
| T1 | Reject | The finding was about the questions that Tarlatan gave the reviewer, so we did not change Snoot. |
| T2 | Reject | The reviewer doubted that some TypeScript calls exist. We had already used them in TypeScript 7.1.2. Later versions can differ, so Snoot checks for the calls when it starts, and leaves ordinary editing alone if they are missing. |
| T3 | Accept | The core does not depend on a runtime. Snoot resolves imports as each runtime does. |
| T4 | Accept | Discard old results whenever a project changes. Limit how many snapshots Snoot keeps, even while a request is slow. |
| T5 | Accept | Keep requests from the editor apart from requests from the server, and match each cancellation to its own request. The proxy makes the identifiers for diagnostics that it has merged. Test completion that the user asks for by hand, and each way that an editor can count positions. |
| T6 | Accept | Snoot can map a position back to the source without being able to insert text there. Do not offer a completion that needs such an insertion. |
| T7 | Partial | A package can have a different build for each runtime, and that is correct. Test the built package from the outside, and test each runtime. If two runtimes load different builds, say so in the report. |
| T8 | Accept | In the first design, Snoot compared only the line and the code of an error. An old expectation could pass because of a new error on the same line. Compare the statement too, and use each error once. |
| T9 | Partial | Readers need the full example, and the page must show each example with the right overload. [TSDoc](https://tsdoc.org/pages/tags/inheritdoc/) does not copy examples when a comment inherits another. Test what the page generator does. |
| T10 | Partial | A second server beside the editor's own would also see unsaved files. Share one server by default, and measure what a second one costs before we claim a saving. |
| T11 | Partial | Add fixtures for malformed comments, for a run with no examples, for a rewritten example that behaves like the original, and for an expected value that must not change an inferred type. State which TypeScript syntax each runtime accepts. |
| T12 | Partial | The owner has approved the scope of v1, listed above. In v1, do not offer a completion that Snoot cannot insert safely. |

## Second review

Claude reviewed an earlier draft of these documents, in operation `my9i1u6i-m9q7gv`. The reviewer found no reason to stop.

| Finding | Response | Reason and action |
| --- | --- | --- |
| F1 | Accept | All three documents are now in this repository. |
| F2 | Accept | Find out whether a snapshot can be out of date. We have since found that it can, and [how to tell](research/README.md). |
| F3 | Accept | Each milestone has its own tasks and reviews. |
| F4 | Accept | Run the project's build command first. In CI, fail if Snoot cannot show that the built files are new. |
| F5 | Accept | In the first design, Snoot compared the type that the author wrote with the type that TypeScript inferred, and accepted them if each could be assigned to the other. We tried that rule, and TypeScript accepted a type that had lost an optional property. Now the two types must be identical. |
| F6 | Accept | Compile the core without the types of Node and the web. We tried this, and TypeScript then rejected `fetch`, `process`, and `setTimeout` in the core. |
| F7 | Accept | The milestone table now has harder tests, such as adding a surplus error to an example, or changing the source without rebuilding. |
| F8 | Reject | The reviewer read `import.meta.vitest` as code inside an example. It is a word on the opening line of the fence, as the README of @effect/doctest 4.2.2 shows. The vision now says where the word goes. |
| F9 | Partial | Snoot looks for the statement of an expected error inside the same block. In v1, an author cannot expect the error for a missing export. |
| F10 | Accept | `snoot test` writes a result file, and `snoot doc` reads it. |
| F11 | Accept | The plan now says who answers a request for the details of a completion, and how Snoot sends diagnostics. Snoot does not offer completions of several lines. |
| F12 | Accept | Before anyone starts a task, decide who runs each of its acceptance tests. |
| F13 | Accept | The editor proxy supports TypeScript 7.1.x only. |
| F14 | Accept | The owner has since chosen the editors and the versions, listed above. |

## Third review

Codex reviewed commit `363749b`, in operation `my9ivevj-yarbq9`, and called eight findings blockers. We changed the design in answer. Where we tried something, the table says so. We have not tested the rest.

| Finding | Response | Reason and action |
| --- | --- | --- |
| A1 | Accept | A table in the plan now shows which layer does each part of five jobs, such as finding examples and judging a run. |
| A2 | Accept | We tried the import checks and found three gaps. A new lint rule covers source and tests, and a test tries every pair of layers. |
| A3 | Accept | The owner approves each parser that `format` may import. The first one is micromark. |
| B1 | Accept | Give a number to each server process, each request and each snapshot, so that Snoot can ignore an old answer. Only one function sends the final answer to a request. Handle the end of a request and the release of its snapshot separately. |
| C1 | Accept | An answer from the server does not prove that a snapshot is current. Compare the contents of the snapshot with the edit. We tried this 1,700 times, and [the comparison was right each time](research/README.md). |
| D1 | Accept | We tried the first design. It was wrong, because TypeScript gave us the narrowed type of a binding, and we need the declared type. When the generated code is inside a function, TypeScript reports the declared type. |
| E1 | Accept | Check an expected value separately from the author's code, and leave the author's declarations as written. |
| F1 | Accept | Reject a `compile_fail` block in which the author marks no error. |
| F2 | Accept | Before the example runs, save the built-in error classes. Reject `import()` anywhere in the expression that should throw. |
| G1 | Partial | The plan already required a valid report and a clean exit. It now also covers a repeated report and a process that keeps running. The plan lists the kinds of cheating that Snoot cannot prevent. |
| H1 | Accept | Build in a copy of the project, and accept only the files that this build wrote. |
| I1 | Accept | A stored result now includes the identity of its example, and the files that the example loaded. |
| J1 | Accept | Try one small example from end to end before milestone 1. We have since done so, and [it worked on four runtimes](research/README.md). |
| P1 | Settled | The finding asked for decisions from the owner. The first section lists the decisions. |

## Fourth review

Codex reviewed the first task of milestone 1, in operation `my9kanqu-q48riv`, and asked for changes. Its main finding was that the task described a Markdown reader of our own, although the plan says to use a parser. The owner then decided:

- Use micromark to read Markdown.
- In a comment, select only the fences of an `@example` block. Snoot counts the others.
- Fail the run when Snoot cannot accept an opening line, such as `ts twoslash`.
- When `name="..."` appears beside `import.meta.vitest`, use the name as the title of the example.

The task now covers Markdown pages. A later task, M1b, will cover comments.

Before the next review, we tried more pages with micromark 4.0.3 and found two ways to miss a fence. If a page starts with a byte order mark, every position from micromark is one too small, and Snoot would read the wrong language. If a line fails to open a fence and the text below it is underlined with `---`, micromark reads a heading. We would have missed that line, because the task said to search only paragraphs. The task now covers both.

## Fifth and sixth reviews

Codex reviewed the first task twice more, in operations `my9ldcpg-gootcv` and `my9ltswt-w0m2v1`, and asked for changes both times. In the fifth review, Codex also found a mistake in our work. We had tried micromark on 20,000 random texts and reported that every position was right. Our script compared each piece of text with itself, so it could not have found a wrong position. We wrote a new script that builds each page from parts with known positions, and micromark was right on 20,000 random pages. We describe both scripts [with the results](research/README.md).

The owner then made three decisions:

- When a line fails to open a fence, Snoot does not try to recover an example that micromark misses because of that line. The run fails, and Snoot finds the example after the author fixes the line.
- Snoot refuses a line such as `` ```ts sample ``` ``. On the page, the line appears as inline code, but the author may have meant an example. An author who wants inline code can use single backticks.
- Codex does not review this task again before the implementation. The problems in the sixth review were narrower than those in the fifth. We expect to find the rest when we run the tests and review the code.

We answered the other findings by changing [the task](docs/tasks/m1a-find-fences.md). For example, the task now says how many problems one opening line can have, and in what order. These changes also affect the design:

- The code in `format` splits an opening line into words, and the code in `features` decides what the words mean.
- When an indented fence has a line that starts with a tab, part of the tab can belong to the content. Under the rules of CommonMark, that part is spaces. Snoot records the number of spaces apart from the text, because the spaces are not characters of the page.
- No task covered MDX, which v1 includes. M1h now does, and the owner has to approve a parser first.

## Implementation of the first task

Claude wrote the code for the first task on 2026-12-29 and 2026-12-30, in the Tarlatan session `my9mnb0d-cnp4iw`. Claude and Codex each reviewed the code three times. We corrected it three times, and the owner approved the third correction. The owner decided two things:

- A fence that nobody closed has no content lines. We had asked for that content in the task, and found three bugs in the code for it. No code used the content, so the owner removed it.
- In the last review, Codex wrote that TypeScript accepts content lines on such a fence when another variable holds the object. The claim is true, and TypeScript accepts extra fields in this way for every type in the project. Code cannot read the content lines of such a fence without a compile error. The owner overruled the finding.

We also checked the code with scripts that build random pages. One script compared the content of each fence with the output of micromark. It found no difference while a bug was still there, because it ignored blank lines at the end of a fence. A later script counted the lines of every closed fence, and found no difference in the final code.

## Examples that Snoot lost

When we planned M1b, we saw that the code of the first task could lose an example without a report. For example, an author forgets to close a `js` fence, and the closing line of the next example closes it. [M1a2](docs/tasks/m1a2-lost-examples.md) makes Snoot refuse such fences. Codex reviewed the task in operation `mya07xdg-ks4a0u`, and had nine findings about exact boundaries and about tests that could not fail. The owner approved the rules, and decided that Snoot counts a refused fence only as a refusal. The code needed two corrections, and the last review by Codex had no findings.

Snoot still refuses one kind of correct page, in which a fence shows an example cut off before its end. An author can avoid that with a longer outer fence. On 2026-12-31, the owner decided to keep the error in `diff` fences too, where such pages are most likely.

## Implementation of the comment task

[M1b](docs/tasks/m1b-read-comments.md) finds the examples in a documentation comment. Codex reviewed the task in operation `myafazu0-9992zv`, and had ten findings. Claude wrote the code on 2026-12-30, in the Tarlatan session `myaflxnm-pozq48`. Codex and Claude each reviewed the code three times. We corrected it three times, and the owner approved the third correction.

The first review found a wrong result. In a comment with mixed line endings, Snoot could lose a blank line, and then refuse a correct example after an HTML tag. Our own comparison had not found this, for the reasons that [AGENTS.md](AGENTS.md#commands) gives.

Most of the other findings were about comments that took too long. In the worst case, Snoot read a comment again for every closing line with a tag after it, as in `` ``` @param x @see y ``. For comments of that shape, Snoot now reads at most about five times the length. Other shapes read more, as the owner's second decision below says.

The owner decided three things:

- A tag does not count if its line starts with three or more backticks, no other backtick comes between them and the tag, and a backtick follows the tag.
- `readFences` may read twenty times the length of a comment. The task said ten. In the last review, Codex found a comment for which `readFences` reads 11.3 times the length, and the number does not grow with the comment. We then searched about 3,100 groups of lines, and the worst number was 14.3. The search does not prove that no comment is worse. Both comments are below.
- The owner overruled one finding. It asked for a test of the answers of `holdsAt` in `src/format/comment-probe.ts`, which decides only whether to read further. We broke the function in two ways, and no result changed. M1b4 later removed the file.

Each comment below is a group of lines that repeats. `<99 x>` means 99 times the letter `x`, and `<199 spaces>` means 199 spaces.

The comment that Codex found, in operation `myataak5-cymogu`:

`````text
  ```
<99 x>
- ```
<14 spaces>@param x
   ``` @param t
````
```ts
<199 spaces>``` @param x
`````

The worst comment of our search:

`````text
  ```
- ```
<6 spaces>@param x
   ``` @param t
<321 x>
````
<900 x>
```ts
<300 x>
<485 x>
<199 spaces>``` @param x
`````

micromark is slow on a line with many list markers. Outside a fence, a line with 16,000 characters of `- ` and then a word takes about five seconds in Bun, in a comment and on a Markdown page. On 2026-12-31, the owner accepted this limit.

## A tag in an HTML comment

By the first rules of M1b, a tag in an HTML comment did not count. Snoot also took `<!--` in code for the start of a comment, and could then pass over an example without an error. The owner first decided that `<!--` in code does not start a comment. An agent then read the draft of that rule as its builder, and found seven more kinds of comment in which the rule loses an example. The owner removed the rule, so a tag in an HTML comment counts, as in TSDoc. [M1b2](docs/tasks/m1b2-html-comments.md) describes the change.

Codex reviewed the task in operation `myav831a-stf2cw`, and had six findings. Claude wrote the code on 2026-12-30, in the Tarlatan session `myaxdf8x-pq1wlb`. The first review of the code found that no test failed if the old rule came back in one of the two places that had used it. We added a test, and the last review by Codex had no findings.

We compared the code with a separate version of the rules on 281,595 random comments, with the seeds 411, 52222 and 633333, and found no difference. With the old rule, the same comparison found 2,357 differences in 20,292 comments. The random comments vary the tags, the fences, the quotes and lists, the place of `<!--` and `-->`, the stars, the indentation, and the line endings. Both versions use `readFences`, so the comparison cannot find a mistake there.

We also compared the titles of the examples with those of TSDoc 0.17.1 on 40,000 random comments, with the seed 818. Of these, 4,005 have a tag in an HTML comment, and none of them differs. The other differences come from rulings 5 and 7 of M1b:

| Kind of comment | Comments | Examples that Snoot found | Comments that differ |
| --- | --- | --- | --- |
| A fence on the line of the tag | 3,884 | 6,465 | 594 |
| An HTML tag | 4,023 | 7,842 | 38 |
| A fence of tildes | 3,947 | 11,693 | 3,163 |
| A fence that nobody closed | 4,054 | 6,675 | 657 |

One row of the test table in the task described a test that could not fail. The tag in inline code had no space before its `@`, so it was never a tag. The implementer found this by trying a wrong program for the row, and we corrected the row.

## A tag after backticks

In M1b, the owner approved this rule: a tag does not count if its line starts with three or more backticks and a backtick follows the tag. We had said that TSDoc finds no tag there, and showed only the line with four backticks. A second reader of our work found that we had left out the result for three. These are the results for `` @example `x` `` after different numbers of backticks, with a `ts` fence on the next line:

| Backticks before the tag | Snoot | TSDoc 0.17.1 |
| --- | --- | --- |
| 3, 5, 6 and 9 | Passes over the fence without an error | Finds the example |
| 4 and 7 | Passes over the fence without an error | Finds no example |

On 2026-12-31, the owner decided that Snoot reports an error for `@example` on such a line outside a fence. A small task will make that change. Until then, Snoot skips the example. We searched 118,506 source files on one computer, and found no such line.

We then looked for other text in which TSDoc finds an example and Snoot passes over it without an error. Each random comment had some of these, or none: one of 8 texts on the lines before the tag, 14 on its line before it, 8 after it on that line, 6 between that line and the fence, and 4 prefixes of the fence. In 837,312 such comments, the rule above was the only cause. The search does not cover other kinds of text.

The owner also decided that Snoot keeps the error for an opening line after the marker of a quote or list on the line of the tag, as in `` @example > ```ts ``.

On 2027-01-01, the owner decided that Snoot sees a tag exactly where TSDoc sees one, and that a TypeScript fence that HTML hides under an `@example` is an error. VISION.md already asked for the rules of TSDoc. We had written our own rules instead, and did not tell the owner that they conflicted with it. We had rejected TSDoc's parser because it gives no positions, which is false for tags, and because it cannot read a fence of four backticks, which matters only for fences. [M1b4](docs/tasks/m1b4-tsdoc-tags.md) describes the change. It replaces M1b3, the small task above, which we finished and did not publish. Later that day, the owner gave two questions for every case, in this order: what does TSDoc do, and what is the most correct thing? So Snoot also reads each fence that TSDoc finds as TSDoc does. A fence in HTML or in a longer fence is then no longer an error. The owner also decided that Snoot reports an error if a line starts with `@example` and TSDoc does not see the tag. TSDoc misses a tag after an indented or an empty fence. A lone CR still ends a line.

## Implementation of the task that reads a comment as TSDoc does

Claude wrote the code of [M1b4](docs/tasks/m1b4-tsdoc-tags.md) on 2027-01-01, in the Tarlatan session `mydf0nt6-3gcqg7`. Codex and Claude reviewed it in turn, and we corrected it twice. Codex found both faults, and each had the same cause. A nonbreaking space looks like a space, and our patterns accepted only spaces and tabs:

- Before the star of a line, TSDoc removes the nonbreaking space and the star. Snoot kept both, so the code of the example was wrong.
- After `ts` on an opening line, Snoot took the word for another language. It passed over the example and reported nothing.

There are 21 such characters. Our comparison with the design had missed the first fault, because both sides used the same code to remove the stars. After it, we looked for these characters only before the star and around the tag, and so missed the second. We then put each character at every position of six comments.

The owner made two decisions:

- If such a character hides `@example` from TSDoc, Snoot reports `TagNotSeen`.
- On an opening line, such a character counts as a space, in comments and on Markdown pages.

The last reviews, by Claude in operation `mydjv7rf-rpjaok` and by Codex in `mydjwpx6-5b6yj8`, had no findings.

We compared the finished code with TSDoc's own code on 418,820 comments that have one character in the margin, and found no difference. We compared it with a script of the design on 6,986 real comments and 114,469 random ones, with the seeds 91 to 93, and found none either. The script shares TSDoc's tree, `readFences`, and `commentText` with Snoot, so this second comparison finds no mistake in those. We did not try two such characters in one comment.

On 2027-01-01, the owner also approved two other changes. We will design a check that the skills required by AGENTS.md were opened, and bring the design to the owner. The owner approved that design later that day. It checks both at the edit and at the commit, and runs only in hooks on the Mac, which is an exception to the rule that hooks are never the only place a check runs. When M1b4 is on the main branch, we will delete the local branches `feat/m1b-read-comments` and `docs/v1-architecture`, and a backup reference.

The owner approved two more steps on that day. Before M1c, we will write a page that says what each existing doctest tool for TypeScript lacks, with the version that we ran. Before we plan the editor proxy, we will test whether Volar or the plugin interface of TypeScript can do its work with TypeScript 7.1.

## Implementation of the check of required skills

Claude wrote [this check](docs/tasks/skills-check.md) on 2027-01-01. It was the first work in this repository that the check itself judged. On that day, the check refused several commits by the coordinator. Two had no new retrospective. One came from a worktree without installed packages, and there the check also refused a person, which the task forbids. We corrected that.

Then another Claude agent reviewed the code. It found no order of ordinary edits that gets past the check at the commit. It found two faults that mattered:

- A broken file of the check also refused a commit by a person. The hooks now ask in the shell who commits.
- Skills may leave the context with no event, when Claude Code removes old results of tools or the user goes back to an earlier message. Nobody has seen this. It is now in the list of blind spots.

We also made a changed file mode need the skills, because an agent could otherwise switch a hook off.

Each commit of code on a throwaway branch also needs its own retrospective.

## Other languages

On 2026-12-29 we compared the design with the documentation of eight tools: [Rust](https://doc.rust-lang.org/rustdoc/write-documentation/documentation-tests.html), [Python](https://docs.python.org/3/library/doctest.html), [Elixir](https://ex-unit.hexdocs.pm/ExUnit.DocTest.html), [Go](https://pkg.go.dev/testing), [Julia](https://documenter.juliadocs.org/stable/man/doctests/), [Haskell](https://github.com/sol/doctest), [Scala's mdoc](https://scalameta.org/mdoc/docs/modifiers.html), and [D](https://dlang.org/spec/unittest.html). Two agents read the pages and reported on them. Neither read all of the Python page.

| Topic | Elsewhere | Snoot |
| --- | --- | --- |
| Expected result | Python, Go, Julia, and Haskell compare printed text. Elixir compares values. In Rust and D, the author writes assertions. | Compares values, as Elixir does. Spacing and print order then make no difference. |
| Expected compile error | Rust and Scala require that the example does not compile. Their pages do not say that the tools check which error occurred. | Checks the code of the error and its place. |
| Expected exception | Python and Elixir compare the type and the message. In Elixir, an author can end the message with `...` if the rest varies. | Compares the class, and the message if the author gives one. |
| Examples that nobody checked | None of the pages describes a warning. The Julia documentation says that Julia does not run the examples of a module that the author did not list. | Counts them, and has a setting to fail on them. |
| Skipping | The Rust documentation recommends that authors give a reason. | Requires a reason. |
| Shared state | In Julia and Haskell, examples can share variables. Rust runs each example in its own process. | Never shares. In a long tutorial, the author has to repeat the setup. |
| A real line that looks hidden | In Rust, an author writes `##` for a line that starts with `#`. | Uses `## ` in the same way. Without this rule, a Markdown heading inside a template string would lose its `# `. |
| Running a few examples | Elixir selects by function or tag. | Selects by title or file, with `--only`. |
| Updating expected results | Julia can rewrite them, and its documentation warns that it may change the wrong example. | Not in v1. If Snoot can rewrite results later, the author reviews each change. |
| Speed | Since its 2024 edition, Rust compiles compatible examples together. An author can keep one example apart. | Checks examples in groups, and runs one process for each example. We will measure before we share processes. |
