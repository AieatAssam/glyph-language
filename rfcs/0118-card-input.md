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

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card mentions `input()` only in passing: in the trap line "input() may trap input", in the example rule "calls no io function or input", and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Keywords are spelled as the spec gives them (RFC 0113): `example` is the keyword, and `ex` is an identifier.

1. Add this line after the `Int:` line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the `Ex:` line with this line. The words "or input" go, because `input()` and `line()` have the `io` effect (RFC 0114 I2, RFC 0127 L2), so the rule is already covered:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

3. Replace the `Any function may trap` line with this line. Its input clause is shortened: the new `input()` line states what `input()` does at end of input, and the clause that `line()` may trap input stays, because `line()` has no other place in the card that says it:

```
Any function may trap. line() may trap input. No mark says so.
```

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Not decided here. It is a new built-in, which RFC 0114 leaves to a separate decision.

## Cost

Counted with `sbx python3 -m tools.check.tokens`, trailing newline included. The card's base count was re-measured on this tree: `spec/card.md` is 1091 tokens, not the 797 that an earlier revision of this RFC recorded.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | about 1142 (+51) |
| The new `input()` line | 0 | 57 |
| `Any function may trap` line | 20 | 16 |
| `Ex:` line | 19 | 17 |
| Core spec | unchanged | unchanged |

The changes are the new line (+57), the `Any` line (-4) and the `Ex:` line (-2). The "after" total is the sum of these line counts and is not a single count of the edited file. The implementer runs the counter on the edited card and reports that figure in the PR body. It is far under the 2,000-token cap.

No program changes, so program costs do not change: RFC 0114's programs are the same before and after this RFC.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's tests. The ids below are the ids in the existing test files under `conformance/kernel/`:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114. The card's wording is guarded by a Node test that the implementer adds under `compiler/stage0/src/spec/`, which checks the three changed lines exactly as this RFC's Design gives them. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish without a trap. Whether the language needs a second built-in for that is a separate decision. The benchmark findings should show how many tasks need it before anyone proposes one.
