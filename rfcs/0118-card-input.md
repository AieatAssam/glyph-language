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

Normative. The kernel section of `spec/card.md` changes as follows. The text below is the exact text of each line after the change. Each line is matched by its prefix on main today.

1. Add this line directly after the line that starts `Int:`:

```
input(): io Int. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

The effect comes before the result, as in the line `more(): io Bool` that the card already has.

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The keyword is `example`, as on main. It is not `ex`: `ex` is an identifier (RFC 0113 W1, W2). The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it.

3. Replace the line that starts `Any function may trap,` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The clause about `input()` goes, because the new line in step 1 states it. The clause about `line()` stays, because no other card line says that `line()` traps (RFC 0127, RFC 0128 T8 to T11).

4. The line that starts `Trap:` stays as it is. It already lists `input`.

No other line of the card changes.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Keep the `Any` line as RFC 0118 first stated it, with no `line()` clause.** Rejected: it drops the only statement that `line()` may trap.
- **A separate `more()` built-in for end of input.** Not decided here. It is a new built-in, which RFC 0114 leaves to a separate decision. `more()` is already in the card (RFC 0129).

## Cost

Counted with `sbx python3 -m tools.check.tokens --text`, trailing newline included, on the card as it is on main.

| Item | Tokens |
| --- | --- |
| `spec/card.md` (whole card) on main | 1091 |
| The new `input()` line (step 1) | 57 |
| `Ex:` line, before and after (step 2) | 19 and 17 (-2) |
| `Any function may trap` line, before and after (step 3) | 20 and 17 (-3) |
| `spec/card.md` after the change | about 1143 (+52) |
| Core spec | unchanged |

The after total is the sum of the line counts above; the implementer runs the counter on the whole card after the edit and reports that number in the PR body. The cap is 2,000.

Program costs do not change. Both are counted under this RFC's spelling:

- `main io{print input()}`: 6 tokens.
- `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`: 31 tokens.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests, which exist on main and are not changed:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19 (the name `input`). Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114.

Card check (a Node test, not a conformance test): it reads the kernel section of `spec/card.md`, and asserts that (a) the line after the line starting `Int:` is exactly the line in Design step 1; (b) the line starting `Ex:` is exactly the line in Design step 2; (c) a line exactly equal to the line in Design step 3 is present, and no line starts with `Any function may trap, and input()`; (d) the line starting `Trap:` contains the word `input`. The test fails on main before the edit and passes after it.

The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish without a trap. Whether the language needs a second built-in for that is a separate decision. The benchmark findings should show how many tasks need it before anyone proposes one.
