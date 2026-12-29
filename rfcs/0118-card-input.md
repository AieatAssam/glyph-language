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

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "Any function may trap, and input() and line() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each line below is the exact new text; the other kernel lines are unchanged.

1. Add this line directly after the line that starts `Int:`, as its own line:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` with this line. The keyword is `example`, as the card already spells it (RFC 0113 W2). The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

```
Ex: example e after a decl; e is Bool; calls no io function.
```

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with this line. Only the `input()` clause goes, because the new line in step 1 states it. The `line()` clause stays: RFC 0128 T8 says `line()` traps `input` at end of input, and the card must still say so.

```
Any function may trap, and line() may trap input. No mark says so.
```

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves about 4 tokens by the counter. Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Replace the `Any` line with `Any function may trap. No mark says so.`** Rejected: it drops the `line()` trap clause, which RFC 0128 T8 requires the card to state.
- **A separate `more()` built-in for end of input.** Not decided here. It is a new built-in, which RFC 0114 leaves to a separate decision. The card already has a `more()` line from RFC 0129, which this RFC does not change.

## Cost

Counted with `sbx python3 -m tools.check.tokens`.

| Item | Tokens |
| --- | --- |
| `spec/card.md` (whole card), measured on the current tree before this change | 1091 |
| The new `input()` line (step 1), as counted alone | 57 |
| `Ex:` line, current text (`... or input.`) | 19 |
| `Ex:` line, step 2 text | 17 |
| `Any function may trap` line, current text | 20 |
| `Any function may trap` line, step 3 text | 17 |
| Net change, by the sum of the line counts | +52 |

The whole card is about 1143 tokens after the change, against a cap of 2,000. The implementer measures the card again after the edit and reports the exact figure in the PR body. The figure in this table is an estimate from the line counts, and the measured figure governs.

Core spec: no change in this RFC.

Program costs do not change, because the RFC adds no construct and changes no program's meaning.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by RFC 0114's in-force tests, which already exist and are not changed:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, exit 1, stderr `trap: input` LF. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

Each test's `rfc:` line names RFC 0114.

The card wording is guarded by a Node test, `compiler/stage0/src/spec/card-input.test.ts`, which is not a conformance test. It reads `spec/card.md` and checks the three changed lines exactly and that the `Trap:` line still contains `input`. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish without a trap. Whether the language needs a second built-in for that is a separate decision. The benchmark findings should show how many tasks need it before anyone proposes one.
