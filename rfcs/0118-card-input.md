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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line, and points to `more()` (RFC 0129) for ending a read. The card's rules are those of RFC 0114 and RFC 0129 as built; this RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides these points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which returns `false` at end of input without trapping. The card must say these things in one place. Today it does not.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. The line numbers are not fixed; the anchors are the line prefixes given.

1. Insert this line directly after the line that starts `Int: 64-bit.` and before the line that starts `Any function may trap`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; use more() or read a count first.
```

2. Replace the whole line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it. The keyword is `example` (RFC 0113), not `ex`.

3. Replace the whole line that starts `Any function may trap` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The clause "input() and" goes, because the new line in step 1 states it. The clause "line() may trap input" stays, because the new line does not cover `line()`.

4. The line that starts `more():` stays as it is (RFC 0129).

5. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (61 with it, 57 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A second built-in for reading until end of input.** Already decided by RFC 0129 (`more()`). This RFC refers to it and does not decide it again.

## Cost

Counted with `sbx python3 -m tools.check.tokens`. Whole-file counts include the trailing newline; line counts are of the line text alone.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1068 | 1124 (+56) |
| New `input()` line | 0 | 61 |
| `Ex:` line | 19 | 17 (-2) |
| `Any function may trap` line | 20 | 17 (-3) |
| Core spec | unchanged | unchanged |

The whole card goes from 1068 to 1124 tokens, against a cap of 2,000. Core spec: no change in this RFC. No program changes: no grammar or rule changes.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by tests already in force under RFC 0114:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Card wording is guarded by a Node test, `compiler/stage0/src/spec/card-input.test.ts`. It reads `spec/card.md` and asserts that the line of Design 1 follows the `Int: 64-bit.` line, that the lines of Design 2 and 3 equal the text given there, and that the `Trap:` line still contains `input`. It is a guard on three lines, not a conformance test, and it tests no construct.

The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None. The question of a second built-in for reading until end of input is answered by RFC 0129 (`more()`), which the card line now names.
