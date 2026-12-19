---
status: accepted
votes:
  designer-min: reject
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
# RFC draft: `print` takes a list of values on one line

Class: language
Slug: print-list
Amends: RFC 0109 (rule P1 and the `print` line of its grammar). Meaning is given by this RFC with RFC 0109 as amended.
alters_tests: false

## Summary

`print` takes one or more expressions separated by `,`. Their values are written in order with no gap, then one LF. A program can then print a label and a number on one line. No keyword, token, error code, trap kind or built-in is added.

## Motivation

The benchmark findings in this snapshot give 53 of 180 first attempts stopped at E0001 with a prose reply in place of a program. That is the largest per-code count among first attempts. The quoted replies say the program cannot be written "as the spec currently stands" or "as the kernel card defines it". They do not name the missing form, so this RFC does not claim all 53.

Open user issue #1330 names the gap: "Card gives no way to print a label and a number on one line."

The gap is real under the rules in force. `print` takes one expression (RFC 0109 P1). Text is a value (RFC 0128), but RFC 0128 adds no concatenation. Two `print` statements print two lines, so no program prints a label and a number on one line.

The E0002 layout cause in the same findings (51 first attempts) is handled by accepted RFCs 0119 and 0121. This RFC does not repeat that. Dev pass1 is 0.1111 against a floor of 0.50.

## Design

Normative. These rules replace RFC 0109 P1.

P1. `print` takes one or more expressions separated by `,`:
`print_stmt = "print" expr { "," expr }`.
This replaces the `print` production of RFC 0109 and the line `"print" expr` in `spec/core/grammar.md`.

P2. Each expression has type `Int` or `Text` (RFC 0128). Any other type, including `Bool`, is E0200 at that expression. RFC 0126's rule applies to each expression.

P3. Evaluation and output. The expressions are evaluated left to right. If all of them succeed, their values are written in order with no gap: an `Int` in decimal (RFC 0109), a `Text` as its bytes. Then one LF is written. If any expression traps, no byte of that `print` is written.

P4. A comma with no expression before it, or with none after it, is E0100 at the token that follows the comma. A `print` with no expression is E0100, as now.

P5. A comma inside `( )` is not a list separator. `print(1,2)` is E0100 at the comma, as RFC 0109's test `kernel/kc-put-comma` already expects.

P6. No keyword, token, error code, trap kind or built-in is added.

Card. In `spec/card.md`, the line `print e: Int in decimal, or text bytes; then LF.` becomes `print e,...: Int in decimal or Text bytes, in order with no gap; then LF. Bool: E0200.` The sentence `Text literal only as the whole argument of print.` on the `Types:` line is deleted. Under RFC 0128 a `Text` is an ordinary value, and a print list makes that sentence false.

## Alternatives

A. A `write` statement with no LF, used before `print`. It gives the same output (`write"sum=" print n`, 10 tokens against 9 here). It adds a statement and a name, so it has more to learn and more to get wrong. Rejected.

B. Text concatenation, for example `text_cat`. A new `Text` needs heap memory, and the memory decision is not made (RFC 0095 TS10 defers it). The need in #1330 is printing, not building a text. Rejected for this RFC.

C. Leave `print` as one expression. Then #1330 has no form in the language. Rejected.

## Cost

Counts are from `sbx python3 -m tools.check.tokens --text`.

- `main io{print"sum=",n}`, the new form: 9 tokens.
- `main io{write"sum=" print n}`, alternative A: 10 tokens.
- `main io{print 1}`, in force and unchanged: 7 tokens.
- Card `print` line: 14 tokens now, 27 under this RFC (+13). The card was 855 tokens before this RFC, against a cap of 2,000. The deleted sentence is not counted separately.
- Core spec: the `print` production changes by one repetition group. Not measured here. The implementing PR runs the counter on `spec/core/grammar.md`.
- Errors and traps: none added.

## Test plan

Conformance tests added by this RFC, written by the implementing PR:

- `kernel/print-list-int` (run): `main io{print 1,2}`. Stdout is `12` and one LF.
- `kernel/print-list-text` (run): `main io{print"sum=",3}`. Stdout is `sum=3` and one LF.
- `kernel/print-list-trap` (run): `main io{print"a",9/(1-1)}`. No stdout; trap `divide-by-zero`; exit 1.
- `kernel/print-list-bool` (compile-error): `main io{print 1,1<2}`. E0200 at bytes 16 to 19, no fix.
- `kernel/print-list-trailing` (compile-error): `main io{print 1,}`. E0100 at bytes 16 to 17, no fix.

Existing test kept and unchanged: `kernel/kc-put-comma` (RFC 0109). It must still give E0100 at bytes 15 to 16.

## Open questions

None for the kernel.
