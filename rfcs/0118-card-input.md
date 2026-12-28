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

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` in the Any line, the Ex line and the Trap list. It nowhere gives its type, what one call takes, or what happens at end of input. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each line is given as it must read after the edit. Lines not listed here do not change.

1. Add this line directly after the `Int:` line, as one line with no blank line before or after it:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test more() or read a count first.
```

2. Replace the `Any function may trap` line, which currently reads `Any function may trap, and input() and line() may trap input. No mark says so.`, with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the line added in step 1 states it. The `line()` clause stays, because step 1 does not cover `line()`.

3. Replace the `Ex:` line with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it. The keyword is `example`. The card must not spell it `ex`, which lexes as an identifier (RFC 0113 W1).

4. The `Trap:` line stays as it is. It already lists `input`.

5. The `more()` line stays as it is. RFC 0129 owns it. Step 1 names `more()` as the way to test for end of input.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. Adding it to the card is a separate wording change.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly with `input()` alone, because end of input is a trap. The card says that plainly, so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Decided by RFC 0129, whose card line is the `more()` line. This RFC does not change it.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included. The card as it stands in this checkout is 1081 tokens. The earlier figures of 797 and 859 do not match this tree and are withdrawn.

| Item | Before | After |
| --- | --- | --- |
| The new `input()` line (step 1) | 0 | 61 |
| `Any` and `Ex` lines together (steps 2 and 3) | 39 | 34 |
| Whole card, computed as 1081 + 61 - 5 | 1081 | 1137 |

The whole-card figure is the sum of the line counts above. The merge bot recounts the whole card against the 2,000-token cap. Core spec: no change in this RFC. Program costs do not change, because no program text changes.

## Test plan

This RFC adds no construct, so it adds no new conformance test. Its wording is checked by the card-guard Node test in its plan, not by a conformance test. The rules the card states are tested by RFC 0114's tests:

- `input/sum` (run): `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `input/eof` (trap): `main io{put input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `input/err-value` (compile-error): `main io{put input}`, E0301 at bytes 12 to 17. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None. End-of-input testing is decided by RFC 0129 (`more()`), and this RFC does not change it.
