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

Normative. The kernel section of `spec/card.md` changes as follows. Each quoted line is the exact new text, with no trailing space.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The keyword is `example` (RFC 0113 W1), so the card spells it so. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line `Any function may trap, and input() may trap input. No mark says so.` with:

```
Any function may trap. No mark says so.
```

4. The `Trap:` line stays as it is. It already lists `input`.

The input line does not say "read a count first". A count is one way to read to the end of input, not the only one, and the card must not tell models that it is. The line states the trap and that no value marks the end. The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves a few tokens by the counter. Rejected: the findings show models reach for byte and line reads (`wh c!=10`), and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A built-in for end of input.** Not decided here. RFC 0129 decides it (`more()`), and its card line is its own.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text`, trailing newline included per line. The whole-card count is the sum of the changed lines against the card as measured in this checkout (1010 tokens); the gate's card count (rule 9) is the check after the edit.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1010 | 1053 (+43) |
| The new `input()` line | 0 | 52 |
| `Ex` line | 19 | 17 |
| `Any` line | 17 | 10 |
| `Trap` line | unchanged | unchanged |
| Core spec | unchanged | unchanged |

The card's cap is 2,000 tokens. Core spec: no change in this RFC.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by the conformance tests RFC 0114 adds, which already exist under `conformance/kernel/`, each with `rfc: 0114`:

- `input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Card wording is not a conformance construct. A Node test, `compiler/stage0/src/spec/card-input.test.ts`, reads `spec/card.md` and checks that the line after the `Int:` line is exactly the input line of Design 1, that the `Ex:` line is exactly the line of Design 2, that the line `Any function may trap. No mark says so.` is present, and that the `Trap:` line contains `input`.

The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish without a trap, unless it reads a count. RFC 0129 adds `more()` for that. This RFC neither adds it nor changes its card line.
