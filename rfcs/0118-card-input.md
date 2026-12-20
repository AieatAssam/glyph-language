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

Normative. The kernel section of `spec/card.md` changes as follows. Only the lines named here change.

1. Insert this line directly after the line that starts `Int:` (the line `Int: 64-bit. ...`). It is the only new line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` with this line:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

   The keyword is `example`, as in `spec/core/grammar.md` and the card's keyword list. The spelling `ex` is not a keyword and must not appear on the card. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line `Any function may trap, and input() may trap input. No mark says so.` with this line:

```
Any function may trap. No mark says so.
```

   Its input clause goes, because the new line in item 1 states it.

4. The `Trap:` line stays as it is. It already lists `input`.

5. No other line of the card changes. `spec/core/` does not change.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Write the `Ex:` line with `ex` as in the earlier draft.** Rejected: `ex` is not the keyword. The grammar and card say `example`.
- **A separate `more()` built-in for end of input.** Not decided here. It is a new built-in, which RFC 0114 leaves to a separate decision.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included, on the current checkout.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 912 | 960 expected (912 + 57 - 2 - 7) |
| The new `input()` line | 0 | 57 |
| The `Ex:` line | 19 | 17 |
| The `Any function may trap` line | 17 | 10 |
| Core spec | unchanged | unchanged |

The whole-card figure after the edit is the sum of the line counts above. The implementer measures the file again and reports the count in the PR body. The cap is 2,000 tokens. Core spec: no change in this RFC.

Program costs do not change. `main io{put input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by RFC 0114's tests:

- `input/sum` (run): `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `input/eof` (trap): `main io{put input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `input/err-value` (compile-error): `main io{put input}`, E0301 at bytes 12 to 17. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114.

Guard (Node test, not a conformance test): `compiler/stage0/src/spec/card-input.test.ts` reads `spec/card.md` and asserts that (a) the line after the line that starts `Int:` is exactly the line of Design 1; (b) the line that starts `Ex:` is exactly the line of Design 2; (c) a line exactly equal to the line of Design 3 is present, and no line starts with `Any function may trap, and`; (d) the line that starts `Trap:` contains the word `input`. The test is written first and fails on the current card. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish without a trap. Whether the language needs a second built-in for that is a separate decision. The benchmark findings should show how many tasks need it before anyone proposes one.
