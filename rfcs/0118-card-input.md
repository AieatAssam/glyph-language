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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built, and it names `more()` from RFC 0129 as the way to stop cleanly. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides the points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 (accepted) adds `more()`, which is `true` until input ends. The card must say these things. The card as it stands says none of the `input()` rules, and it has the `more()` line but not the `input()` line that tells a model when to use it.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each line is exact.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end: test more() first, or read a count first.
```

2. Replace the `Ex:` line with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The keyword is `example`, as RFC 0113 W4 sets. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the `Any function may trap` line with:

```
Any function may trap, and line() may trap input. No mark says so.
```

Its `input()` clause goes, because the new line in item 1 states it. The `line()` clause stays, because the new line does not state it (RFC 0127 L5).

4. The `Trap:` line, the `more():` line and the diagnostics and lexical cards stay as they are.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. A program that reads an unknown number of values can stop cleanly with `more()` (RFC 0129), which the new line names. A program that reads a count first needs no `more()`. Either way the card now says what end of input does, so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter. Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Leave out "test more() first".** Rejected: a model that has read RFC 0129's `more()` line still has to know which read to pair with it.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, the whole file, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1068 | 1126 (+58) |
| The three lines in items 1 to 3, together | 0 | 97 |
| Core spec | unchanged | unchanged |

Before is the card as it stands in this tree. After is a copy of that card with only items 1 to 3 applied. The implementer measures the card again after the edit and reports the figure in the PR body. The cap is 2,000 tokens.

No program costs change. This RFC changes no construct, so no program tokenises differently.

## Test plan

This RFC adds no construct and no conformance test. The rules the card states are tested by these existing tests:

- `kernel/input-sum` (run, RFC 0114): reads a count, then that many integers.
- `kernel/input-eof` (trap, RFC 0114): `input()` at end of input traps `input`.
- `kernel/input-err-value` (compile-error, RFC 0114): `input` without `()`.
- `kernel/more-then-input` (run, RFC 0129): `more()` before `input()`.

The card lines are checked by a Node test, not a conformance test. It reads `spec/card.md` and asserts that the line after `Int:` is item 1, that the `Ex:` line is item 2, that the `Any function may trap` line is item 3, and that the `Trap:` line still contains `input`. Its file is `compiler/stage0/src/spec/card-input.test.ts`. It uses only the Node standard library.

The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None. RFC 0118 previously asked whether a second built-in was needed for reading until end of input. RFC 0129 answers that with `more()`.
