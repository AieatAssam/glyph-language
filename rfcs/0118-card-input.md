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

Normative. The kernel section of `spec/card.md` changes as follows. Each change names the line of the card on main that it replaces, by its prefix.

1. Add this line after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test more() first.
```

`more()` is in force (RFC 0129) and already has its own line on the card. The new line points to it.

2. Replace the line that starts `Ex:` with this line:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The keyword is `example` (RFC 0113 W2). `ex` is not a keyword, so it must not appear. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line that starts `Any function may trap` with this line:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line in step 1 states it. The `line()` clause stays: RFC 0127 makes `line()` trap `input` at end of input, and the card must keep saying so.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

A program that reads an unknown number of values cannot stop cleanly on `input()` alone, because end of input is a trap (RFC 0114 I6). RFC 0129 answers this with `more()`. The new line says so, so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves a few tokens. Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A second built-in for end of input.** Not repeated here. `more()` (RFC 0129) is that built-in.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1143 (+52) |
| The new `input()` line | 0 | 57 |
| `Ex` and `Any` lines together | 39 | 34 (-5) |
| Core spec | unchanged | unchanged |

The after count is 1091 + 57 - 5 = 1143, and a scratch copy of the card with steps 1 to 3 applied counts the same. The cap is 2,000 tokens. No program's tokens change: the card holds no program.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by tests of RFC 0114 that already exist in `conformance/kernel/`:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's wording is checked by a Node test that reads `spec/card.md` (the plan's subtask 1). That test is not a conformance test. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None for this RFC. Whether a second built-in is needed for end of input is answered by RFC 0129.
