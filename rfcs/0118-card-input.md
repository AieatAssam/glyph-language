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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. It also states that `line()` may trap input. The card's rules are those of RFC 0114 as built and RFC 0128 T8 and T11; this RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides the three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. It does not yet say them.

The card already has `more()` (`io Bool`, true until input ends). A program that reads until end of input tests `more()` before each call. The new `input()` line points to it.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each line is quoted exactly as the card must read after the change.

1. Add this line after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end: test more() before each call.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered. The keyword in the line is `example`, as the card's other lines spell it.

3. Replace the line that starts `Any function may trap` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The clause on `input()` goes, because the new line in step 1 states it. The clause on `line()` stays: `line()` traps `input` when input is at its end before any byte (RFC 0128 T8), and step 1 does not say that.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves the words that rule out byte and line reads. Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A new built-in for end of input.** Not needed. `more()` already is that built-in, and the new line names it.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included, on the card as it stands in this checkout.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1145 (+54, see note) |
| The new `input()` line | 0 | 59 |
| The `Ex:` line | 19 | 17 (-2) |
| The `Any function may trap` line | 20 | 17 (-3) |
| Core spec | unchanged | unchanged |

The whole-card figure is the before count plus the per-line counts above. The counter on the edited file may differ by a token or so at line joins; the merge bot's count is the one that binds. Either way the card stays far under the cap of 2,000.

The language does not change, so program costs do not change.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests, which exist on main:

- `kernel/input-sum` (run): source `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): source `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): source `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None for this RFC. A program that reads until end of input uses `more()`, which the card already states.
