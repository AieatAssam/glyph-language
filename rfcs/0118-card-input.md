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

Normative. The kernel section of `spec/card.md` changes as follows. The card's other lines, including `Trap:`, `Types:`, `Int:` and the `more()` line, do not change.

1. Add this line directly after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the `Ex:` line with this line. The keyword is `example`, as RFC 0113 W2 spells it; the words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

3. Replace the `Any function may trap` line with this line. The input clause for `input()` goes, because the new line states it. The `line()` clause stays: the card states it nowhere else, and RFC 0128 T8 to T11 keep it:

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
- **A separate `more()` built-in for end of input.** Not decided here. The card already names `more()` as a separate built-in; this RFC does not change it.

## Cost

Counted with `sbx python3 -m tools.check.tokens` (candidate card written to a scratch file, trailing newline included).

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1143 (+52) |
| The new `input()` line | 0 | 57 |
| Core spec | unchanged | unchanged |

Program costs do not change. Spelled as the in-force tests spell them (`print`, `while`):

- `main io{print input()}`: 6 tokens.
- `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`: 31 tokens.

Both match RFC 0114.

The card cap is 2,000 tokens. Core spec: no change in this RFC.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's in-force tests, which this RFC does not edit:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, count-first rule.
- `kernel/input-eof` (run, trap `input`): `main io{print input()}`, end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19, the name `input` used without `()`.

Each test's `rfc:` line names RFC 0114. Implementers may also add a Node guard test that reads `spec/card.md` and checks the three changed lines. That guard is not a conformance test and is not a construct.

## Open questions

1. A program that must read until end of input cannot finish without a trap. Whether the language needs a second built-in for that is a separate decision. The benchmark findings should show how many tasks need it before anyone proposes one.
