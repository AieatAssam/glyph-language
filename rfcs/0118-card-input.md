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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line and corrects three lines that name `input` or examples. The card's rules are those of RFC 0114 and RFC 0129 as built. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 decides the three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which tests for end of input. The card must say these things.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each line is matched by its current first words. Keywords are spelled as the card spells them (`print`, `return`, `example`, RFC 0113 W2).

1. Insert this line directly after the line beginning `Int: 64-bit.`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end: read a count first, or test more() before each call.
```

2. Replace the line beginning `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go. `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it.

3. Replace the line beginning `Any function may trap` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line states it. The `line()` clause stays: `line()` traps on input end (RFC 0128 T8 to T11).

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in.** Already decided by RFC 0129 (accepted). The new line names it, and adds no built-in.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included.

| Item | Main | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1151 (+60) |
| The new `input()` line | 0 | 65 |
| Core spec | unchanged | unchanged |

The whole card goes from 1091 to 1151 tokens, against a cap of 2,000. The count is of the card with all three line changes applied.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Neither program changes under this RFC.

## Test plan

This RFC adds no construct and no conformance test. The rules the card states are tested by existing in-force tests. They are not edited:

- `kernel/input-sum` (run, `rfc: 0114`): source `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3`, `10`, `20`, `-5` (one per line), stdout `25`, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap, `rfc: 0114`): source `main io{print input()}`, empty stdin, stderr `trap: input`, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error, `rfc: 0114`): source `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

The merge bot checks the card size against the 2,000-token cap.

## Open questions

None. RFC 0129 decides the end-of-input test with `more()`.
