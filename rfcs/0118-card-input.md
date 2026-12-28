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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built, with the end-of-input advice of RFC 0129. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in the `Any` line ("input() and line() may trap input") and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides these points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which tells a program whether input has ended without trapping. The card must say these things. It does not say them yet.

## Design

Normative. The kernel section of `spec/card.md` changes in three places. Each anchor is the text the card has on the tree this RFC was revised against. The card's other lines are unchanged.

1. Insert one line directly after the line that begins `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. Test end with more() first.
```

2. Replace the line

```
Any function may trap, and input() and line() may trap input. No mark says so.
```

with

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input` clause goes because the new line states it. The `line()` clause stays, because `line()` is not stated elsewhere on the card to trap (RFC 0128 T8).

3. Replace the line

```
Ex: example e after a decl; e is Bool; calls no io function or input.
```

with

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go because `input()` has the `io` effect (RFC 0114 I2), so the `io` rule already covers it. The keyword is `example`, as RFC 0113 W2 sets it.

The `Trap:` line stays as it is. It already lists `input`. The `more()` line stays as it is (RFC 0129 M1 to M8).

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does (`spec/core/kernel.md`). No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Keep "read a count first" in the new line.** Rejected: RFC 0129 gives `more()`, which lets a program read until the end of input without a count. The line says so.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the card as it stands on this tree, and on the card with the three edits above applied. Trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1083 | 1132 (+49) |
| The new `input()` line | 0 | 54 |
| The `Any` and `Ex` lines together | 39 | 34 (-5) |
| Core spec | unchanged | unchanged |

The whole card is 1132 tokens after this RFC, against a cap of 2,000. Core spec: no change in this RFC.

No program costs change. This RFC adds no construct.

## Test plan

This RFC adds no construct, so it adds no new conformance test and edits none. The rules the card states are tested by these tests, all of RFC 0114 and in force:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

The `more()` line is tested by the RFC 0129 tests (`kernel/more-sum`, `kernel/more-empty`, `kernel/more-then-input`). The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None. The question of a second built-in for end of input is decided by RFC 0129 (`more()`).
