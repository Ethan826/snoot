import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts", "tools/gates/**/*.test.ts"],
    setupFiles: ["./tools/gates/git-environment.ts"],
    passWithNoTests: false,
    // An alarm for a test that hangs, and not a limit on speed. Some tests start
    // many programs, and took more than five seconds on a busy computer. The
    // owner approved the limit on 2026-12-30.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
})
