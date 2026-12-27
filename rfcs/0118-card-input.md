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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built, and the card's `more()` line is that of RFC 0129. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() and line() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 decides the three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

The card's `Ex:` line still names the old spelling of `ex` and says "or input". The card's `Any` line lists `input()` among the trapping names. Both are changed here so that the card has one wording for each rule.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each replaced line is matched by its exact current text.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test more() first or read a count.
```

2. Replace the line `Ex: example e after a decl; e is Bool; calls no io function or input.` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

```
Any function may trap. No mark says so. line() may trap input.
```

The `input()` clause goes, because the new line in step 1 states it. The `line()` clause stays, because `line()` is not covered by that line.

4. The `Trap:` line stays as it is. It already lists `input`.

5. The `more(): io Bool` line stays as it is. It is the built-in of RFC 0129, and this RFC does not change it.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves a few tokens by the counter. Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **Name `more()` in the `Ex:` or `Trap:` line.** Not done. Only the `input()` line names it, because that is where a model reads how to end a loop.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on this tree. The counts below are for the lines that change, with a trailing newline on each line. The counts in the earlier version of this RFC (797 and 845) do not match this tree.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card, measured before the edit) | 1068 | about 1123 |
| The new `input()` line | 0 | 61 |
| `Ex` and `Any` lines together | 39 | 33 |
| Core spec | unchanged | unchanged |

The whole-card figure after the edit is the measured 1068 plus the two counts above. The subtask that makes the edit measures it again and reports the figure in its PR body. The card cap is 2,000 tokens.

Program costs do not change. `main io{put input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no language construct, so it adds no new conformance test. It adds one Node test that guards the three changed card lines:

- `compiler/stage0/src/spec/card-input.test.ts` (Node, run by `node --test 'compiler/stage0/**/*.test.ts'`). It reads `spec/card.md` and asserts: (a) the line after the `Int:` line is exactly the input line of Design 1; (b) the `Ex:` line is exactly the line of Design 2; (c) a line is exactly the `Any` line of Design 3, and no line begins `Any function may trap, and input()`; (d) the `Trap:` line contains `input`.

The rules the card states are tested by RFC 0114's conformance tests, which this RFC does not change:

- `input/sum` (`conformance/kernel/input-sum.test`, run): stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `input/eof` (`conformance/kernel/input-eof.test`, trap): empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `input/err-value` (`conformance/kernel/input-err-value.test`, compile-error): `main io{put input}`, E0301 at bytes 12 to 17. Shows that `input` takes `()`.

The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None. The end-of-input question that RFC 0114 left open is decided by RFC 0129 (`more()`), which this RFC names in Design 1 and does not change.
