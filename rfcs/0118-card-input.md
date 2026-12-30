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

Normative. The kernel section of `spec/card.md` changes as follows. The card's lines are named by their start; each named line occurs once.

1. Add this line directly after the kernel card's `Int: 64-bit.` line (the line that starts `Int:`):

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The keyword is `example` (RFC 0113 W2). The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line that starts `Any function may trap` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

Only the clause "input() and" goes, because the new line states it. The clause on `line()` stays: RFC 0128 T8 to T11 make `line()` trap at input end.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Already decided by RFC 0129 and in the card (the line that starts `more():`). Not part of this RFC.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the card's text as it is on main, and on each new line passed with `--text`. The card's line counts add, since each line ends in a newline.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1143 (+52) |
| The new `input()` line | 0 | 57 |
| `Ex` and `Any` lines together | 39 | 34 (-5) |
| Core spec | unchanged | unchanged |

The card is far under its cap of 2,000 tokens. The implementer runs the counter on the whole card after the edit and reports that number in the PR body.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by these tests of RFC 0114, which already exist under `conformance/kernel/` and are not edited:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19, the whole word `input`. Shows that `input` takes `()`.

The three changed card lines are checked by a Node test, `compiler/stage0/src/spec/card-input.test.ts`. It is a guard on the card text, not a conformance test. It asserts: (a) the line after the line that starts `Int:` equals the new `input()` line exactly; (b) the line that starts `Ex:` equals the new `Ex` line exactly; (c) a line equal to `Any function may trap, and line() may trap input. No mark says so.` is present; (d) the line that starts `Trap:` contains the word `input`.

Each test's `rfc:` line names RFC 0114. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish without a trap, unless it tests `more()` (RFC 0129) before each read. The card's input line says "read a count first" and does not name `more()`. Whether that line should name it is a wording question for a later RFC. This RFC leaves it out.
