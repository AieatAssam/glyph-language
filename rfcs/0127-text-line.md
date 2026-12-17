---
status: accepted
votes:
  designer-prag: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: reject
---
Class: language
Slug: text-line
Amends: RFC 0122 (text-value): X7, for the bytes of a `line()` value only; literal values stay static. RFC 0109 (kernel-v47): TR1, to add the trap kind `memory`.
Depends on: RFC 0109, RFC 0114 (input), RFC 0122 (text-value).

## Summary

One built-in, `line()`, reads the next line of standard input and returns it as a `Text` (RFC 0122). It has the `io` effect and no arguments. It adds one trap kind, `memory`, for when its allocation does not fit, and one reserved name. It adds no keyword and no diagnostic code.

## Motivation

Of 180 first attempts, 65 stopped at E0001 (invalid byte or character). In each, the model wrote prose declining the task, not a program. Of the three quoted spans, one says the kernel has no text values; the other two say the spec does not support the task. RFC 0122 gives `Text` values, but a program still cannot get text from input: RFC 0114 reads integers only. RFC 0122 names this as its open question. Every benchmark task reads standard input, and text-processing tasks cannot be written without a line reader.

The findings do not split the 65 by task, so this RFC does not claim how many of them read a line. Expected change: the E0001 refusals whose spans say the program cannot read text should fall to zero for programs that need only a line.

## Design

Normative. Each rule binds implementers.

L1. `line()` is a built-in call of type `Text` with no arguments. It is not a declaration. `line` is a reserved name: binding it, or declaring a function named `line`, is E0300 at the name (as RFC 0114 I1 does for `input`). `line` used without `()` is E0301 at the name.

L2. `line()` has the `io` effect. RFC 0109 F2 and EX2 apply as for `input()`. A call from a function without `io`, or from an example, is E0400 at `line`.

L3. Each call reads standard input from the current position up to the next LF (0x0A). The bytes read, not including the LF, are the value. The LF is consumed. A CR (0x0D) before the LF is kept as a byte of the value.

L4. A last line with no LF returns the bytes that remain. An empty line returns the empty `Text`.

L5. A call traps `input` (RFC 0109 TR1) when no bytes remain at the call.

L6. `input()` (RFC 0114 I3) stops before the byte that ends its integer and does not consume it. A following `line()` therefore returns the rest of that line. After `input()` reads `3` from input `3` LF `abc` LF, `line()` returns the empty `Text`. This follows from L3 and I7 of RFC 0114. No rule is added for it.

L7. The value of a call is a new allocation of exactly its byte length, from a bump allocator that is never freed. RFC 0122 X7 still holds for literals: they stay static, and only `line()` creates bytes at run time. If the allocator cannot hold the bytes, the call traps `memory`. `memory` is added to the trap kinds of RFC 0109 TR1, with the same form as `input`: `trap: memory`, then LF, exit 1.

L8. A value from `line()` is a `Text` value in every other respect. RFC 0122 X1 to X6 and X8 apply unchanged: `==` and `!=` compare bytes, `put` writes the bytes then LF, and the value is immutable.

## Alternatives

- **Status quo.** Integers only. Rejected: text-processing tasks stay refused with prose.
- **Chosen.** One built-in, `line()`, returning `Text`, with LF as the only separator.
- **`input_line()`.** Same semantics, one token more per call (Cost). The findings do not test the name, so the choice rests on the count: `line` is cheaper.
- **Reading one byte, `byte()`.** Rejected. Building a `Text` from bytes needs a growable buffer decision, and no finding asks for it.
- **A `Bool` for end of input, `more()`.** Rejected here as RFC 0114 rejected it. A program that needs to stop reads a count with `input()` first, then reads that many lines.
- **Static buffer reused per call.** Rejected. A second call would overwrite the first value and break RFC 0122 X8.

## Cost

Counted with `sbx python3 -m tools.check.tokens` (the `--text` form for snippets):

| program | tokens |
|---|---|
| `main io{put line()}` | 6 |
| `main io{put input()}` (RFC 0114 echo, for comparison) | 6 |
| `main io{put input_line()}` (rejected alternative) | 7 |
| `main io{let a=line()let b=line()put b put a}` | 16 |
| `main io{var s=line()if s=="a"{put 1}else{put 0}}` | 21 |

Card. RFC 0122 adds `Text` to the card's `Types:` line; that change is counted there, not here. The new card line, `line() Text io: next stdin line, LF removed. Traps input at end of input.`, is 20 tokens. The trap list `K: overflow, divide-by-zero, stack-exhausted, step-exhausted, input.` is 20 tokens now and 22 with `memory`. The card stays far under its 2,000-token cap.

Core spec: L1 to L8, the `memory` trap kind, and the amendments above. The implementing PR counts the core spec and keeps it under 12,000 tokens.

## Test plan

Run tests (new, under `conformance/text-line/`):
- `text-line/echo` (run): `main io{put line()}`. stdin `hi` LF. stdout `hi` LF. exit 0.
- `text-line/empty` (run): `main io{put line()}`. stdin LF. stdout LF. exit 0.
- `text-line/no-lf` (run): `main io{put line()}`. stdin `ab`, no LF. stdout `ab` LF. exit 0.
- `text-line/two` (run): `main io{let a=line()let b=line()put b put a}`. stdin `x` LF `y` LF. stdout `y` LF `x` LF. exit 0.
- `text-line/compare` (run): `main io{if line()=="a"{put 1}else{put 0}}`. stdin `a` LF. stdout `1` LF. exit 0.
- `text-line/cr-kept` (run): `main io{if line()=="a"{put 1}else{put 0}}`. stdin `a` CR LF. stdout `0` LF. exit 0.
- `text-line/after-input` (run): `main io{put input()put line()}`. stdin `3` LF `abc` LF. stdout `3` LF LF. exit 0.
- `text-line/eof` (run): `main io{put line()}`. stdin empty. stdout empty. stderr `trap: input` LF. exit 1.

Compile-error tests (new):
- `text-line/err-bare-name` (compile-error): `main io{put line}`. E0301 at bytes 12 to 16 (`line`), no fix.
- `text-line/err-reserved` (compile-error): `main io{let line=1}`. E0300 at bytes 12 to 16 (`line`), no fix.
- `text-line/err-no-io` (compile-error): `f Int{var s=line()ret 0}main io{put f()}`. E0400 at bytes 12 to 16 (`line`), no fix.

Trap kind `memory` (new run test): `text-line/memory` (run): a program that calls `line()` on a stdin with a line longer than the allocator's remaining space. Its exact size is fixed by the implementing PR and stated in that test's `--- meta` block. stderr `trap: memory` LF. exit 1.

No existing test changes. This RFC does not set `alters_tests`.

## Open questions

- Whether `memory` should be counted against the same limit as `stack-exhausted`. Not decided here; this RFC gives `memory` its own kind so a test can name it.
