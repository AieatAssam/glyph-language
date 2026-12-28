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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line, and says where end of input is tested (`more()`, RFC 0129). The card's rules are those of RFC 0114 and RFC 0129 as built. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() and line() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides these points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which is true until input ends. The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Every other line stays as it is. Lines are matched exactly as written here.

1. Add this line directly after the line that starts `Int:`, before the line that starts `Any function may trap`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test more() first.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The spelling is `example`, as RFC 0113 W2 gives it. The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule is already covered.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line in Design 1 states it. The `line()` clause stays, because it is not about `input()`.

4. The `Trap:` line stays as it is. It already lists `input`. The `more():` line stays as it is; RFC 0129 owns it.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on 2026-12-28, the file's trailing newline included.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1143 (+52) |
| Core spec | unchanged | unchanged |

The cap for the card is 2,000 tokens. The core spec is not changed by this RFC.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. Both are as RFC 0114 gives them, with the RFC 0113 spellings.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by tests already in force:

- `kernel/input-sum` (run, rfc 0114): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap, rfc 0114): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error, rfc 0114): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

The `more()` rules are tested by RFC 0129's `kernel/more-*` tests.

The card wording is checked by a Node test that reads `spec/card.md` and asserts the exact text of Design 1 to 3, and that the `Trap:` line still names `input`. That test is not a conformance test and is not a construct. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

None for wording. Whether models use `more()` correctly is for the benchmark findings to show.
