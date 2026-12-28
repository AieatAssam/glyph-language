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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one new line and rewrites two lines that mention input. The card's rules for `input()` are those of RFC 0114 as built. `more()` is RFC 0129's built-in and keeps its own card line. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. On the current card, `input()` appears only in the clause "Any function may trap, and input() and line() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Apply each change to the line named; the other lines stay as they are.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test with more() first.
```

2. Replace the line that starts `Ex:` with exactly:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it. The keyword is `example` (RFC 0113 W2), not `ex`.

3. Replace the line that starts `Any function may trap` with exactly:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line in item 1 states it. The `line()` clause stays: it is not stated anywhere else on the card.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves its tokens. Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A second built-in for reading until end of input.** Decided by RFC 0129, which adds `more()`. This RFC only points to it.

## Cost

Counted with `sbx python3 -m tools.check.tokens`. Line counts are from `--text` with the trailing newline included. The whole-card "after" figure is computed from those line counts, not from a count of the edited file. The implementer measures the edited file and reports that figure in the PR body.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1083 (measured) | about 1136 (1083 + 58 - 5) |
| The new `input()` line | 0 | 58 |
| `Ex` and `Any` lines together | 39 | 34 (-5) |
| Core spec | unchanged | unchanged |

The cap is 2,000 tokens for the card. Core spec: no change in this RFC.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are measured with the `print` spelling.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by RFC 0114's tests, which exist in `conformance/kernel/`:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114.

A Node test, `compiler/stage0/src/spec/card-input.test.ts`, checks the three changed lines of the card exactly as written in Design items 1 to 3, and checks that the `Trap:` line still lists `input`. It is a guard on wording, not a conformance test. The merge bot checks the card against its 2,000-token cap.

## Open questions

None in this RFC. The question of a second built-in for reading until end of input is decided by RFC 0129 (`more()`).
