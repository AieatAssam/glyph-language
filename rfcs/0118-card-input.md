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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, what it does at end of input, and how a program stops cleanly at end of input (`more()`, RFC 0129). It gives that in one line for `input()`, and rewrites two lines that now disagree with the accepted rules. The card's rules are those of RFC 0114 and RFC 0129 as built; this RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in the `Any function may trap` line and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides the first three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which is false at end of input, so a program can stop cleanly. The card must say all of this. Its one `more()` line does not say when to use it, and nothing in the card says how to read.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each new or replaced line is given exactly; an implementer copies it.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end: test more() first, or read a count.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go. `input()` and `more()` have the `io` effect (RFC 0114 I2, RFC 0129 M2), so the rule already covers them.

3. Replace the line that starts `Any function may trap` with:

```
Any function may trap. line() may trap input. No mark says so.
```

The `input()` clause goes, because step 1 states it. The `line()` clause stays, because `line()` is not covered by step 1 (RFC 0127 L5).

4. The `Trap:` line stays as it is. It already lists `input`.

5. The `more()` line stays as it is (RFC 0129).

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (62 with it, 58 without). Rejected: the findings show models reach for byte or line reads (`wh c!=10`), and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Name `more()` in the card only in its own line, not in the input line.** Rejected: the card's `more()` line does not say that it is the way to stop at end of input, and the findings show models guessing a sentinel instead.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included, on the card as it stands in this checkout.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1147 (+56) |
| The new `input()` line | 0 | 62 |
| `Ex` and `Any` lines together | 39 | 33 |
| Core spec | unchanged | unchanged |

The whole card goes from 1091 to 1147 tokens, against a cap of 2,000. The earlier figures in this RFC (797 and 845) were measured on an older card and do not apply.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by the tests of RFC 0114 and RFC 0129:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The `more()` rules are tested by the `more-*` tests of RFC 0129.

Wording guard: a Node test `compiler/stage0/src/spec/card-input.test.ts` reads `spec/card.md` and asserts that the lines in Design 1 to 3 are present exactly as written, and that the `Trap:` line contains `input`. It guards wording, not a construct, so it needs no conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. Whether the language needs a second end-of-input built-in is settled by RFC 0129 (`more()`), not reopened here.
2. The card's reserved-name line (`Binding Int, Bool, Byte, byte, int, input, arr, len or push`) omits `Text`, `line`, `at` and `more`. The architect ruling of 2026-12-29 requires that line to list the full set. It is a separate spec edit and is not part of this RFC's decision.
