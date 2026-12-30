---
status: accepted
votes:
  designer-min: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: byte-type-v3
Amends: RFC 0109 (kernel-v47): T6 (type positions), TR1 (trap kinds), and the card's Types and Trap lines.
Builds on: RFC 0109, RFC 0114 (input), RFC 0115 (arrays-int), RFC 0116 (records-variants), RFC 0122 (text-value). All accepted.
Replaces: RFC 0086 (byte-type-v2, superseded) and RFC 0024 (byte-type, superseded).

## Summary

This RFC adds one value type, `Byte`, an unsigned 8-bit integer from 0 to 255. It adds two built-in functions, `byte(n Int) Byte` and `int(b Byte) Int`, and one trap kind, `byte-range`. A `Byte` has no literal, no operator and no implicit conversion. It removes no rule.

## Motivation

Working first. The findings list 50 of 180 first attempts stopping at E0001, the prose refusal. One quoted refusal reads "No string or byte type." The kernel has no byte type: `Byte` is only a reserved name (RFC 0109 B5). RFC 0122 gives text values, which covers the string half. This RFC covers the byte half.

The findings do not count how many of the 50 refusals name bytes. The next benchmark run is the measure. Expected change: refusals that name a byte type fall to zero for programs that convert between bytes and `Int`. This RFC does not claim programs that read bytes from input. RFC 0114 reads integers only.

RFC 0086 failed on the token premise and on its trap kind. Its trap `byte-out-of-range` costs 8 tokens; `byte-range` costs 4. This RFC uses `byte-range`. It writes no `fail` mark, because RFC 0109 F7 removed the mark.

## Design

Normative. Each rule binds implementers. Rule numbers with prefix Y are new.

Y1. `Byte` is a type name. A `Byte` value is an integer from 0 through 255.

Y2. Rule T6 of RFC 0109, as amended by RFCs 0115 and 0122, accepts `Byte` in a type position. That covers a parameter type (`name Byte`) and the result type `R`. A `let` or `var` of type `Byte` takes its type from its initializer. A `Byte` is not a field type (RFC 0116 D4) and not an array element (RFC 0115 T1 accepts `[Int]` only). A `Byte` used as a value is E0301, as T6 already requires.

Y3. No literal has type `Byte`. A `Byte` value comes only from a call to `byte`.

Y4. Two built-in functions exist. Both are pure, so neither has the `io` mark:
- `byte(n Int) Byte`. If `n` is between 0 and 255 inclusive, the result is `n` as a `Byte`. Otherwise the run traps `byte-range` (Y8).
- `int(b Byte) Int`. The result is the same number as an `Int`. It never traps.

Argument types match exactly, as rule E6 of RFC 0109 requires. `int(1)` and `byte(b)` with `b` a `Byte` are E0200 at the argument.

Y5. No operator takes a `Byte` operand. Rule E3 of RFC 0109 already rejects any operand type it does not list: each use is E0200 at the operator (E9). This includes `==` and `!=`. To compare two bytes, convert each with `int`.

Y6. `put` takes an `Int` or a text value (P1, T3 as amended by RFC 0122). A `Byte` is printed as `put int(b)`. Any other `put` of a `Byte` is E0200 at the expression.

Y7. `Byte`, `byte` and `int` are reserved names already (RFC 0109 B5, F6). No change.

Y8. Rule TR1 of RFC 0109 gains the kind `byte-range`. A call to `byte` with an argument outside 0 through 255 writes `trap: byte-range` with LF, and exits with status 1. Output written before the trap stays written.

Y9. A call to `byte` or `int` may appear in an example. EX2 allows calls to functions without `io`. An example that traps, through `byte` or otherwise, is E0202 (EX3).

Diagnostics. No new code. This RFC uses E0200, E0202 and E0301, each with the meaning RFC 0109 gives it.

## Alternatives

- **Keep bytes as `Int`.** Rejected. It leaves the refusal in the findings. Under T4 of RFC 0109 an `Int` is not a `Byte`, and no implicit conversion exists.
- **`==` and `!=` on `Byte`.** Not chosen. No finding quotes a failed byte comparison, and `int(a)==int(b)` uses the `Int` rule that exists. It can be reopened if a finding shows models writing it.
- **A byte literal such as `b'A'`.** Rejected. It adds a lexical form. `byte(65)` needs no new rule.
- **`byte` wraps modulo 256.** Rejected. Wrapping hides the out-of-range inputs that E1 already traps for overflow.
- **Trap kind `byte-out-of-range`.** Rejected. It costs 8 tokens against 4 for `byte-range`, with the same meaning.

## Cost

Counted with `sbx python3 -m tools.check.tokens --text`.

| program | tokens | status in force |
|---|---|---|
| `main io{put int(byte(65))}` | 10 | rejected: no `Byte` type |
| `f(b Byte)Int{ret int(b)}main io{put f(byte(7))}` | 20 | rejected: no `Byte` type |
| `f(b Int)Int{ret b}main io{put f(7)}` (`Int` baseline, for comparison) | 17 | accepted |

The trap line `trap: byte-range` is 4 tokens.

Card (`spec/card.md`). The `Types` line gains `Byte`. A `Builtins` line is added: `Builtins: byte(n Int) Byte traps byte-range; int(b Byte) Int.` It counts 18 tokens. The `Trap` line gains `byte-range`. The card stays far under its 2,000-token cap. The core spec adds Y2, Y4, Y5, Y6 and Y8 and one trap kind. The merge bot measures its total against 12,000.

## Test plan

Conformance tests live in `conformance/bytes/`. Test ids are `bytes/<name>`. No existing test is edited. `kernel/kc-reserved-byte` and `kernel/kc-reserved-byte-cap` still expect E0300.

Run tests (exit 0, stdout as stated):
- `bytes/convert`: `main io{put int(byte(65))}`. Stdout `65` LF.
- `bytes/param-result`: `f(b Byte)Byte{ret b}main io{put int(f(byte(7)))}`. Stdout `7` LF.
- `bytes/var-assign`: `main io{var b=byte(1) b=byte(2) put int(b)}`. Stdout `2` LF.
- `bytes/example`: `f(n Int)Int{ret int(byte(n))}ex f(65)==65 main io{put f(65)}`. Stdout `65` LF.

Trap tests (exit 1, stdout empty unless stated, stderr `trap: byte-range` LF):
- `bytes/trap-high`: `main io{put int(byte(256))}`.
- `bytes/trap-neg`: `main io{let n=-1 put int(byte(n))}`.
- `bytes/trap-after`: `main io{put 1 put int(byte(300))}`. Stdout `1` LF.

Compile-error tests (one record each):
- `bytes/err-add`: `main io{put int(byte(1)+byte(2))}`. E0200 at bytes 23 to 24 (the `+`).
- `bytes/err-put`: `main io{put byte(1)}`. E0200 at bytes 12 to 19 (`byte(1)`).
- `bytes/err-value`: `main io{put Byte}`. E0301 at bytes 12 to 16.
- `bytes/err-arg`: `f(b Byte){}main io{f(1)}`. E0200 at bytes 21 to 22 (the `1`).

## Open questions

1. How a program gets bytes. Input reads integers (RFC 0114), and text values have no byte index. A task that reads bytes is still refused. It needs its own RFC.
2. `[Byte]` arrays. Not decided here. RFC 0115 accepts `[Int]` only.
3. `==` on `Byte`. Not added (Alternatives). If a finding shows it, the change is one row in E3 and one test.
