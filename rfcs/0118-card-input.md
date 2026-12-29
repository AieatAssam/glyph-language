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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built; this RFC changes wording only. No rule, token, trap kind or error code changes. The `more()` line that RFC 0129 adds to the card is not changed here.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `while c!=0-1` (end of input as -1), `while c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Nothing else in the card changes.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The keyword is `example`, as in the card now and in RFC 0113 W2. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line in item 1 states it. The `line()` clause stays, because the card does not state that trap anywhere else.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

The card's reserved-name line (`Binding Int, Bool, ...`) is not changed here. The 2026-12-29 ruling covers it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot end its loop with `input()` alone, because end of input traps. RFC 0129 adds `more()` for that case. This RFC does not change it. The card now says what `input()` does at end of input, so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Rejected: `while c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out. It is four tokens of the new line.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Keep the line `Ex: ex e ...`.** Rejected: `ex` is not a keyword (RFC 0113 W1 and W2; 2026-12-28 ruling).

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1143 (+52) |
| The new `input()` line | 0 | 57 |
| The `Ex:` and `Any function may trap` lines | not separately counted | the rest of the +52 |
| Core spec | unchanged | unchanged |

The cap is 2,000 tokens for the card. The card after this RFC is 1143 tokens.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as under RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests, which exist and are not changed here:

- `kernel/input-sum` (run, rfc 0114): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap, rfc 0114): `main io{print input()}`, empty stdin, exit 1, stderr `trap: input` LF. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error, rfc 0114): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

The card's wording is checked by a Node test that reads `spec/card.md` (`compiler/stage0/src/spec/card-input.test.ts`). It is a guard on the three changed lines, not a conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. Resolved by RFC 0129 (accepted): a program that must read until end of input uses `more()`. This RFC does not change it.
