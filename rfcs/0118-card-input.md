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

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in the `Any` line ("input() may trap input"), in the `Ex` line ("or input") and in the list of names that cannot be bound. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. The kernel section of `spec/card.md` changes as follows. Each new line is given exactly as it must read in the file. The keyword is spelled `example`, as RFC 0113 W1 and W4 give it; the card must not use `ex` as a keyword.

1. Add this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.
```

2. Replace the line that starts `Ex:` (today `Ex: example e after a decl; e is Bool; calls no io function or input.`) with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The words "or input" go, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it.

3. Replace the line `Any function may trap, and input() may trap input. No mark says so.` with:

```
Any function may trap. No mark says so.
```

Its input clause goes, because the new line in step 1 states it.

4. The `Trap:` line stays as it is. It already lists `input`.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

RFC 0114 leaves none of the three points unsaid. What remains hard is that a program reading an unknown number of values cannot stop cleanly at end of input, because end of input is a trap. This RFC does not change that. The card now says it plainly so that models do not guess a sentinel.

## Alternatives

- **Drop "Never reads text."** Saves 4 tokens by the counter (57 with it, 53 without). Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in for end of input.** Not decided here. It is a new built-in, which RFC 0114 leaves to a separate decision.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on the card in this tree, trailing newline included. The baseline is 1025 tokens, not the figure an earlier draft gave.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1025 | 1073 (+48) |
| The new `input()` line (step 1) | 0 | 57 |
| `Ex` and `Any` lines together (steps 2, 3) | 36 | 27 (-9) |
| `Trap` line (step 4) | 39 | 39 |
| Core spec | unchanged | unchanged |

The card goes from 1025 to 1073 tokens, against a cap of 2,000. Check: 1025 + 57 - 9 = 1073. Core spec: no change in this RFC.

Program costs do not change. `main io{put input()}` is 6 tokens. `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}` is 31 tokens. Both are the same as in RFC 0114.

## Test plan

This RFC adds no construct, so it adds no new conformance test. The rules the card states are tested by these in-force tests from RFC 0114, in `conformance/kernel/`. Each names RFC 0114 in its `rfc:` line.

- `input/sum` (`input-sum.test`, run): `main io{var n=input()var s=0 var i=0 wh i<n{s=s+input()i=i+1}put s}`, stdin `3` LF `10` LF `20` LF `-5` LF, stdout `25` LF, exit 0. Shows the count-first rule.
- `input/eof` (`input-eof.test`, trap): `main io{put input()}`, empty stdin, stderr `trap: input` LF, exit 1. Shows end of input as a trap.
- `input/err-value` (`input-err-value.test`, compile-error): `main io{put input}`, E0301 at bytes 12 to 17. Shows that `input` takes `()`.

The card wording is guarded by a new Node test, `compiler/stage0/src/card-input.test.ts`, written in the style of `compiler/stage0/src/card-forms.test.ts`. It reads the kernel section of `spec/card.md` (from `# Card: kernel` up to `# Card: diagnostics`) and asserts:

- (a) the line after the line that starts `Int:` equals the step 1 line exactly;
- (b) the line that starts `Ex:` equals the step 2 line exactly;
- (c) a line equals `Any function may trap. No mark says so.`, and no line starts with `Any function may trap, and`;
- (d) the line that starts `Trap:` contains the word `input`.

This Node test is not a conformance test and not a grammar production. The card's size is checked by the merge bot against the 2,000-token cap.

## Open questions

1. A program that must read until end of input cannot finish without a trap. Whether the language needs a second built-in for that is a separate decision. The benchmark findings should show how many tasks need it before anyone proposes one.
