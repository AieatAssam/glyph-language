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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it does at end of input. It does this in one line. The card's rules are those of RFC 0114 as built; this RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in the Any line and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides these points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. It does not say them now.

## Design

Normative. Apply these edits to `spec/card.md` as it stands (kernel section). Each edit names the whole line it replaces, by its exact current text.

1. Insert a new line directly after the line that begins `Types:`. That line is the card's first description of `Text` and `line()`, the other input built-in, so `input()` goes beside it:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end.
```

2. Replace the line that begins `Ex:`. Its current text is:

`Ex: example e after a decl; e is Bool; calls no io function or input.`

Replace it with:

`Ex: example e after a decl; e is Bool; calls no io function.`

The spelling `example` is already on the line (RFC 0113 W4). The words "or input" go: `input()` has the `io` effect (RFC 0114 I2), so "no io function" covers it.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

`Any function may trap, and line() may trap input. No mark says so.`

The `input()` clause goes, because step 1 states it. The `line()` clause stays: step 1 does not cover `line()`.

4. The `Trap:` line stays as it is. It already lists `input`.

No other line changes.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

The new line does not advise reading a count first. RFC 0114 I6 is still the rule that end of input traps, and the card now says so plainly, so models do not guess a sentinel. The card does not name `more()`, which RFC 0129 defines for loops over unknown input; RFC 0129 adds its own card line.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (52 with it, 48 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included. The after-figures are for a copy of `spec/card.md` with the four edits above applied.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1041 | 1088 (+47) |
| The new `input()` line | 0 | 52 |
| `Ex` line | 19 | 17 |
| `Any function may trap` line | 20 | 17 |
| `Trap` line | unchanged | unchanged |
| Core spec | 7180 | 7180 (unchanged) |

Caps: card 2,000 tokens; core 12,000 tokens. The gate's rule 9 reports card 1041/2000 and core 7180/12000 on this tree.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are as RFC 0114 gives them, with the keyword spellings in force.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by RFC 0114's tests, which are in force under `conformance/kernel/` (`rfc: 0114`):

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows a program that reads a count, then values.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

A Node test reads `spec/card.md` and checks the three changed lines, and the new line's place after `Types:`, exactly as Design 1 to 3 give them. It is a guard on the card's wording, not a conformance test.

## Open questions

None. RFC 0129 decides the question of a second built-in for end of input.
