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

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `while c!=0-1` (end of input as -1), `while c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Every other line stays as it is.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` with this line. The keyword is `example` (RFC 0113 W2). The word `ex` is an identifier and may not be written here.

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line that starts `Any function may trap` with this line:

```
Any function may trap. No mark says so. line() may trap input.
```

The clause about `input()` goes, because item 1 states it. The clause about `line()` stays, because no other line of the card says that `line()` can trap input.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does.

RFC 0114 leaves none of the three points unsaid. A program reading an unknown number of values cannot stop cleanly with `input()` alone, because end of input is a trap. RFC 0129 adds `more()` for that case and adds its own card line. This RFC does not change that line.

## Alternatives

- **Drop "Never reads text."** Rejected: `while c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, on the whole file and on each line alone.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1083 | 1134 (+51) |
| The new `input()` line | 0 | 57 |
| The `Ex:` line | 19 | 17 |
| The `Any function may trap` line | 20 | 16 |
| Core spec | unchanged | unchanged |

Net change: +57 - 2 - 4 = +51, against a cap of 2,000 for the card. Core spec: no change in this RFC.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. `main io{print input}` is 6 tokens.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by these in-force tests of RFC 0114. This RFC does not edit them.

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3`, `10`, `20`, `-5` (one per line), stdout `25`, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input`, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

A Node test under `compiler/stage0` reads `spec/card.md` and checks the three changed lines exactly as written in Design 1 to 3, and that the `Trap:` line still contains `input`. This is a check on card wording, not a conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None. The question of a second built-in for end of input is decided by RFC 0129 (`more()`).
