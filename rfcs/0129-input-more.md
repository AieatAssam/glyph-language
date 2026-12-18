---
status: accepted
votes:
  designer-min: approve
  designer-prag: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: input-more
Amends: RFC 0114 I1 (reserved names) and I6, which deferred this decision and do not decide it. RFC 0118 (the card line for `input`).

## Summary

One built-in, `more()`, returns `true` while standard input has an unread byte other than spaces, tabs, CR and LF, and `false` once the input has ended. It has the `io` effect and reads nothing that `input()` would not also see. It traps nothing. This lets a program that reads an unknown number of values stop cleanly. It adds no keyword and no trap kind.

## Motivation

RFC 0114 I6 says that a program reading an unknown number of values cannot end its loop with `input()` alone, because end of input traps `input`, and it defers a second built-in as a separate decision. This RFC is that decision.

The findings show the cost. Of 180 first attempts, 53 were prose replies that stopped at E0001, and 24 of those replies say the card does not tell the model how to read input (RFC 0118). Two findings quoted in the dev run show models working around the gap without a test for end of input: `while c!=0-1` (a sentinel that 0114 I6 rejects, because -1 is a valid input) and `while not eof()`, which is E0301 because `eof` is not in the language. The findings do not count how many tasks need an unknown count, so this RFC does not claim a count. It claims that every benchmark task reads standard input (owner brief `input`), and that a program cannot end such a read without this built-in or a sentinel.

## Design

Normative. Each rule binds implementers.

M1. `more()` is a call of type `Bool` with no arguments. It is a built-in, not a declaration. `more` is a reserved name: a binding, parameter or declaration that takes it is E0300 at the name (RFC 0114 I1 is amended to list it). `more` used without `()` is E0301 at the name.

M2. `more()` has the `io` effect. A call from a function without `io`, or from an example, is E0400 at `more` (RFC 0109 F2 and EX2, as RFC 0114 I2).

M3. Each call reads standard input (WASI preview 1 `fd_read` on descriptor 0), in this order:
  a. It skips bytes 0x20 (space), 0x09 (tab), 0x0D (CR) and 0x0A (LF).
  b. If the input has ended, it returns `false`.
  c. Otherwise it returns `true`. It does not consume the byte it found.

M4. A call never traps. A byte that `input()` would reject (for example `x` or `-` with no digit after it) makes `more()` return `true`.

M5. Once a call returns `false`, every later call returns `false`.

M6. The bytes a call consumes are only those skipped in M3a. A program cannot see any other effect (RFC 0114 I7).

M7. The two built-ins agree on what they consume. After `more()` returns `false`, `input()` traps `input` (RFC 0114 I5a). After `more()` returns `true`, `input()` returns a value or traps `input` (RFC 0114 I5b to I5d). No other rule about `input()` changes.

M8. RFC 0114 I8 applies to `more()`: only `more` and `input` read standard input.

## Alternatives

- **Keep RFC 0114 I6: a program reads a count first.** Rejected: a task that reads "until the end" cannot be written without a count, and the findings show models trying a sentinel instead.
- **Sentinel return from `input()` (0 or -1 at end).** Rejected by RFC 0114 I6: both are valid inputs.
- **`input()` returns `Bool` and the value through a second call.** Rejected: it changes the type of the one built-in in force and costs more tokens per read.
- **`eof()` (true at end) instead of `more()`.** Not chosen. The counter gives `while not eof(){...}` 19 tokens and `while more(){...}` 18 for the same loop. Both name a Bool that the program tests; `more()` needs no `not`. Models' use of `eof` in the findings is the only evidence for either name, and no measured error rate exists for `more`. The benchmark decides; if `more` errs more, a later RFC may rename it, as this one changes no existing test.
- **Make `more()` not `io`.** Rejected: it reads standard input, and RFC 0114 I8 says only io reads it.

## Cost

Measured with `sbx python3 -m tools.check.tokens`:

| Program | Tokens |
| `main io{if more(){print 1}else{print 0}}` | 15 |
| `main io{var s=0 while more(){s=s+input()}print s}` (sum to end of input) | 18 |
| `main io{var s=0 while not eof(){s=s+input()}print s}` (not chosen, for comparison) | 19 |

Card (`spec/card.md`, kernel). One line is added after `Any function may trap, and input() may trap input. No mark says so.`:

`more(): io Bool, true until input ends: skips spaces, tabs, CR and LF, reads nothing else; false at end.`

The line is 27 tokens by itself. The card is 855 tokens now (measured), so it is about 882 after this line; the full recount is for the merge bot. Cap: 2,000. No other card line changes.

Core spec: adds M1 to M8 and the reserved name `more`. Its total is not measured here.

No new trap kind. No new diagnostic code: E0300, E0301 and E0400 already exist in `spec/errors.json`.

## Test plan

Run tests use stdin, as in RFC 0114.

- `more/sum` (run): `main io{var s=0 while more(){s=s+input()}print s}`. stdin `1` LF `2` LF `3` LF. stdout `6` LF. exit 0.
- `more/empty` (run): same program. stdin empty. stdout `0` LF. exit 0.
- `more/blank` (run): `main io{if more(){print 1}else{print 0}}`. stdin SPACE TAB CR LF. stdout `0` LF. exit 0.
- `more/then-input` (run): `main io{if more(){print input()}}`. stdin SPACE `7` LF. stdout `7` LF. exit 0.
- `more/junk` (run): `main io{if more(){print 1}else{print 0}}`. stdin `x` LF. stdout `1` LF. exit 0.
- `more/err-no-io` (compile-error): `f Bool{return more()}main io{if f(){print 1}}`. E0400 at bytes 14 to 18.
- `more/err-example` (compile-error): `f Bool{return true}example more()main io{print 1}`. E0400 at bytes 27 to 31.
- `more/err-reserved` (compile-error): `main io{let more=1}`. E0300 at bytes 12 to 16.
- `more/err-value` (compile-error): `main io{print more}`. E0301 at bytes 14 to 18.

Each test's `rfc:` line names this RFC.

## Open questions

1. The name `more` against `eof`: one token apart on the sum program. The benchmark's per-program errors decide it. This RFC does not rename on a guess.
2. A program that calls `more()` and then reads a value that is out of range still traps `input` (RFC 0114 I5d). This RFC does not change that.
