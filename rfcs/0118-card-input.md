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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 and RFC 0129 as built; this RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in the list of names that cannot be bound and in the trap clause of the `Any function may trap` line. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `while c!=0-1` (end of input as -1), `while c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each replacement line is exact, byte for byte, without its trailing newline.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end: test more() first, or read a count.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The keyword is `example`, as RFC 0113 W2 gives it. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the line added in step 1 states it. The `line()` clause stays, because RFC 0127 L5 makes `line()` trap `input`.

4. The `Trap:` line stays as it is. It already lists `input`.

No other line of the card changes. In particular the `more()` line, which RFC 0129 added, stays as it is.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Rejected: `while c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out. Its cost is in the Cost table.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A second built-in for end of input.** Already decided by RFC 0129 (`more()`). The card line points to it, so this RFC adds no built-in.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1148 (+57) |
| The new `input()` line | 0 | 62 |
| The `Ex:` line | 19 | 17 |
| The `Any function may trap` line | 20 | 17 |
| The `Trap:` line | unchanged | unchanged |
| Core spec | unchanged | unchanged |

The "after" total is the measured "before" total plus the counted new and changed lines. The implementer measures the whole card after the edit and reports that figure in the PR body. The cap is 2,000 tokens.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's wording is checked by a Node test that reads `spec/card.md` and compares the three changed lines exactly. That test guards wording and is not a conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that reads until end of input uses `more()` (RFC 0129) and needs no second built-in. Whether the name `more` costs model errors is for the benchmark findings to show. RFC 0129 Alternatives names the rename that would follow.
