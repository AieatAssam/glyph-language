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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line, and corrects the trap line so that `line()` keeps its trap. The card's rules are those of RFC 0114 as built, with RFC 0129 for `more()`. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides the points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which tests for end of input. The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each new line is given in full; the lines are quoted as they stand on main.

1. Add this line directly after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test with more(), or read a count first.
```

2. Replace the `Ex:` line, which reads `Ex: example e after a decl; e is Bool; calls no io function or input.`, with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line states it. The `line()` clause stays, because RFC 0128 T8 gives `line()` that trap.

4. The `Trap:` line and every other line of the card stay as they are.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (58 without it, 62 with it). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Leave out the `more()` pointer.** Rejected: without it the card tells a model to read a count and does not say that `more()` exists (RFC 0129). The pointer names an accepted built-in; it adds no rule.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the whole card file, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1148 (+57) |
| The new `input()` line | 0 | 62 |
| The `Ex:` line | 19 | 17 |
| The `Any function may trap` line | 20 | 17 |
| Core spec | unchanged | unchanged |

Net change to the card: +62 for the new line, -3 for the `Any` line, -2 for the `Ex` line. The card is 1148 tokens against a cap of 2,000. Core spec: no change in this RFC.

Program costs do not change: `main io{print input()}` is 6 tokens, and `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are counted with the spellings of RFC 0113 (`print`, `while`).

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by RFC 0114 tests, which exist on main and are not changed here. Each has `rfc: 0114`:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

The card's wording has no conformance test. The merge bot checks its size against the 2,000-token cap.

## Open questions

None. RFC 0129 answers the question of a built-in for reading until end of input, and its `more()` line is already on the card.
