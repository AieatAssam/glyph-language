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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line, and names `more()` (RFC 0129) as the test for end of input. The card's rules are those of RFC 0114 and RFC 0129 as built; this RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. Before this change the card names `input()` only in the `Any` line, the `Ex` line, the trap list and the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which is false at end of input and lets a program stop cleanly. The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows.

1. Add this line directly after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. Test end with more() first.
```

2. Replace the `Ex:` line with `Ex: example e after a decl; e is Bool; calls no io function.` The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered. The keyword is `example`, as in RFC 0113 W2.

3. Replace the `Any function may trap` line with `Any function may trap, and line() may trap input. No mark says so.` The `input()` clause goes, because the new line states it. The `line()` clause stays: RFC 0127 L5 makes `line()` trap `input` at end of input, and this card line is the only place that says so.

4. The `Trap:` line stays as it is. It already lists `input`.

5. The `more():` line that RFC 0129 adds stays as it is.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it.

A program that reads an unknown number of values ends its loop with `more()` (RFC 0129), not with a sentinel. The input line names that test, so models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Rejected: the findings show models reach for byte or line reads (`wh c!=10`), and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Leave end of input to `more()` with no mention in the input line.** Rejected: the input line is where a model looks for how to read, so it names the test.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text`, one line at a time, without the trailing newline. The whole card, measured with `sbx python3 -m tools.check.tokens spec/card.md`, is 1091 tokens before this RFC, with the RFC 0129 line already in it.

| Item | Before | After |
| --- | --- | --- |
| The new `input()` line | 0 | 54 |
| `Ex:` line | 19 | 17 |
| `Any function may trap` line | 20 | 17 |
| Whole card | 1091 | about 1140 (1091 + 54 - 2 - 3) |

The card cap is 2,000 tokens. The merge bot's count of the whole file is the one that binds. Core spec: unchanged in this RFC.

Program costs do not change (measured, print form): `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. `main io{var s=0 while more(){s=s+input()}print s}` is 18 tokens.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by the in-force tests of RFC 0114. Each test id is its path under `conformance/` without `.test`:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None. Whether a second built-in is needed for end of input is decided by RFC 0129. Whether the name `more` suits the models is for the benchmark to show (RFC 0129, open question 1).
