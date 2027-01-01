// Runs before each test file. Git sets variables such as GIT_DIR for a hook and
// for `git rebase --exec` in a linked worktree. With GIT_DIR set, the Git
// commands of a test act on that repository and not on the temporary one, and a
// run with it once left the commits of the tests in a clone of Snoot.
Object.keys(process.env)
  .filter((name) => name.startsWith("GIT_"))
  .forEach((name) => Reflect.deleteProperty(process.env, name))
