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

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in its trap clause and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. The rest of the card is unchanged.

1. Add this line directly after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the `Ex:` line with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The keyword is `example` (RFC 0113 W2 and W4). `ex` is not a keyword (RFC 0113 W1), so the card must not write it. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the `Any function may trap` line with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The clause for `input()` goes, because the new line in step 1 states it. The clause for `line()` stays: RFC 0128 T8 to T11 make `line()` trap `input` at end of input before any byte.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. RFC 0129 adds `more()`, which tests for end of input without trapping; its own card line states it. This RFC adds no pointer to `more()`.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Write `ex` in the `Ex:` line.** Rejected: `ex` is an identifier, not a keyword (RFC 0113 W1). The card would name a keyword that does not exist.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text`, one count per line, on the lines as written above.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card, measured on main) | 1091 | about 1143 (+52, line-sum estimate) |
| The new `input()` line | 0 | 57 |
| The `Ex:` line | 19 | 17 |
| The `Any function may trap` line | 20 | 17 |
| Core spec | unchanged | unchanged |

The whole-card figure after the change is the sum of line counts (+57 for the new line, -2 for `Ex:`, -3 for `Any`), so it may differ by a token or two from the whole-file count. The implementer measures the whole file and reports that number. The cap is 2,000.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same before and after this RFC.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by RFC 0114's tests, which exist on main:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. These tests are not changed.

The wording is checked by a Node test, not a conformance test. It reads `spec/card.md` and asserts that the line after `Int:` is the line in Design 1 exactly, that the `Ex:` line is the line in Design 2 exactly, that the `Any function may trap` line is the line in Design 3 exactly, and that the `Trap:` line still contains `input`. The merge bot checks the card against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish without a trap, unless it uses `more()` (RFC 0129). Whether the `input()` line should point to `more()` is not decided here. This RFC changes wording only, and `more()` already has its own card line.
