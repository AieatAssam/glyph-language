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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line, and says that `more()` (RFC 0129) tests for end of input. The card's rules are those of RFC 0114 as built. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides these points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which tells a program whether input has ended. The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes in three lines, and `Trap:` is kept. Each new line is given exactly, with its trailing newline.

1. Add this line after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; more() tests for it.
```

The line names `more()`, which RFC 0129 adds to the card on its own line. Read `more()` as a reference only; this RFC does not state its rules.

2. Replace the `Ex:` line with this line. The keyword is `example`, as RFC 0113 W1 and W4 spell it, and the card already uses that spelling.

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the `Any function may trap` line with this line:

```
Any function may trap. No mark says so.
```

Its input clause goes, because the new line states it.

4. The `Trap:` line stays as it is. It already lists `input`.

RFC 0129 and RFC 0133 each add one line to the card after the `Any function may trap` line. Where either names the older line `Any function may trap, and input() may trap input. No mark says so.` as its anchor, read it as the line in item 3. This RFC adds neither line.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

The card does not say that a count is the only way to read an unknown number of values. It was true under RFC 0114 alone, and RFC 0129 M7 makes it false: `more()` lets a program stop cleanly at end of input, so the line says that `more()` tests for it, and gives no sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (58 with it, 54 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Say "read a count first" in place of the `more()` clause.** Rejected: it tells models a count is required when RFC 0129 gives them a test, and the findings show models then write a count they do not need.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A `more()` built-in.** Decided by RFC 0129, not here.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included, on the card in this checkout (1010 tokens, measured).

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1010 | 1059 (+49) |
| The new `input()` line | 0 | 58 |
| `Ex` and `Any` lines together | 36 | 27 (-9) |
| `Trap:` line | unchanged | unchanged |
| Core spec | unchanged | unchanged |

The `Ex` line goes from 19 to 17 tokens and the `Any` line from 17 to 10. The whole card is counted as a file, so it is 1059, not the sum of the line changes. It is against a cap of 2,000. Core spec: no change in this RFC.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by RFC 0114's tests, under the ids and spellings they have in the tree:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114.

The three card lines of Design items 1 to 3 are tested by one Node test that reads `spec/card.md` from the repository root and asserts: the line after the `Int:` line is exactly the line in item 1; the line starting `Ex:` is exactly the line in item 2; a line exactly equal to the line in item 3 is present and no line starts with `Any function may trap, and`; the line starting `Trap:` contains `input`. This is a guard on wording, not a conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None. RFC 0129 decides the end-of-input built-in (`more()`), and RFC 0133 decides the byte read (`getc()`).
