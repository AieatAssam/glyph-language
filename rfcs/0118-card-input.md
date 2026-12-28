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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built and of RFC 0129 (`more()`); this RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Lines are quoted exactly as they stand in the card on this tree.

1. Add this line after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test more() first or read a count.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The keyword is `example` (RFC 0113 W1). The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line in item 1 states it. The `line()` clause stays: RFC 0128 T8 makes `line()` trap `input`, and the new `input()` line does not say so.

4. The `more()` line (RFC 0129) stays as it is, directly after the `Any` line. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

End of input is a trap for `input()`. `more()` (RFC 0129) is the built-in that tells a program the input has ended, so the card points to it. A program that reads a known count of values needs neither.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter. Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Decided by RFC 0129, which is accepted. This RFC only points to it.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text` on each line, measured 2026-12-28 on this tree.

| Item | Before | After |
| --- | --- | --- |
| The new `input()` line | 0 | 61 |
| `Ex:` line | 19 | 17 |
| `Any function may trap` line | 20 | 17 |
| `Trap:` and `more()` lines | unchanged | unchanged |
| Whole card (`spec/card.md`) | 1083 (measured) | about 1139 (1083 + 61 - 2 - 3) |
| Core spec | unchanged | unchanged |

The whole-card figure after the edit is measured by the implementer on the edited file and reported in the PR body. The sum of the line counts above is the estimate. Cap: 2,000.

Program costs do not change. `main io{put input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests:

- `input/sum` (run): `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `input/eof` (trap): `main io{put input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `input/err-value` (compile-error): `main io{put input}`, E0301 at bytes 12 to 17. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's size is checked by the merge bot against the 2,000-token cap. The card lines are checked by a Node test that compares them with the exact text in Design items 1 to 3.

## Open questions

1. None for this RFC. Whether `more()` (RFC 0129) fits the benchmark is for the benchmark findings to show, not for this card wording.
