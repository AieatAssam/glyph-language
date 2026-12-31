---
status: accepted
votes:
  designer-prag: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: card-input

## Summary

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one new line and rewrites two existing lines. The card's rules are those of RFC 0114 as built; this RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Spellings follow the card's keyword list (`print`, `while`, `return`, `example`; RFC 0113). The text of each line below is exact.

1. Insert one new line directly after the line that starts `Int:` (the line `Int: 64-bit. ...`). The new line is exactly:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` with exactly:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with exactly:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line states it. The `line()` clause stays. RFC 0128 T8 to T11 make `line()` trap `input` at end of input, and the card must keep saying so. Dropping it would remove a trap rule from the card, which this RFC does not do.

4. The `Trap:` line stays unchanged. It already lists `input`.

5. No other line changes. `spec/core/`, `spec/grammar.peg`, `spec/errors.json` and the conformance tests are not touched.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Drop the `line()` clause from the `Any` line.** Rejected: it removes the card's only mention of `line()` trapping `input`.
- **A second built-in for end of input.** Not proposed here. The card already lists `more()` (io Bool, true until input ends), which this RFC does not change.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text` on each line, as written above, without the newline.

| Item | Before | After |
| --- | --- | --- |
| The new `input()` line | 0 | 57 |
| `Ex` line | 19 | 17 (-2) |
| `Any` line | 20 | 17 (-3) |
| `spec/card.md` (whole card) | 1091 measured | about 1143 (+52, from the line counts) |
| Core spec | unchanged | unchanged |

The whole card is 1091 tokens on main, measured by `sbx python3 -m tools.check.tokens spec/card.md`. The implementer measures it again after the edit, reports the count in the PR body, and checks it against the 2,000-token cap. Core spec: no change.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct and no new conformance test. The rules the card states are tested by RFC 0114's tests, which exist on main and are not edited:

- `kernel/input-sum` (run, rfc 0114): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap, rfc 0114): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error, rfc 0114): `main io{print input}`, E0301 at bytes 14 to 19 (end exclusive), the name `input` in `print input`. Shows that `input` takes `()`.

Card wording guard: a Node test, `compiler/stage0/src/spec/card-input.test.ts`, reads `spec/card.md` and asserts that the lines of Design 1 to 3 appear exactly as written there, that no line starts with `Ex: ex ` or with `Any function may trap, and input()`, and that the `Trap:` line contains `input`. It is not a conformance test.

The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. The card's `more()` line covers testing for end of input before a read. Whether a count-free loop needs anything beyond it is not decided here. The benchmark findings should show how many tasks need more than `more()` before anyone proposes one.
