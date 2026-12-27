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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line, and points to `more()` for the end of input. The card's rules are those of RFC 0114 as built and RFC 0129. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. Before this RFC the card named `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input were absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 decides the three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` (I5a). RFC 0129 (accepted) adds `more()`, which tells whether input remains (M1 to M7). The card must say these things, and the card already has a `more()` line.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each new line is quoted exactly as it must read.

1. Add this line directly after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. more() tells whether input remains.
```

2. Replace the `Ex:` line with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The keyword is `example` (RFC 0113 W1). `ex` is an identifier and does not appear here. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it.

3. Replace the `Any function may trap` line, which currently reads `Any function may trap, and input() and line() may trap input. No mark says so.`, with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line states it. The `line()` clause stays: RFC 0127 L7 and RFC 0128 T8 make `line()` trap input, and the card must keep saying so.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter. Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A second built-in for end of input.** Not decided here. RFC 0129 adds `more()`. The input line points to it and does not restate its rules.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the whole file `spec/card.md`, on this tree:

| Item | Tokens |
| --- | --- |
| `spec/card.md` before this RFC | 1081 |
| `spec/card.md` after Design 1 to 3 | 1130 (+49) |
| The new `input()` line, without its newline | 54 |
| The new `Ex:` line | 17 |
| The new `Any function may trap` line | 17 |
| Core spec | unchanged |

The cap is 2,000 tokens. The figures of an earlier version of this RFC (797 and 845) did not match this tree and are replaced by these. This RFC adds no grammar and no construct, so program costs do not change.

## Test plan

This RFC adds no construct, so it adds no new conformance test. Its card wording is guarded by a Node test, `compiler/stage0/src/spec/card-input.test.ts` (not a conformance test), which checks the three lines of Design 1 to 3 exactly and that the `Trap:` line still contains `input`. The rules the card states are tested by these in-force tests:

- `input/sum` (run, RFC 0114): `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first reading.
- `more/sum` (run, RFC 0129): `main io{var s=0 while more(){s=s+input()}print s}`, stdin `1` LF `2` LF `3` LF, stdout `6` LF, exit 0. Shows the end test.
- `input/eof` (trap, RFC 0114): `main io{put input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `input/err-value` (compile-error, RFC 0114): `main io{put input}`, E0301 at bytes 12 to 17. Shows that `input` takes `()`.

The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None for this RFC. The question RFC 0114 I6 left open, a second built-in for end of input, is answered by RFC 0129.
