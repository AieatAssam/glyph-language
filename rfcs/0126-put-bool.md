---
status: accepted
votes:
  designer-prag: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
# RFC draft: `put` of a Bool is E0200, and the card says so

Class: language
Slug: put-bool
Status: draft

## Summary

The card states that `put` takes an Int or a text literal and that a Bool is refused, with E0200. A program prints a Bool with `if`. No grammar rule, token, or diagnostic code changes.

## Motivation

Issue #1299 asks either for `put` to print a Bool or for the card to say it cannot. Issue #1246, which RFC 0120 (card-forms, Open questions 1) names and leaves unanswered, asks the same question.

RFC 0109 P1 already gives the rule: `put` takes one expression of type `Int` or a text literal, and any other type, including `Bool`, is E0200 at the expression. But `spec/card.md` line 15 says only "put e: Int in decimal, or text bytes; then LF.", so a model has to infer the refusal from the Int form. Models that expect `put` to print a comparison meet an error they were not told about.

The benchmark findings in this snapshot give 50 programs stopped at E0001 with refusal text that quotes card gaps. They do not count Bool refusals apart, so this RFC does not claim that Bool is the largest cause. It claims only that the card leaves the question unsaid, which the findings' user issues show. Dev pass1 is 0.1 against a floor of 0.5.

## Design

Normative.

P1. `put e` takes exactly one expression. Its type is `Int` or a text literal (RFC 0109 P1, unchanged). A `Bool` expression is E0200 at `e`.

C1. `spec/card.md` line 15 becomes:

    put e: Int in decimal, or text bytes; then LF. Bool: E0200.

C2. No other line of `spec/card.md` changes. The core spec (`spec/core/`) changes by nothing.

C3. E0200 is already in `spec/errors.json` as "type mismatch". No code is added, reused, or re-meant.

## Alternatives

A. `put` prints a Bool as `true` or `false`. Rejected. It adds an output form for `Bool` and a rule for its exact text, both of which need their own tests. This RFC makes one decision, that `put` takes no `Bool`, and leaves the output format alone.

B. Leave the card as it is. Rejected: issues #1299 and #1246 stay open, and the Int-only wording does not say that a Bool is refused.

C. A longer card line with the `if` workaround written out. Rejected. Measured: the minimal line is 20 tokens and the longer one is 35. The example's form is already in the test plan's run test, and the card does not need to repeat it.

## Cost

Counter output (`sbx python3 -m tools.check.tokens --text`):

- Card `put` line now: 14 tokens. Under this RFC: 20 tokens (`put e: Int in decimal, or text bytes; then LF. Bool: E0200.`). Card change: +6 tokens, far under the 2,000-token card cap.
- Core spec: 0 tokens changed.
- `main io{if 1<2{put 1}else{put 0}}`: 18 tokens. This is the form a model writes instead of printing a Bool. It is accepted now and under this RFC.
- `main io{put 1<2}`: 9 tokens. It is refused with E0200 now and under this RFC. Its cost does not change.

No accepted program changes meaning or cost.

## Test plan

- `kernel/put-bool-if` (run): `main io{if 1<2{put 1}else{put 0}}`. Stdout `1` then LF; exit 0.
- `kernel/put-bool-e0200` (compile-error): `main io{put 1<2}`. E0200 at the expression `1<2`, no fix.

No existing test changes. This RFC does not set `alters_tests`.

## Open questions

None that this RFC needs decided.
