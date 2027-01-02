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

Normative. The kernel section of `spec/card.md` changes as follows. Each line quoted is the exact text of the card.

1. Insert this line directly after the line that begins `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first or test more().
```

2. Replace the line

```
Ex: example e after a decl; e is Bool; calls no io function or input.
```

with

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line

```
Any function may trap, and input() and line() may trap input. No mark says so.
```

with

```
Any function may trap, and line() may trap input. No mark says so.
```

The clause for `input()` goes, because the new line in step 1 states it. The clause for `line()` stays, because no other line states it.

4. The `Trap:` line and the `more():` line stay as they are. The `more():` line comes from RFC 0129, which this RFC does not change.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter. Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Adopted by RFC 0129, not by this RFC.

## Cost

Counted with `sbx python3 -m tools.check.tokens`. Whole card on this checkout: 1091 tokens before the change, against a cap of 2,000. The three changed lines, counted alone:

| Line | Before | After |
| --- | --- | --- |
| `Ex:` | 19 | 17 (-2) |
| `Any function may trap` | 20 | 17 (-3) |
| The new `input():` line (step 1) | 0 | 60 (+60) |

Net change to the card: +55 tokens, so the whole card is about 1146 tokens after this RFC. The whole-card count after the edit is not measured here; the net change is the sum of the three line counts.

Core spec: no change in this RFC.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's in-force tests, which are not changed:

- `kernel/input-sum` (run, `rfc: 0114`): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap, `rfc: 0114`): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error, `rfc: 0114`): `main io{print input}`, E0301 at bytes 14 to 19, the name `input`. Shows that `input` takes `()`.

A Node test, `compiler/stage0/src/spec/card-input.test.ts`, is not a conformance test. It reads `spec/card.md` and asserts that the line after `Int:` is the line in Design step 1, that the `Ex:` line and the `Any function may trap` line are the lines in Design steps 2 and 3, and that the `Trap:` line still contains `input`.

The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None. End-of-input testing is decided by RFC 0129 (`more()`).
