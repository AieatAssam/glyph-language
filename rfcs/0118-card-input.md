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

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in the trap list and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. The card as it stands is the base; the three old lines below are quoted exactly as they are in the card.

1. Insert this line directly after the line that starts `Int:` (the 64-bit line):

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line

```
Ex: example e after a decl; e is Bool; calls no io function or input.
```

with

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered. The keyword is `example`, as RFC 0113 W2 spells it.

3. Replace the line

```
Any function may trap, and input() and line() may trap input. No mark says so.
```

with

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line in step 1 states it. The `line()` clause stays: the card states no other trap for `line()` (RFC 0128 T11).

4. The `Trap:` line stays as it is. It already lists `input`.

Nothing else in `spec/card.md` changes. The diagnostics and lexical cards stay as they are.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Not decided here. `more()` is already in the card (RFC 0129); whether `input()` needs a further built-in is a separate decision.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the card files, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1143 (+52) |
| The new `input()` line | 0 | 57 (the line alone, as counted in the Design text) |
| The `Ex:` and `Any function may trap` lines together | 39 | 34 (-5) |
| Core spec | unchanged | unchanged |

The card cap is 2,000 tokens; the card is 1143 after the change. Core spec: no change in this RFC.

Program costs do not change. `main io{print input()}` is 6 tokens (counted). `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens (counted). Both are as in RFC 0114.

## Test plan

This RFC adds no grammar construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests, which exist on main:

- `kernel/input-sum` (run, rfc 0114): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap, rfc 0114): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error, rfc 0114): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

The card-wording guard is a Node test (`compiler/stage0/src/spec/card-input.test.ts`), not a conformance test. It reads `spec/card.md` and checks the three lines above exactly: the line after `Int:`, the `Ex:` line, and the `Any function may trap` line, and that the `Trap:` line still contains `input`. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish without a trap. Whether the language needs a second built-in for that is a separate decision. The benchmark findings should show how many tasks need it before anyone proposes one.
