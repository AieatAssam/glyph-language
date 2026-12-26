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

Normative. The kernel section of `spec/card.md` changes as follows. The card is read as text: each change names the current line it replaces, and the replacement is the whole line.

1. Insert a new line directly after the line that starts `Int:` (currently `Int: 64-bit. + - * unary - trap overflow; / % trap divide-by-zero; MIN/-1 traps overflow; MIN%-1 is 0.`):

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line `Ex: example e after a decl; e is Bool; calls no io function or input.` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The keyword is `example`, as the lexical card gives it (RFC 0113 W1 and W4). Do not write `ex` here: `ex` is an identifier, not a keyword, so the line would name a word the language does not have. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2) and the rule already covers it.

3. Replace the line `Any function may trap, and input() may trap input. No mark says so.` with:

```
Any function may trap. No mark says so.
```

Its input clause goes, because the new line in step 1 states it.

4. The `Trap:` line stays as it is. It already lists `input`.

No other line of the card changes, and `spec/core/` is not edited.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (53 without the sentence, 57 with it). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Not decided here. It is a new built-in, which RFC 0114 leaves to a separate decision.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the current tree, each line with its trailing newline.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1010 | 1058 (net +48) |
| The new `input()` line (step 1) | 0 | 57 |
| The `Ex:` line (step 2) | 19 | 17 (-2) |
| The `Any function may trap` line (step 3) | 17 | 10 (-7) |
| Core spec | unchanged | unchanged |

The card is 1058 tokens after the change, against a cap of 2,000.

Program costs do not change. `main io{put input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by RFC 0114's tests:

- `input/sum` (run): `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `input/eof` (trap): `main io{put input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `input/err-value` (compile-error): `main io{put input}`, E0301 at bytes 12 to 17. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114.

The card wording is guarded by a Node test, `compiler/stage0/src/spec/card-input.test.ts`, not by a conformance test. It reads `spec/card.md` and asserts: the line after the `Int:` line is exactly the step 1 line; the `Ex:` line is exactly the step 2 line; a line exactly equal to the step 3 line is present, and no line starts with `Any function may trap, and input()`; the `Trap:` line contains `input`. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish without a trap. Whether the language needs a second built-in for that is a separate decision. The benchmark findings should show how many tasks need it before anyone proposes one.
