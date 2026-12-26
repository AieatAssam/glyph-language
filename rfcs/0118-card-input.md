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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built; this RFC changes wording only. No rule, token, trap kind or error code changes. The card's spelling follows RFC 0113 W1: `example`, `print`, `while` and `return` are keywords, and `ex`, `put`, `wh` and `ret` are identifiers.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. The card is the file as it stands in this tree; line numbers are those of that file.

1. Add a new line directly after the line that starts `Int:` (line 17):

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` (line 21) with exactly:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The word `or input` goes, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it. The keyword is `example`, not `ex` (RFC 0113 W1); `ex` lexes as an identifier.

3. Replace the line `Any function may trap, and input() may trap input. No mark says so.` with exactly:

```
Any function may trap. No mark says so.
```

Its input clause goes, because the new line in item 1 states it.

4. The `Trap:` line stays as it is. It already lists `input`.

No other line of the card changes. The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with the sentence, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Not decided here. It is a new built-in, which RFC 0114 leaves to a separate decision.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, one count per line of text (trailing newline included).

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole file) | 1010 | about 1058 (1010 + 57 - 2 - 7) |
| The new `input()` line | 0 | 57 |
| `Ex:` line | 19 | 17 |
| `Any function may trap` line | 17 | 10 |
| Core spec | unchanged | unchanged |

The before count is the whole file as it stands in this tree, measured on this checkout. The after figure is the sum of the line deltas. The implementer counts the whole file after the edit and reports that number in the PR body. The cap is 2,000.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by RFC 0114's in-force conformance tests, which this RFC does not change:

- `kernel/input-sum` (run, rfc 0114): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap, rfc 0114): `main io{print input()}`, empty stdin, exit 1, stderr `trap: input` LF. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error, rfc 0114): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

A card guard, a Node test and not a conformance test, checks the wording: `compiler/stage0/src/spec/card-input.test.ts`. It reads `spec/card.md` and asserts that (a) the line after the line that starts `Int:` is exactly the line in Design 1; (b) the line that starts `Ex:` is exactly the line in Design 2; (c) a line exactly equal to the line in Design 3 is present; (d) the line that starts `Trap:` still contains `input`. The merge bot checks the card's size against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish without a trap. Whether the language needs a second built-in for that is a separate decision. The benchmark findings should show how many tasks need it before anyone proposes one.
