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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line, and names `more()` as the test for end of input. The card's rules are those of RFC 0114 and RFC 0129 as built; this RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in its `Any function may trap` line and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides these points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which tells a program whether input remains. The card must say these things. It does not say them yet.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Line names refer to the card as it stands on this tree.

1. Add this line directly after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; call more() to test for it.
```

2. Replace the `Ex:` line with `Ex: example e after a decl; e is Bool; calls no io function.` The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it. The keyword is spelled `example`, not `ex` (RFC 0113 W1 and W4): `ex` lexes as an identifier.

3. Replace the `Any function may trap` line with `Any function may trap, and line() may trap input. No mark says so.` The clause about `input()` goes, because the new line states it. The clause about `line()` stays: RFC 0127 makes `line()` trap `input` at end of input, and the card must keep saying so.

4. The `Trap:` line stays as it is. It already lists `input`.

5. Lines for `more()` (RFC 0129) and for other built-ins are not changed by this RFC. They keep their place after the `Any` line.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence rules out reading characters with `input()`.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Keep "No value marks end; read a count first."** Rejected: it omits `more()`, the built-in RFC 0129 gives for a loop that reads until input ends.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on this tree, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `Ex`, `Any` and `Trap` lines, with the new `input()` line where it is added | 78 | 130 |
| The new `input()` line alone | 0 | 60 |
| `spec/card.md` (whole card) | 1068 | about 1120 (1068 + 52); the implementer measures after the edit and reports it in the PR body |
| Core spec | unchanged | unchanged |

The cap is 2,000 tokens for the card. This RFC adds 52 tokens to the card. Core spec: no change.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by RFC 0114's tests:

- `input/sum` (run): `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `input/eof` (trap): `main io{put input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `input/err-value` (compile-error): `main io{put input}`, E0301 at bytes 12 to 17. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's text is guarded by a Node test (`compiler/stage0/src/spec/card-input.test.ts`) that checks the lines in Design 1 to 3 exactly and that the `Trap:` line contains `input`. That test is a guard on the card, not a conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. Should the card say that the byte ending a number is not consumed (RFC 0114 I3c, I7)? RFC 0127 L6 depends on it when `line()` follows `input()`. This RFC does not add it. One more sentence on the `input()` line would decide it; the benchmark findings should show whether models get that case wrong.
