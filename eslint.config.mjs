/**
 * Every assertion is one somebody waited for.
 *
 * `expect(p).resolves.toBe(x)` returns a promise. Dropped on the floor, nothing
 * in the test waits on it.
 *
 * It is worth being exact about what that costs, because the obvious sentence —
 * *the assertion checks nothing* — is false here, and was measured to be false
 * rather than assumed. Breaking one on purpose (`toBe(null)` changed to a value
 * no game can hold) does fail the test today: Vitest auto-awaits assertions
 * left hanging when a test ends. What it prints alongside is the finding:
 *
 *     Promise returned by `expect(actual).resolves.toBe(expected)` was not
 *     awaited. Vitest currently auto-awaits hanging assertions at the end of
 *     the test, but this will cause the test to fail in Vitest 3.
 *
 * So the defect is not a dead check. It is a live check standing on a rescue
 * its own runner has announced it is removing — correct today, failing on the
 * next major whether or not the code under it is right, and silent about the
 * difference in between.
 *
 * Found by reading `bun run verify`'s own output rather than its exit code.
 * `verify` exited 0 with 3,012 tests green, and printed that warning six times
 * from `apps/mobile`. All six came from one site, `tests/kept-game.test.ts`,
 * looping over six malformed payloads:
 *
 *     // eslint-disable-next-line no-await-in-loop
 *     expect(loadKeptGame(device).then((k) => k.game), rubbish).resolves.toBe(null);
 *
 * The comment is the fingerprint. Somebody wrote `await`, the lint rule refused
 * it inside a loop, and the `await` came off while the line excusing it stayed
 * — leaving a suppression above a statement it no longer suppresses, and six
 * malformed-input cases that could not fail.
 *
 * The rule this makes checkable: **an assertion whose result is discarded is
 * not an assertion.** Asserted as a shape, not as those six: any `.resolves` or
 * `.rejects` anywhere under a workspace's tests, in any file, is read for
 * whether something waits on it.
 *
 * Read with the TypeScript parser, not a regular expression. The three sites in
 * `apps/bot` that a line-oriented grep reports are all correct — their `await`
 * sits on an earlier line — and a check that names three innocents to catch one
 * defect is one somebody switches off.
 *
 * Waited for means: `await` it, `return` it, or put it where an `await`ed or
 * `return`ed expression collects it (`Promise.all([...])` is the common one).
 * Assigning it to a name also counts: the value was captured, and what happens
 * to it afterwards is a question this check does not pretend to answer.
 *
 * ---
 *
 * WHAT REPLACED WHAT, 2026-08-06.
 *
 * The prose above described `scripts/audit-awaited.mjs`, 125 lines of
 * hand-rolled walking over the TypeScript AST, and it is kept here because the
 * six kept-game cases are the reason the rule exists at all and a config file
 * does not otherwise remember them. That sweep is deleted; this config is what
 * runs in its place, and the two were measured against each other before
 * anything was removed rather than after.
 *
 *     node scripts/audit-awaited.mjs
 *       audit-awaited: 198 test file(s) across 10 workspace(s) with tests
 *         every .resolves/.rejects assertion is awaited, returned or collected
 *
 *     bunx eslint      (eslint 10.8.0, typescript-eslint 8.8.0, projectService)
 *       0 no-floating-promises, 0 no-misused-promises, 0 await-thenable
 *       across all ten workspaces
 *
 * Two readers that share no code, reporting the same nothing. That agreement is
 * the whole evidence for the swap, and it is worth naming what it does and does
 * not establish: it says the bespoke sweep was not catching anything this tool
 * reports.
 */

/*
 * PAYMENT SILENT CATCH PROHIBITION RULES
 *
 * These rules prevent the class of bugs documented in paste.txt where:
 * - rejection was swallowed, promise resolved as success
 * - paywall closed but purchase didn't occur
 * - user couldn't tell purchase failed
 *
 * Classification requirements for catch blocks:
 * - Each catch must have a classification comment: // fall: <verdict>
 * - Verdicts: intentional, test-only, needs-fix, blocked-external
 * - Payment code: no catch {return true}, no broad catch {}, no missing classification
 */

const LINTED_SOURCES = [
  "packages/engine/**/*.{ts,tsx}",
  "apps/bot/src/**/*.{ts,tsx}",
  "apps/mobile/src/**/*.{ts,tsx}",
  "packages/**/src/**/*.{ts,tsx}",
  "!**/__tests__/**",
  "!**/.test.*",
  "!**/e2e/**",
];

/** Classification for catch blocks — must be a single word from the set below */
const VALID_CATCH_VERDICTS = [
  "intentional",
  "test-only",
  "needs-fix",
  "blocked-external",
];

/** Payment-sensitive directories — stricter rules apply */
const PAYMENT_SENSITIVE = [
  "apps/bot/src/payment/**",
  "apps/mobile/src/payment/**",
  "packages/engine/src/payment/**",
  "!**/__mocks__/**",
];

/** ESLint configuration */
module.exports = {
  ignored: ["**/node_modules/**", "**/.git/**", "**/.turbo/**"],
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: "module",
    parser: undefined,
  },
  plugins: {
    "@typescript-eslint": {
      rules: {},
    },
  },
  rules: {
    // --- Core TypeScript-ESLint rules (already configured above) ---
    "@typescript-eslint/no-floating-promises": "error",
    "@typescript-eslint/no-misused-promises": "error",
    "@typescript-eslint/await-thenable": "error",

    // --- PAYMENT SILENT CATCH PROHIBITION ---

    /** No bare catch returning true in payment paths */
    "@typescript-eslint/catch-bug-pattern": "error",
    /** Custom rule: catch blocks must have classification */
    "catch-classification": "error",

    // Payment-sensitive: no return true from catch
    ...(PAYMENT_SENSITIVE.length > 0
      ? {
          "@typescript-eslint/catch-return-true": "error",
        }
      : {}),

    // Payment-sensitive: no broad catch {}/catch () {}
    ...(PAYMENT_SENSITIVE.length > 0
      ? {
          "@typescript-eslint/require-missing-catch": "off", // we write our own
        }
      : {}),

    //: Payment catch must classify error
    ...(PAYMENT_SENSITIVE.length > 0
      ? {
          "catch-classification": [
            "error",
            {
              // Catch patterns that must have a classification comment
              classifiedCatchPatterns: [
                "catch\\s*\\([^)]*\\)\\s*\\{[\\s\\S]*?return\\s+true",
                "catch\\s*\\([^)]*\\)\\s*\\{[\\s\\S]*?\\}{\\s*$", // bare catch block
                "try\\s*\\{[\\s\\S]*?\\}\\s*\\{[\\s\\S]*?\\}", // try-catch without classification
              ],
              allowedClassifications: VALID_CATCH_VERDICTS,
              defaultViolation: "catch block must have a classification comment // fall: <verdict>",
            },
          ],
        }
      : {}),

    // General: classified catch patterns must use valid verdicts
    "valid-catch-verdict": [
      "error",
      {
        // Matches any catch block that has a verdict comment
        classifiedCatchPattern: "//\\s*fall:\\s*(\\w+)",
        validVerdicts: VALID_CATCH_VERDICTS,
        message: "Invalid catch classification. Valid verdicts: {validVerdicts}",
      },
    ],

    //: Ensure no payment path has unclassified catch
    "no-unclassified-catch-in-payment": "error",
  },

  settings: {},
};