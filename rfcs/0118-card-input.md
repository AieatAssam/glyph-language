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

Normative. The kernel section of `spec/card.md` changes as follows. Each line is quoted as it stands on main.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test with more() first.
```

2. Replace the line `Ex: example e after a decl; e is Bool; calls no io function or input.` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it. The keyword stays `example` (RFC 0113 W2).

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line states it. The `line()` clause stays (RFC 0128 T8 to T11).

4. The `more(): io Bool` line and the `Trap:` line stay as they are. `more()` is RFC 0129's built-in; the new `input()` line names it as the way to test for end of input before a call.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. `more()` (RFC 0129) is the way to ask first. The card now says so plainly, so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Tell models to read a count first, with no mention of `more()`.** Rejected: a program that reads until end of input cannot do that, and `more()` is the built-in for it.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the whole file, trailing newline included, against the card as it stands on main.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1144 (+53) |
| The new `input()` line | 0 | 58 |
| The two changed lines (`Ex`, `Any`) together | net -5 | |
| Core spec | unchanged | unchanged |

The whole card goes from 1091 to 1144 tokens, against a cap of 2,000. Core spec: no change in this RFC.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct and no new conformance test. The rules the card states are tested by RFC 0114's tests, which are on main under these paths. Each has `rfc: 0114` in its meta block and is not edited here:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3`, `10`, `20`, `-5` (each then LF), stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19, the name `input` without `()`.

The card's wording is checked by the three exact lines in Design 1 to 3. The merge bot checks the card's size against the 2,000-token cap.

## Open questions

None. The question of how to read until end of input is answered by `more()` in RFC 0129.
