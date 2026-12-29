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

Normative. The kernel section of `spec/card.md` changes as follows. Each new line is the exact text given. Every other line of the card stays as it is.

1. Add this line directly after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the `Ex:` line with the following. The statement keyword is `example` (RFC 0113 W2):

```
Ex: example e after a decl; e is Bool; calls no io function.
```

   The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the `Any function may trap` line with:

```
Any function may trap. No mark says so.
```

   Its clause on `input()` goes, because item 1 states it. Its clause on `line()` moves to the `Types:` line: in that line, replace `line() reads one line of input` with `line() reads one line of input, may trap input`. `line()` traps `input` when no bytes remain (RFC 0123 V5), and the card keeps saying so.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, so this RFC does not add it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop on end of input by `input()` alone, because end of input is a trap. The `more()` built-in (RFC 0129) is the way to test for the end. This RFC does not change that. The card states the rule plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Add `more()` to this line.** Not done here. The card already has a `more()` line, from RFC 0129, and this RFC leaves it unchanged.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the repository as it stands, trailing newline included. An earlier figure of 797 for the card in this RFC did not match the checkout; the counts below replace it.

| Item | Tokens |
| --- | --- |
| `spec/card.md` (whole card), before | 1091 |
| `spec/card.md` (whole card), after Design 1 to 3 | 1140 (+49) |
| The new `input()` line | 57 |
| Core spec | unchanged |

The whole card is 1140 tokens after the change, against a cap of 2,000.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct and no new conformance test. The rules the card states are tested by RFC 0114's tests, which already exist under `conformance/kernel/` and are not changed:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`. stdin `3` LF `10` LF `20` LF `-5` LF. stdout `25` LF. exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`. stdin empty. stderr `trap: input` LF. exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`. E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each of these has `rfc: 0114` in its meta block. The wording of the three changed card lines (Design 1 to 3) is checked by a Node test that reads `spec/card.md`. That test is not a conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. None for this card. The end-of-input question is decided by RFC 0129 (`more()`).
