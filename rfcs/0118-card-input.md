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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built and of RFC 0129 (`more()`). This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in "input() may trap input" and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides the points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). RFC 0129 adds `more()`, which tells a program whether input has ended. The card must say these things. The card does not say them yet.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each line given below is the exact text after the change.

1. Insert this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end: test more() first, or read a count.
```

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go. `input()` and `more()` have the `io` effect (RFC 0114 I2, RFC 0129 M2), so the rule already covers them. The keyword is `example` (RFC 0113 W1). `ex` is an identifier and must not appear in the card.

3. Replace the line that starts `Any function may trap` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the new line in step 1 states it. The `line()` clause stays. `line()` is in the card, and this RFC does not drop its trap.

4. The `more():` line (RFC 0129) and the `Trap:` line stay as they are.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Shorter, but `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate built-in for end of input.** That is `more()`, decided by RFC 0129. This RFC does not decide it.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text` on each line alone, without its trailing newline.

| Item | Before | After |
| --- | --- | --- |
| `Ex:` line | 19 | 17 |
| `Any function may trap` line | 20 | 17 |
| `input()` line | 0 | 62 |
| Net change to the card | | +57 |

The whole card measured 1081 tokens in this checkout before the edit. After the edit it is about 1138 (1081 + 57). The cap is 2,000. The implementer measures the whole card after the edit and reports the figure in the PR body.

Core spec: unchanged.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by these in-force tests:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.
- `kernel/more-sum` and `kernel/more-empty` (run, RFC 0129): these test the `more()` line.

Each test's `rfc:` line names RFC 0114, or RFC 0129 for the `more-*` tests. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. Whether the `more()` spelling is right, against `eof`, is RFC 0129's question. This RFC takes no position on it.
