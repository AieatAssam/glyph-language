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

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. It does not give `input()`'s type, what one call takes, or what happens at end of input. Programs that used `input()` guessed, and differently: `while c!=0-1` (end of input as -1), `while c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides these points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which tests for end of input. The card must say these things. It does not say them yet.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. The other lines of the kernel card stay as they are, including the `Trap:` line, which already lists `input`, and the `more()` line (RFC 0129).

1. Add this line after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test more() first.
```

2. Replace the `Ex:` line with `Ex: example e after a decl; e is Bool; calls no io function.` The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the `Any function may trap` line with `Any function may trap, and line() may trap input. No mark says so.` The clause for `input()` goes, because the new line states it. The clause for `line()` stays: RFC 0128 T8 makes `line()` trap `input` and the card must keep saying so.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `while c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Point end of input at `more()` only, without the "No value marks end" clause.** Rejected: the clause tells a model that `input()` cannot signal the end, which is the rule that stops the sentinel guesses above.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included. Figures are for the card as it is on main now.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1143 (+52) |
| The new `input()` line | 0 | 57 |
| `Ex:` line | 19 | 17 |
| `Any function may trap` line | 20 | 17 |
| `Trap:` line | unchanged | unchanged |
| Core spec | unchanged | unchanged |

The card goes from 1091 to 1143 tokens (+57 for the new line, -2 and -3 for the two changed lines), against a cap of 2,000. Core spec: no change in this RFC.

Program costs do not change: `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests, which exist under `conformance/kernel/` and are not changed:

- `input/sum` (`kernel/input-sum`, run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `input/eof` (`kernel/input-eof`, trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `input/err-value` (`kernel/input-err-value`, compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card wording is checked by a Node test that reads `spec/card.md` and compares the three changed lines exactly as Design 1 to 3 state them. That test is not a conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. Whether models use `more()` correctly for end of input is for the benchmark findings to show. RFC 0129 decides the built-in; this RFC only points at it.
