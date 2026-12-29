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

Normative. The kernel section of `spec/card.md` changes as follows. Every other line stays as it is, byte for byte.

1. Insert one line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` with this line. The keyword is `example` (RFC 0113 W2). `input()` is dropped from the list of forbidden calls because it has the `io` effect (RFC 0114 I2), so "calls no io function" already covers it:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with this line. Only the `input()` clause goes, because the new line in step 1 states it. The `line()` clause stays: it is the rule of RFC 0127 L5, which is in force:

```
Any function may trap, and line() may trap input. No mark says so.
```

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Drop the `line()` clause from the `Any` line.** Rejected: it removes a rule of RFC 0127 L5 that the card still needs. Only the `input()` clause is redundant.

## Cost

Counted with `sbx python3 -m tools.check.tokens`. Line counts were run on each line as text; the whole-card counts were run on the card file before and on a copy of it with Design 1 to 3 applied.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1143 (+52) |
| The new `input()` line | 0 | 57 |
| `Ex:` line | 19 | 17 |
| `Any function may trap` line | 20 | 17 |
| `Trap:` line | unchanged | unchanged |
| Core spec | unchanged | unchanged |

The whole card stays far under the cap of 2,000. No program cost changes, because no grammar or rule changes.

## Test plan

This RFC adds no construct and no grammar production, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests, which are in the tree under `conformance/kernel/`:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each of these tests has `rfc: 0114`. The card's wording is guarded by a Node test named in `rfcs/0118.plan.md`, which is not a conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. End of input traps `input()`. A program that reads until end of input can test for it with `more()` (RFC 0129), which skips spaces, tabs, CR and LF and returns `false` at end of input. Whether a further built-in is needed is a separate decision. The benchmark findings should show how many tasks need it before anyone proposes one.
