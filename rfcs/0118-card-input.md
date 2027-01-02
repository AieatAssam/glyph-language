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

The kernel card in `spec/card.md` states what `input()` is, what one call consumes, and what it returns or does at end of input. It gives that in one line. The card's rules are those of RFC 0114 as built, and the pointer to `more()` is that of RFC 0129. This RFC changes wording only. No rule, token, trap kind or error code changes.

## Motivation

Benchmark findings: 69 of 180 first attempts were prose replies, not programs, across 28 of 60 tasks. 24 of those replies say the card does not tell the model how to read. The card names `input()` only in the trap clause of the `Any function may trap` line, in the trap list and in the reserved-name list. Its type, what one call takes, and what happens at end of input are absent. Programs that used `input()` guessed, and differently: `wh c!=0-1` (end of input as -1), `wh c!=10` (reading bytes to a line feed), `var n=input()` read as a count of values.

RFC 0114 already decides all three points: `input()` is `Int` with no arguments (I1), each call reads one integer and skips spaces, tabs, CR and LF (I3, I4), and end of input traps `input` with no value marking the end (I5a, I6). The card must say these things. Nothing in the card says them.

## Design

Normative. This RFC changes `spec/card.md`, kernel section, in exactly these places. The strings below are exact. Each is one line.

1. Insert this line directly after the line that starts `Int:`:

```
input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end: test with more(), or read a count first.
```

2. Replace the line `Ex: example e after a decl; e is Bool; calls no io function or input.` with:

```
Ex: example e after a decl; e is Bool; calls no io function.
```

The word `input` goes, because `input()` has the `io` effect (RFC 0114 I2), so the rule already covers it. The keyword stays `example`.

3. Replace the line `Any function may trap, and input() and line() may trap input. No mark says so.` with:

```
Any function may trap, and line() may trap input. No mark says so.
```

The `input()` clause goes, because the line added in step 1 states it. The `line()` clause stays.

4. No other line changes. The `Trap:` line already lists `input`. The `more():` line (RFC 0129) stays. The diagnostics card and the lexical card stay. The reserved-name list in the lexical card is not changed here; the architect ruling of 2026-12-29 (issues #1438) sets what that list must say.

The card does not say that the byte ending a number is not consumed (RFC 0114 I3c, I7). The core spec does. No benchmark task needs it, and the card has no room to spare for it.

## Alternatives

- **Drop "Never reads text."** Rejected: `wh c!=10` shows models reach for byte or line reads, and the sentence names the rule that rules them out.
- **Name a sentinel at end of input (0 or -1).** Rejected by RFC 0114 I6: every `Int` is a valid input value.
- **Keep the card as it is.** Rejected: 24 prose replies say the card does not say how to read.
- **A separate `more()` built-in.** Decided by RFC 0129 (accepted). This RFC only names it in the input line.

## Cost

Counted with `sbx python3 -m tools.check.tokens` (trailing newline included) on the card as it is in this checkout.

| Item | Before | After |
| --- | --- | --- |
| `spec/card.md` (whole card) | 1091 | about 1148 |
| The new `input()` line | 0 | 62 |
| `Ex` and `Any` lines together | 39 | 34 |
| Core spec | unchanged | unchanged |

The "after" total is the sum of the measured line counts: 1091 + 62 - 5. The merge bot measures the file itself. The cap is 2,000.

No program cost changes. This RFC adds no construct, so no program is written differently.

## Test plan

This RFC adds no conformance test and changes no existing one. The rules the card states are tested by:

- `input/sum` (run), `input/eof` (trap) and `input/err-value` (compile-error) from RFC 0114.
- `more/sum`, `more/empty` and `more/blank` (run) from RFC 0129.

The card wording is guarded by a Node test, `compiler/stage0/src/spec/card-input.test.ts`, which reads `spec/card.md` from the repository root and asserts that:

- the line after the line that starts `Int:` is exactly the line in Design 1;
- a line exactly equal to the line in Design 2 is present, and no line starts `Ex: ex `;
- a line exactly equal to the line in Design 3 is present, and no line starts `Any function may trap, and input()`;
- the line that starts `Trap:` still contains the word `input`.

The test uses only `node:fs`, `node:path`, `node:test` and `node:assert`.

## Open questions

1. The input line now points to `more()` and to reading a count. Whether models pick `more()` or a count is for the benchmark to show. This RFC does not choose between them.
