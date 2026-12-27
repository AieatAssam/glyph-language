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

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in the "Any function may trap" line and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each quoted line is the exact text to write. The line prefix names the line to change.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; loop on more(), or read a count first.
```

   `more()` is the built-in of RFC 0129. Its own card line is not changed here.

2. Replace the line that starts `Ex:` with this line. The keyword is `example`, as RFC 0113 W4 gives it on the card:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

   The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it.

3. Replace the line that starts `Any function may trap` with this line:

```
Any function may trap, and line() may trap input. No mark says so.
```

   The `input()` clause goes, because the line in item 1 states it. The `line()` clause stays. The trap at end of input for `line()` is part of its behaviour, and this wording change must not drop it.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, so this RFC does not add it.

A program that reads an unknown number of values loops on `more()` (RFC 0129), which is why item 1 names it. This RFC adds no built-in.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A `more()` built-in for end of input.** Added by RFC 0129. Its decision is not restated here.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text`, one line at a time, trailing newline included:

| Item | Before | After |
| --- | --- | --- |
| The new `input()` line (item 1) | 0 | 62 |
| `Ex:` line (item 2) | 19 | 17 |
| `Any function may trap` line (item 3) | 20 | 17 |
| `Trap:` line (item 4) | 39 | 39 |

The whole card is 1081 tokens now, measured with `sbx python3 -m tools.check.tokens spec/card.md`. The line changes are +62, -2 and -3, so the card is about 1138 after this RFC. The implementer measures the whole file and reports that count. Cap: 2,000.

Core spec: no change in this RFC.

Program costs do not change. `main io{print input()}` is 6 tokens. The sum program `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both counts were run for this revision.

## Test plan

This RFC adds no construct, so it adds no conformance test. Its card wording is checked by a Node test in `compiler/stage0/src/spec/card-input.test.ts`. That test reads `spec/card.md` and asserts the three changed lines exactly as Design items 1 to 3 give them. It is not a conformance test.

The rules the card states are tested by RFC 0114's tests, which exist under `conformance/kernel/`:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`. stdin `3` LF `10` LF `20` LF `-5` LF. stdout `25` LF. exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`. Empty stdin. stderr `trap: input` LF. exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`. E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None. End of input is handled by `more()` (RFC 0129), not by a sentinel.
