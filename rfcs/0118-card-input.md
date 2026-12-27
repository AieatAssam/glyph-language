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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built, with the end-of-input pointer of RFC 0129. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card named `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input were absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which tells a program whether input has ended. The card must say these things in one line. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. The three lines are exact; the implementer copies them character for character.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test more() first.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered. The keyword is `example`, as RFC 0113 W1 states.

3. Replace the line that starts `Any function may trap` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line in step 1 states it. The `line()` clause stays: `line()` traps `input` at end of input (RFC 0127 L5, RFC 0128 T8).

4. The `Trap:` line stays as it is. It already lists `input`. The `more()` line stays as it is (RFC 0129).

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Say "read a count first" instead of "test more() first".** Rejected: RFC 0129 adds `more()`, which the card now names, and a count-first rule would send models back to the sentinel guesses above.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included, on this checkout.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1081 | 1133 (+52) |
| The new `input()` line | 0 | 57 |
| The `Ex:` line | 19 | 17 |
| The `Any function may trap` line | 20 | 17 |
| Core spec | unchanged | unchanged |

The whole card goes from 1081 to 1133 tokens against a cap of 2,000. The RFC's earlier figure of 797 does not match this checkout and is withdrawn; the implementer re-measures and reports the count in the PR body.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by RFC 0114's tests, which are in force and are not edited:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3`, `10`, `20`, `-5`, each on its own line. Shows the count-first use.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, `trap: input`, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's wording is checked by a Node test, `compiler/stage0/src/spec/card-input.test.ts`, which reads `spec/card.md` and asserts the three changed lines and that the `Trap:` line still contains `input`. It is a guard on the card, not a conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None for this RFC. Whether a second built-in is needed for end of input is answered by RFC 0129.
