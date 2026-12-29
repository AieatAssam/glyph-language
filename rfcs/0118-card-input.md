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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line, and it names `more()` (RFC 0129) as the end-of-input test. The card's rules are those of RFC 0114 and RFC 0129 as built; this RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "Any function may trap, and input() and line() may trap input" and in the reserved-name list of the lexical card. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides these points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which returns `false` at end of input. The card must say these things, and the `input()` line is the one place it says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Every other line keeps its text and its place.

1. Add this line after the `Int:` line, before the `Any function may trap` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test more() first or read a count.
```

2. Replace the `Ex:` line with exactly:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2). The keyword is `example` (RFC 0113 W2), not `ex`.

3. Replace the `Any function may trap` line with exactly:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line states it. The `line()` clause stays: it is the card's only statement that `line()` traps (RFC 0127 L5).

4. The `Trap:` line stays as it is. It already lists `input`.

5. The `more()` line that RFC 0129 adds stays as it is, after the `Any` line.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, so this RFC leaves it out.

RFC 0114 leaves none of the three points unsaid. A program that reads an unknown number of values can end its loop with `more()`, and the input line names it. This RFC does not change either built-in.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (61 with it, 57 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A second built-in for end of input.** Decided by RFC 0129 (`more()`), not here. The input line names it.

## Cost

Counted with `sbx python3 -m tools.check.tokens`. The whole-card row is the file count, trailing newline included. The line rows count each line's text alone.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1147 (+56) |
| The new `input()` line | 0 | 61 |
| `Ex:` line | 19 | 17 (-2) |
| `Any function may trap` line | 20 | 17 (-3) |
| Core spec | unchanged | unchanged |

61 - 2 - 3 = +56. The card cap is 2,000 tokens; after this RFC the whole card is 1147. The counter gives 1091 for the card as it stands, so figures quoted elsewhere for the card (797, 855, 859) are out of date.

Program costs, counted after this RFC:

- `main io{print input()}` (echo): 6 tokens.
- `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` (sum): 31 tokens. The loop keyword is `while`. `wh` is an identifier (RFC 0113 W1), not a keyword.

## Test plan

This RFC adds no construct, so it adds no conformance test. The card's wording is checked by a Node test, `compiler/stage0/src/spec/card-input.test.ts`. It asserts the exact lines in Design 1 to 3 and that the `Trap:` line still contains `input`. It is a guard on wording, not a conformance test.

The rules the card states are tested by these existing tests in `conformance/kernel/`:

- `kernel/input-sum` (run, rfc 0114): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap, rfc 0114): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error, rfc 0114): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.
- `kernel/more-sum` (run, rfc 0129): `main io{var s=0 while more(){s=s+input()}print s}`, stdin `1` LF `2` LF `3` LF, stdout `6` LF, exit 0. Shows the end-of-input test named in the input line.

Each test's `rfc:` line names the RFC it was written for. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. Whether `more` is the right name, against `eof`, is open in RFC 0129 (its Open questions 1). This RFC takes the name as the card has it.
