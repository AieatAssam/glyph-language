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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in the list of names that cannot be bound and in the "Any function may trap" line. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides these points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. The card's `Ex:` and `Any function may trap` lines also need the same spelling and wording as the rest of the card, so this RFC rewrites those two lines.

## Design

Normative. Each change is to the kernel section of `spec/card.md`. Each new line is given in full, exactly as it must appear in the file.

1. Insert this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; test more() or read a count first.
```

`more()` is the end test that RFC 0129 adds to the card. The line names it so that a model does not conclude that a count is the only way to stop.

2. Replace the line that starts `Ex:` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2) and the rule already covers it. The keyword is `example`, as the `Decl:` line says (RFC 0113). The form `ex` is not a keyword.

3. Replace the line that starts `Any function may trap` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause moves to rule 1. The `line()` clause stays, because the card does not state it anywhere else.

4. The `Trap:` line stays as it is. It already lists `input`.

5. No other line of the card changes. In particular the `more()` line is not changed here.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter: the rule line is 61 tokens with the sentence and 57 without. Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **End the line with "read a count first." and no `more()`.** Counted at 57 tokens, against 61. Rejected: the card has a `more()` line, and this line would then say a count is the only way to stop.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.

## Cost

Counted with `sbx python3 -m tools.check.tokens`. The whole card is counted as a file, with its trailing newline. Single lines are counted as text.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | 1147 (+56) |
| The new `input()` line | 0 | 61 |
| `Ex:` line | 19 | 17 |
| `Any function may trap` line | 20 | 17 |
| Core spec | unchanged | unchanged |

Net change: +61 - 2 - 3 = +56. The cap is 2,000 tokens. The whole-card count is the one measured on a copy of the card that has the three edits above and no other change.

Program costs do not change. `main io{print input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}` is 31 tokens. `main io{var s=0 while more(){s=s+input()}print s}` is 18 tokens.

## Test plan

This RFC adds no construct, so it adds no conformance test. The rules the card states are tested by in-force tests of RFC 0114:

- `kernel/input-sum` (run): `main io{var n=input()var s=0 var i=0 while i<n{s=s+input()i=i+1}print s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `kernel/input-eof` (trap): `main io{print input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `kernel/input-err-value` (compile-error): `main io{print input}`, E0301 at bytes 14 to 19. Shows that `input` takes `()`.

The card wording is guarded by a Node test, `compiler/stage0/src/spec/card-input.test.ts`. It is not a conformance test. It reads `spec/card.md` and asserts:

- (a) the line after the one that starts `Int:` is exactly the line in Design 1;
- (b) the line that starts `Ex:` is exactly the line in Design 2;
- (c) the line in Design 3 is present, and no line starts with `Any function may trap, and input()`;
- (d) the line that starts `Trap:` contains the word `input`.

The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. The card now names two ways to stop at end of input, `more()` and a count. It does not say which a model should prefer. The benchmark findings should decide that. This RFC does not.
