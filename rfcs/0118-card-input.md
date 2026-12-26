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

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `while c!=0-1` (end of input as -1), `while c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each line is matched by its start, and the text given is the whole new line.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The spelling `example` is the one RFC 0113 W1 gives to the keyword. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it.

3. Replace the line that starts `Any function may trap` with:

```
Any function may trap. No mark says so.
```

Its input clause goes, because the new line of step 1 states it.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input with `input()` alone, because end of input is a trap. This RFC does not change that, and it does not name the built-in that RFC 0129 adds for it. The card line says plainly that no value marks the end, so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (53 without the sentence, 57 with it). Rejected: `while c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Decided by RFC 0129, not here. Its card line is RFC 0129's change, and this RFC does not add or alter it.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on this checkout. The whole-card count is the file as the counter reads it.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1010 | 1058 (+48) |
| The new `input()` line | 0 | 57 |
| The `Ex:` line | 19 | 17 (-2) |
| The `Any function may trap` line | 17 | 10 (-7) |
| Core spec | unchanged | unchanged |

Check: 57 - 2 - 7 = +48. The cap for the card is 2,000 tokens.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests, which are in force and are not changed here:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`. stdin `3` LF `10` LF `20` LF `-5` LF. stdout `25` LF. exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`. Empty stdin. stderr `trap: input` LF. exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`. E0301 at bytes 14 to 19. Shows that `input` takes `()`.
- `kernel/input-err-no-io` (compile-error): a call of `input()` from a function without `io`. E0400. Shows the effect rule.
- `kernel/input-err-reserved` (compile-error): `main io{let input=1}`. E0300. Shows that `input` is a reserved name.

Each test's `rfc:` line names RFC 0114. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish with `input()` alone. RFC 0129 (accepted) decides that with a second built-in, `more()`. This RFC does not change `input()` and does not decide how the card presents `more()`; that is RFC 0129's card line.
