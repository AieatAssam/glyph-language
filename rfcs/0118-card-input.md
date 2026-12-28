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

Normative. The kernel section of `spec/card.md` changes as follows. Each old line is matched by its prefix; the new text is exact.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The word `example` is the keyword of RFC 0113 W2. `ex` is an identifier and must not appear in the card. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

```
Any function may trap. line() may trap input. No mark says so.
```

The `input()` clause goes, because the line in item 1 states it. The `line()` clause stays: RFC 0127 L7 makes `line()` trap `input` at end of input, and this wording keeps that.

4. The `Trap:` line stays as it is. It already lists `input`.

5. The `more()` line stays as it is. It is in force under RFC 0129.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input with `input()`, because end of input is a trap. RFC 0129's `more()` is the way to read until input ends. This RFC does not change that. The card now says plainly that `input()` gives no end marker, so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Already decided: RFC 0129 is accepted and puts `more()` on the card. This RFC leaves its line unchanged.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the card of this tree, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1083 | 1134 (+51) |
| The new `input()` line | 0 | 57 |
| `Ex` and `Any` lines together | 39 | 33 (-6) |
| Core spec | unchanged | unchanged |

The whole card goes from 1083 to 1134 tokens, against a cap of 2,000. The 1083 base differs from the figure in the earlier draft of this RFC (797), which was measured on an older card; the counts above are the ones this tree gives. The "after" figure was measured on the card with the three edits applied.

Program costs do not change: this RFC adds no form and changes no program.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests, which exist in `conformance/kernel/` and are not changed here:

- `kernel/input-sum` (run): reads a count, then that many integers, and sums them. Shows the count-first rule.
- `kernel/input-eof` (trap): reads with no input left. Shows end of input as a trap, `trap: input`.
- `kernel/input-err-value` (compile-error): uses `input` without `()`. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The wording of the card's three changed lines is checked by a Node test that reads `spec/card.md` (an implementation check, not a conformance test). The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None for this RFC. The question of a second built-in for reading until end of input is answered by RFC 0129 (`more()`).
