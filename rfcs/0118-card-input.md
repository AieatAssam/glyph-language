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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it does at end of input. It does this in one new line, and it adds a pointer to `more()` for end of input. The card's rules are those of RFC 0114 as built, with RFC 0129 for `more()`. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `while c!=0-1` (end of input as -1), `while c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides the first three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 decides the end-of-input test: `more()` is `Bool` and is false once input has ended. The card must say these things. It says none of them now.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each old line is matched exactly; each new line replaces it in the same position.

1. Replace the line

```
Any function may trap, and input() and line() may trap input. No mark says so.
```

with

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes because line 2 states it.

2. Directly after the line from step 1, and before the line that starts `more():`, add this line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. Use more() to test for end of input.
```

3. Replace the line

```
Ex: example e after a decl; e is Bool; calls no io function or input.
```

with

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it.

4. The `Trap:` line stays as it is. It already lists `input`.

5. No other line of the card changes. The `Decl:` line is not changed by this RFC.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter. Rejected: `while c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Say "read a count first" and nothing about `more()`.** Rejected: RFC 0129 is accepted and gives the end-of-input test, so the card would point models away from it.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text`, one count per line, without the trailing newline:

| Line | Before | After |
| --- | --- | --- |
| `Any function may trap...` (step 1) | 20 | 17 |
| `input(): Int io...` (step 2) | 0 | 57 |
| `Ex:` (step 3) | 19 | 17 |
| `Trap:` and all other lines | unchanged | unchanged |

Net change to `spec/card.md`: +32 tokens (57 added, −25 removed), from 1068 to about 1100 by the same count. Cap: 2,000. The merge bot and the Node test in the plan measure the file itself.

Core spec: no change in this RFC.

Program costs do not change. `main io{print input()}` is the echo program in `kernel/input-echo`. `main io{var s=0 while more(){s=s+input()}print s}` is in `kernel/more-sum`. Both are unchanged by this RFC.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by existing in-force tests:

- `kernel/input-echo` (run): `main io{print input()}`, stdin `42`, stdout `42`, exit 0. Shows the one-integer read.
- `kernel/input-sum` (run): `var n=input()` as a count, then `n` reads. Shows the count-first use.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input`, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.
- `kernel/more-sum` (run, RFC 0129): `while more()` to end of input. Shows the end-of-input test named by step 2.

A Node test, `compiler/stage0/src/spec/card-input.test.ts`, asserts the three exact lines of the card that Design 1 to 3 give, and that the `Trap:` line still contains `input`. It is a guard on the card wording, not a conformance test.

## Open questions

1. The card does not give the byte-consumption rule for `input()` (RFC 0114 I3c). Whether the card should say it is a question for the card's next revision, when the benchmark findings show whether models need it.
