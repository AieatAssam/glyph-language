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

Normative. The kernel section of `spec/card.md` changes as follows. The lines named here are the lines on main today; each replacement is exact text.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` with this line. Its keyword is `example`, the spelling RFC 0113 gives the statement; the older `ex` is not a keyword. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

```
Ex: example e after a decl; e is Bool; calls no io function.
```

3. Replace the line that starts `Any function may trap` with this line. Its input clause goes, because the new line in Design 1 states that `input()` traps. The clause "and line() may trap input" goes with it: `line()` is a function, so the first sentence covers it, and the `Trap:` line lists `input` as a trap kind.

```
Any function may trap. No mark says so.
```

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input with `input()` alone, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Not changed here. The card already has a `more()` line; this RFC does not alter it.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the whole file, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1136 (+45) |
| The new `input()` line | 0 | 57 |
| The `Ex:` line | 19 | 17 |
| The `Any function may trap` line | 20 | 10 |
| Core spec | unchanged | unchanged |

The card cap is 2,000 tokens. The after-count is for the card as it stands on main plus the three edits above.

Program costs do not change: `main io{print input()}` is 6 tokens; `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests, which exist on main:

- `kernel/input-sum` (run): reads a count, then that many integers, and prints their sum. Shows the count-first rule.
- `kernel/input-eof` (trap): `input()` with empty stdin. Shows end of input as a trap `input`.
- `kernel/input-err-value` (compile-error): `input` used without `()`, E0301. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. A Node test reads `spec/card.md` and checks the three changed lines against the text in Design 1 to 3 exactly. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None.
