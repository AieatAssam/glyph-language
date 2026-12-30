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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one new line and rewrites two existing lines. The card's rules are those of RFC 0114 and RFC 0129 as built. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. No other line changes.

1. Add this line after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test more() or read a count first.
```

2. Replace the `Ex:` line with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it. The keyword is `example` (RFC 0113).

3. Replace the `Any function may trap` line with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because item 1 states it. The `line()` clause stays: RFC 0128 T8 makes `line()` trap `input` at end of input, and this line is the card's only mention of that.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. The card does not name a sentinel value, because RFC 0114 I6 forbids one.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in.** Already decided by RFC 0129 (accepted). The new line points to it; this RFC adds nothing for it.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the whole file, trailing newline included:

| Item | Tokens |
| --- | --- |
| `spec/card.md` before | 1091 |
| The new `input()` line (Design 1) | 61 |
| `Any` and `Ex` lines before (Design 2, 3) | 39 |
| `Any` and `Ex` lines after (Design 2, 3) | 34 |
| `spec/card.md` after | 1147 (+56) |

The card cap is 2,000 tokens, so 1147 is within it. Core spec: unchanged. No construct changes, so no program changes and no program costs change.

## Test plan

This RFC adds no construct and no conformance test. Its rules are tested by the existing tests of RFC 0114, named by their ids under `conformance/kernel/`:

- `kernel/input-sum` (run, rfc 0114): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3`, `10`, `20`, `-5`, one per line; stdout `25` LF; exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap, rfc 0114): `main io{print input()}`, empty stdin; stderr `trap: input` LF; exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error, rfc 0114): `main io{print input}`; E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Card wording is checked by a Node test, `compiler/stage0/src/spec/card-input.test.ts`, which reads `spec/card.md` and asserts the three changed lines and that the `Trap:` line still contains `input`. It is not a conformance test. The merge bot checks the card against the 2,000-token cap.

## Open questions

1. A program that must read until end of input can now use `more()` (RFC 0129). Whether the benchmark findings show it written correctly is for the findings to decide, not this RFC.
