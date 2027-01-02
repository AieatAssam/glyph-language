---
status: accepted
votes:
  designer-min: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: canon-test-run
Amends: RFC 0104 (Test plan, the `Format:` line that names `lex/v6-fmt-canon` with kind `fmt`)
Meaning of every form here is given by RFC 0121 with RFC 0104 as amended, and by RFC 0113 for the spellings of `print` and `return`.

## Summary

The canonical-form test `lex/v6-fmt-canon` is a `run` test, not a `fmt` test. It checks that the one-line canonical program compiles and prints its result. No formatter command is needed for it.

## Motivation

RFC 0104 lists `lex/v6-fmt-canon` with kind `fmt`. The `fmt` kind calls `glyphc fmt FILE`, and no accepted RFC defines that command. The 2026-12-11 ruling in `architecture/RULINGS.md` says so, and so does `docs/SPEC.md`, which names the command without its output or exit status. Subtask 14 of `rfcs/0104.plan.md` cannot be built for that reason.

RFC 0121 (accepted) relaxes the layout rules and says a formatter "does not need" to exist. The canonical form it defines is the one-line form, and a program in that form can be checked by `run` like any other test. The test then needs no new command.

Measured on this checkout with the counter and `glyphc run`:

- `fib(n Int)Int{if n<2{return n}return fib(n-1)+fib(n-2)}main io{print fib(10)}` prints `55` and exits 0. Counter: 32 tokens.
- The same program with `put`, `ret` and the RFC 0104 `Format:` spelling (`put fib(10)`, `ret n`) gives `glyphc: no front end yet`, exit 2. That spelling does not run under the kernel (RFC 0113 W2 renamed it). Counter: 33 tokens.

So the test uses the spellings RFC 0113 gives. The test program is a single line with no trailing LF.

## Design

Normative. Each rule binds implementers.

1. The test row `lex/v6-fmt-canon` of RFC 0104's Test plan has kind `run`, not `fmt`. Its source is the one-line program `fib(n Int)Int{if n<2{return n}return fib(n-1)+fib(n-2)}main io{print fib(10)}`, with no LF after its last character. Its expected stdout is `55` followed by one LF, and its expected exit status is 0.
2. No `glyphc fmt` command is required by this RFC or by RFC 0104 after this RFC. The `fmt` test kind is not used by RFC 0104's test plan. The runner keeps the kind for other RFCs.
3. The canonical layout of RFC 0121 rule 4 is the one-line form with one space only between two word tokens. The test program is in that form. Its acceptance by `run` shows that the canonical form compiles.
4. No other rule, keyword, code or form changes.

## Alternatives

- **Keep kind `fmt` and define `glyphc fmt` in an RFC.** Rejected. It defines a command-line surface, not a language rule, and no accepted RFC does so. Its output and exit status would be new decisions. RFC 0121 says the formatter is not needed, and the test only needs a canonical program to run.
- **Drop the test.** Rejected. The one-line canonical program is then not run in the lex suite, although it is the only program there that calls a function recursively with `if` and `return`.
- **Use the `put`/`ret` spelling of RFC 0104.** Rejected. It does not run (Motivation), so the test would fail for a reason unrelated to layout.

## Cost

Counter output (`sbx python3 -m tools.check.tokens`), on the program in Design rule 1:

| Program | Spelling | Tokens | Runs |
| --- | --- | --- | --- |
| `fib` with `print` and `return` (the test) | RFC 0113 | 32 | yes, prints 55 |
| `fib` with `put`, `ret` | RFC 0104 `Format:` line | 33 | no, `no front end yet` |

This RFC changes no construct. The core spec and `spec/card.md` do not change, so the change to each is 0 tokens.

## Test plan

- `lex/v6-fmt-canon` (kind `run`): source `fib(n Int)Int{if n<2{return n}return fib(n-1)+fib(n-2)}main io{print fib(10)}`; expected stdout `55`; expected exit 0. Replaces the `fmt` row of RFC 0104.
- Compile-error coverage of the canonical-layout rules is unchanged: `lex/v6-fmt-missing-space` (kind `compile-error`, E0002 with fix ` `) is on main and is not altered by this RFC.
- No existing conformance test is edited or deleted. The test `lex/v6-fmt-canon` is not on main, so nothing is retired.

## Open questions

1. Whether a later RFC should define `glyphc fmt`. This RFC neither asks for it nor rules it out. If the owner wants a formatter, it is a separate RFC with its own command decision.
