# Snoot

Snoot will check the TypeScript examples in your documentation, run them, and
publish the ones that passed. It isn't usable yet. This repository has the
design, the project's checks, and one small module. The module lists the words
that an author can write after `ts` to change what Snoot does with an example.

- [VISION.md](VISION.md) shows what you would write and what Snoot would do.
- [ARCHITECTURE.md](ARCHITECTURE.md) is the plan for building it.
- [REVIEW.md](REVIEW.md) lists the decisions and the open questions.

To work on Snoot, you need Bun 1.5.0, Node 26.6.0, and Python 3. The first
command installs the packages, and the second runs every check and test:

```sh
bun run setup
bun run verify
```
