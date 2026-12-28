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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built; this RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each line to replace is quoted as it stands on this tree. Keywords are spelled as RFC 0113 gives them (`example`, `while`, `return`, `print`).

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line `Ex: example e after a decl; e is Bool; calls no io function or input.` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line states it. The `line()` clause stays: `line()` traps `input` at its end (`spec/core/kernel.md` T8), and this RFC does not drop it.

4. The `Trap:` line stays as it is. It already lists `input`.

5. The `more()` line stays as it is. It already gives the end-of-input test that does not trap (`spec/core/kernel.md` M1 to M7). The input line does not name it.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input unless it uses `more()`. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Name `more()` in the input line.** Not done. The card already states `more()` on its own line, and the input line's rule is complete without it.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on this tree, trailing newline included. The card's size before this RFC was 1083 tokens, not the 797 an earlier draft of this RFC gave.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1083 | 1135 (+52) |
| The new `input()` line | 0 | 57 |
| Core spec | unchanged | unchanged |

The whole card goes from 1083 to 1135 tokens, against a cap of 2,000. Core spec: no change in this RFC.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as under RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests. Those files exist under `conformance/kernel/` and this RFC does not change them:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19 (end exclusive). Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's wording is checked by a Node test that reads `spec/card.md` and compares the lines in Design 1 to 3 and the `Trap:` line exactly. That test is a guard on the card, not a conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A second built-in for reading until end of input is not needed for now: `more()` exists and the card states it. If the benchmark findings show tasks that cannot be written with `more()` and `input()`, that is a separate RFC.
