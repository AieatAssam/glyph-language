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

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in the `Any function may trap` line and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. Three edits to the kernel section of `spec/card.md`, applied to the card as it is on main. The card has no `Int:` line; the anchors below are the lines as they stand.

1. Insert one line directly after the line that starts `Types:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so "no io function" already covers it.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes because point 1 states it. The `line()` clause stays: `line()` also traps input, and removing it would drop a trap the card has to name.

The `Trap:` line, the `more()` line and every other line stay as they are.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out. Dropping it saves only the tokens of that sentence.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Not decided here. `more()` is already on the card, and RFC 0114 leaves any further built-in to a separate decision.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the current checkout, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1143 expected (+52) |
| The new `input()` line | 0 | 57 |
| `Ex` and `Any` lines together | 39 | 34 (-5) |
| Core spec | unchanged | unchanged |

The "after" figure is the sum of the counted lines, not a count of the edited file. The implementer runs the counter on the edited card and reports that figure in the PR body. The cap is 2,000 tokens.

The earlier figures in this RFC (797 and 845) do not match the card on main and are not used.

This RFC adds no grammar production, so the cost of programs does not change.

## Test plan

This RFC adds no construct and no conformance test. The rules the card states are tested by RFC 0114's tests, which exist on main and are not changed:

- `kernel/input-sum` (run, rfc 0114): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3`, `10`, `20`, `-5`, each followed by LF; expect stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap, rfc 0114): `main io{print input()}`, empty stdin; expect stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error, rfc 0114): `main io{print input}`, E0301 at bytes 14 to 19 (the name `input`, end exclusive). Shows that `input` takes `()`.

A card guard is a Node test, not a conformance test. It reads `spec/card.md` and checks the three edited lines and that the `Trap:` line still names `input`. It is a check on wording, not a construct.

## Open questions

1. A program that must read until end of input cannot finish without a trap. Whether the language needs a second built-in for that is a separate decision. The benchmark findings should show how many tasks need it before anyone proposes one.
