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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built, and the end-of-input test is that of RFC 0129 (`more()`). This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in the trap clause and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides these points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which returns `false` at end of input. The card must say these things. It does not yet.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. The rest of the card is not changed.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test with more() first.
```

2. Replace the line that starts `Ex:` with this line. Its keyword is `example`, the spelling of RFC 0113 W2; `ex` is not a keyword. The words "or input" go, because `input()` and `more()` have the `io` effect, so the rule is already covered:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

3. Replace the line that starts `Any function may trap` with this line. Its `input()` clause goes, because item 1 states it. Its `line()` clause stays, because the card has no other line that says `line()` traps:

```
Any function may trap, and line() may trap input. No mark says so.
```

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Say "read a count first" instead of pointing at `more()`.** Rejected: RFC 0129 gives a test for end of input, and the card should name it.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included.

| Item | Tokens |
| --- | --- |
| `spec/card.md` (whole card) on this tree, before this RFC | 1091 (measured) |
| The new `input()` line (item 1) | 58 (measured) |
| The revised `Ex:` line (item 2) | 17 (measured) |
| The revised `Any function may trap` line (item 3) | 17 (measured) |
| Whole card after the change | measured by the implementer, reported in the PR body; cap 2,000 |
| Core spec | unchanged |

The three lines above are measured as text. The replaced lines they stand in for are removed from the card, so the net change to the card is the sum of the new lines minus the old lines they replace. The implementer measures the whole card after the edit.

Program costs do not change. This RFC adds no construct, so no program's rule changes.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by the in-force tests of RFC 0114 and RFC 0129:

- `kernel/input-sum` (run, RFC 0114): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin 3, 10, 20, -5, expect stdout `25` and exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap, RFC 0114): `main io{print input()}`, empty stdin, expect stderr `trap: input` and exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error, RFC 0114): `main io{print input}`, expect E0301 at bytes 14 to 19. Shows that `input` takes `()`.

These tests are not edited. The wording of the three changed card lines is guarded by a Node test in `compiler/stage0/src/spec/card-input.test.ts`, which the implementer writes. It is not a conformance test and it is not a construct. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that must read until end of input is answered by `more()` (RFC 0129), so the question of a second built-in for it is closed. Whether `more()` needs a different spelling is not decided here.
