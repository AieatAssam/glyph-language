---
alters_tests: true
status: accepted
votes:
  designer-min: approve
  designer-prag: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: text-values
Amends: RFC 0109 (kernel-v47): rule T3 (text is only a `put` argument), rules B5 and F6 (reserved names), and the Types and Trap lines of `spec/card.md`.
Depends on: RFC 0109; RFC 0114 (`input`, trap `input`); RFC 0115 (trap kinds `index` and `memory`, and `len` for arrays).
Alters tests: yes. `conformance/kernel/kc-text-let.test` expects E0200 for `let t="x"`; this RFC accepts it. The PR that implements this RFC rewrites that test (see Test plan). No other existing test changes.

## Summary

Adds one value type, `Text`: an immutable sequence of bytes. A text literal becomes a `Text` value wherever an expression may stand. `Text` has byte equality, a length, a byte read, and one input built-in, `line()`. Nothing else: no concatenation, no ordering, no text fields in types.

## Motivation

The findings show 65 of 180 first attempts stopped at E0001: the model replied in prose instead of a program. The owner brief `text` (`governance/BRIEFS.yml`) counts 40 of its 69 prose replies that give the missing text type as the reason. The card says text is only a `put` argument (RFC 0109 T3). A quoted reply reads "No text values." Tasks that read words or lines, compare them, or print them back cannot be written at all. This RFC removes that cause. It does not remove the 15 replies that want arrays (RFC 0115, accepted, not built).

## Design

Normative. Each rule binds implementers.

T1. `Text` is a type name and a reserved name, like `input` in RFC 0114 I1. `Text`, `line` and `at` are reserved: a binding, parameter or declaration that takes one is E0300 at the name. `Text` used as a value is E0301 at the name.

T2. A text literal `"..."` is an expression of type `Text` wherever an expression may stand. Its value is its bytes after the card's escapes (`\"` and `\\`).

T3. `Text` may be the type of a `let`, a `var`, a parameter, or the result `R`. Assignment `x=e` to a `var` takes a `Text` expression. A `type` field stays `Int` or `Bool`.

T4. A `Text` value is immutable. Two values are equal when their byte sequences are equal.

T5. `==` and `!=` take two `Text` operands and give `Bool`. Mixing `Text` with `Int` or `Bool` in `==` or `!=` is E0200 at the operator. `<`, `<=`, `>` and `>=` with `Text` operands are E0200 at the operator.

T6. `len(t)` takes one `Text` and gives its byte count as `Int`. The argument's static type picks the rule: `len` of an array is RFC 0115's. Any other argument type is E0200 at the argument.

T7. `at(t,i)` takes a `Text` and an `Int` and gives the byte at index i (0 is the first) as an `Int` from 0 to 255. If i is below 0 or at or above `len(t)`, it traps `index`.

T8. `line()` takes no arguments and has type `Text`. It has the `io` effect: a call without `io` is E0400 at `line`. Each call reads standard input from the current position: it reads bytes up to, not including, the next LF (0x0A), then consumes that LF. A CR byte is data. If input ends after one or more bytes were read, the call returns them, so a final line with no LF is returned. If input is at its end before any byte, the call traps `input`.

T9. `line()` and `input()` read the same stream. `input()` does not consume the byte that ends its digits, so `line()` after it returns the rest of that line, which is `""` when the next byte is LF.

T10. `put e` accepts a `Text` expression of any form. It writes the value's bytes, then LF.

T11. A `line()` result is allocated in the bump allocator (RFC 0115). If it cannot be, the call traps `memory`. `Text` has no other allocation.

T12. No conversion exists between `Text` and `Int` or `Bool`. No operator exists on `Text` except T5.

## Alternatives

- **Text as `[Int]` of bytes (RFC 0115).** Rejected. A literal would need an implicit conversion to an array, which the card does not have, and `==` on arrays would need a rule for handle or content equality. Two meanings for one token.
- **Ordering on `Text` now.** Rejected. No finding shows a task that needs sorted text, and each ordering form adds a rule. A later RFC may add it.
- **A second built-in `more() Bool` for end of input.** Rejected here. RFC 0114 I6 names it as a separate decision.

## Cost

Counter output (`sbx python3 -m tools.check.tokens --text`):

- `main io{put line()}`: 6 tokens. Echoes one line.
- `main io{let a=line() let b=line() if a==b{put"same"}else{put"diff"}}`: 26 tokens. Compares two lines.
- `main io{let t=line() put len(t) put at(t,0)}`: 17 tokens. Length and first byte.

Under the kernel in force none of these can be written, so there is no in-force count to compare. The alternative is the prose refusal.

Card. The Types line is 18 tokens now and 46 after, with this text:

`Types: Int, Bool, Text, declared. Text: immutable bytes, literal "...", == and != compare bytes, len(t) and at(t,i) (Int, traps index), line() reads one line of input.`

The Trap line gains `line()`: "input() and line() may trap input". No other card line changes.

Core spec. T1 to T12 are added to `spec/core`. The implementing PR counts that change; the cap is 12,000 tokens.

## Test plan

Each test's `rfc:` line names `text-values`. Files are `conformance/kernel/text-*.test`.

run:
- `text/literal-put`: `main io{put"hi"}`. Output `hi` LF. Exit 0.
- `text/line-echo`: stdin `abc` LF. `put line()`. Output `abc` LF.
- `text/line-no-lf`: stdin `ab`, no LF. Output `ab` LF.
- `text/line-empty`: stdin LF. Output LF.
- `text/line-cr`: stdin `a` CR LF. Output `a` CR LF.
- `text/eq`: stdin `ab` LF `ab` LF, two `line()` calls, `if a==b`. Output `same` LF.
- `text/len-at`: stdin `AB` LF. Output `2` LF `65` LF.
- `text/param-result`: `f(t Text) Text{ret t}` with a `Text` parameter and result.
- `text/input-then-line`: stdin `3` LF `xy` LF. `put input()` then `put line()`. Output `3` LF LF.
- `text/rewrite-kc-text-let`: replaces `kernel/kc-text-let` (RFC 0109). `main io{let t="x" put t}`. Output `x` LF.

trap:
- `text/line-eof`: stdin empty. stderr `trap: input` LF. Exit 1.
- `text/line-after-last`: stdin `a` LF. Two `line()` calls. Output `a` LF, then trap `input`.
- `text/at-index`: stdin `a` LF. `put at(line(),1)`. Trap `index`.
- `text/at-neg`: `put at("a",-1)`. Trap `index`.

compile-error:
- `text/ord-err`: `main io{if"a"<"b"{}}`. E0200 at `<`.
- `text/mix-err`: `main io{if"a"==1{}}`. E0200 at `==`.
- `text/len-err`: `main io{put len(1)}`. E0200 at `1`.
- `text/line-noio`: `f() Text{ret line()}main io{put f()}`. E0400 at `line`.
- `text/reserved`: `main io{let at=1}`. E0300 at `at`.

No new diagnostic code. T11 (`memory`) reuses RFC 0115's trap kind and has no test here. T12 has no test of its own: the compile-error tests above cover its cases.

## Open questions

1. End of input in a loop. `line()` traps at end, so a loop over unknown lines ends by trap. A `more()` built-in is a separate decision (RFC 0114 I6).
2. Text fields in `type` declarations, concatenation, and ordering. Each needs its own RFC with its own findings.
