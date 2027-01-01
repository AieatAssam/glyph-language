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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built, with a pointer to `more()` from RFC 0129. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "Any function may trap, and input() and line() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides these points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Keyword spellings are those of RFC 0113 (`print`, `return`, `example`, `while`).

1. Add this line after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end: test more() first, or read a count.
```

2. Replace the `Ex:` line with `Ex: example e after a decl; e is Bool; calls no io function.` The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the `Any function may trap` line with `Any function may trap, and line() may trap input. No mark says so.` The `input()` clause goes, because the new line states it. The `line()` clause stays, because no other card line says that `line()` traps.

4. The `Trap:` line and the `more()` line stay as they are. The `more()` line is RFC 0129's and already in the card.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. This RFC leaves it out to keep the change to the points above.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a loop over unknown values cannot end on `input()` alone. RFC 0129 adds `more()` for that, and the new line names it. This RFC does not change RFC 0129.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (62 with it, 58 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Leave out the pointer to `more()`.** Rejected: RFC 0129 is the way to stop a loop cleanly, and the card must say where it says how input ends.

## Cost

Counted with `sbx python3 -m tools.check.tokens`. The card counts are for `spec/card.md` before this RFC, and for a copy with the three edits applied, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1148 (+57) |
| The new `input()` line | 0 | 62 |
| `Ex` line | 19 | 17 |
| `Any function may trap` line | 20 | 17 |
| Core spec | unchanged | unchanged |

The net change is +57 tokens, against a card cap of 2,000. Core spec: no change in this RFC.

Program costs, in the spellings of RFC 0113: `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. This RFC changes neither.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests, named by their ids:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. None in this RFC. The second built-in for reading until end of input is RFC 0129's decision.
