---
status: accepted
votes:
  designer-min: approve
  designer-prag: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
# RFC draft: What the compiler does with a program whose only fault is layout

Class: language
Slug: layout-errors
Status: draft
Amends: RFC 0104 (its rule 3, its rule 4, and the E0002 row of its Diagnostics table); RFC 0116 L2 (a space beside `|`, `spec/core/records.md`); RFC 0109 for the test `kernel/cli-newline-only`. The tests named under Test plan are amended with it.
alters_tests: true

## Summary

Spaces and line feeds between tokens are accepted and have no meaning. E0002 is kept for one case: an empty gap between an integer literal and a word, which would otherwise read as a different program. The canonical layout of RFC 0104 is still the one the fixes, examples and conformance expectations use. It is no longer required to compile.

## Motivation

The benchmark findings show 53 of 180 first attempts refused with E0002 and no other error. The gaps were a space after `}` (`} put s}`), a space between statements, and a line break between two functions. Each gap sits between tokens the lexer already separates: no token and no grammar result depends on it. After three repair attempts, with the compiler's fix in hand, E0002 is still the most common code (176 diagnostics). A rule that models break in the findings is a defect under "Working first", and a repair that replaces a space with nothing does not stop them breaking it.

## Design

Normative. A *gap* is the text between two adjacent tokens, before the first token, or after the last token, outside text literals. A *word token* is one whose last character is a word character (RFC 0104). The *canonical gap* between two tokens is one space (U+0020) if the last character of the first and the first character of the second are both word characters, and nothing otherwise (RFC 0104 rule 4).

1. **Accepted gaps.** A gap of any number of U+0020 and U+000A, in any order, is accepted in every position: leading and trailing gaps, and a gap beside `|`, included. Rule 2(b) is the only exception. An accepted gap changes neither the tokens nor the grammar's result. A file of accepted gaps only is the empty program. It has no `main`, so it is E0302 at the end-of-file token (RFC 0109).

2. **Gaps that are errors.**
   (a) A control character in a gap, including tab (U+0009) and CR (U+000D), is E0001 at the first such character (RFC 0104 rule 2).
   (b) An empty gap whose canonical gap is one space is E0002. The span is zero-length at that point, and the fix replaces it with one space (U+0020). The lexer produces this only after an integer literal and before a letter or `_`, as in `1print 2`, because two word tokens cannot otherwise touch.

3. **Gaps inside an operator.** A gap between the two characters of `==`, `!=`, `<=` or `>=` is accepted under rule 1. The lexer reads the two parts as separate tokens (RFC 0104 rule 10), and the parser reports E0100 at the first token it cannot place. No fix is offered. A `!` whose next character is not `=` is E0001 at the `!` (RFC 0104 rule 11).

4. **Canonical form.** The canonical gap is the form the fix in rule 2(b) inserts, and the form examples and conformance expectations are written in. The compiler does not otherwise require it.

5. **Diagnostics.** E0002 keeps its code. Its entry in `spec/errors.json` describes rule 2(b) only: a missing space between two word tokens. No code is added or reused.

6. **Unchanged.** RFC 0104 rules 1, 2, 5 to 13, and the grammar, are unchanged. Rule 13 applies to E0002 as to any lexical error: the first one stops lexing.

## Alternatives

A. **Status quo (RFC 0104).** Refuses every non-canonical gap. Rejected: the findings show models break it in 53 of 180 first attempts with no other error, and it persists after the fix is applied.

B. **Chosen.** Accept any run of spaces and line feeds. Keep E0002 for rule 2(b).

C. **Accept only gaps where the canonical gap is empty** (after `}`, before `)`). Keep E0002 for other extra gaps, such as two spaces between words or a line feed between words. Rejected: it needs two rules where B needs one, and the findings name no failure it avoids that B does not.

D. **Also accept tab and CR.** Rejected: no finding names them. The decision covers the gaps the findings show; tab and CR stay E0001.

## Cost

Counter output (`sbx python3 -m tools.check.tokens --text`), all programs written with `print`:

- `main io{print 1}`: 7 tokens. Canonical programs cost the same before and after this RFC. Change for a program written correctly: 0.
- `main io{print (1)}` and `main io{print(1)}`: 7 and 7. The space after `print` costs nothing.
- `main io{` then LF then `print 1}`: 7. A line feed in a gap costs nothing either.
- `main io{print 1} ` with a trailing space: 8, against 7. This is the one measured cost: a model that adds a trailing space pays one token. The canonical form stays the form models are taught, so this RFC does not change what they write.
- `main io{print 1print 2}`: 10 tokens. It is refused by rule 2(b), as before.

Core spec: the current RFC 0104 rule 4 text, with its (a) and (b), counts 173 tokens. Rules 1 to 4 above count 359 tokens. So the core spec grows by 186 tokens. The implementing PR must recover that growth elsewhere in `spec/core/`, as the constitution requires. Card: the layout line is replaced by one line: spaces and line feeds are free between tokens; put one space between an integer and a word.

## Test plan

Run tests (new, kind `run`):
- `lex/gap-run-spaces`: source ` main  io{ print (1) }` followed by one LF as its last byte. Expect stdout `1`, exit 0.
- `lex/gap-run-lf-decls`: source `double(n Int)Int{return n+n}`, LF, `main io{`, LF, `print double(1)}`. Expect stdout `2`, exit 0.

Compile-error tests (new, kind `compile-error`):
- `lex/gap-split-op-e0100`: source `main io{print 1< =2}`. Expect E0100 at span 17 to 18, no fix.
- `lex/gap-tab-e0001`: source `main io{`, TAB (`\x09`), `print 1}`. Expect E0001 at span 8 to 9, no fix.

Covered by existing tests, which keep their expectations: a missing space between an integer and a word is `lex/v6-fmt-missing-space` (`main io{print 1print 2}`, E0002 span 15 to 15, fix replacement ` `) and `lex/v6-err-ident-digit-start` (E0002 span 13 to 13, fix ` `).

Existing tests whose expectation changes (rewritten by the implementing PR):
- `lex/v6-fmt-space-punct`: source `main io{print (1)}`; kind `run`; stdout `1`; exit 0.
- `lex/v6-fmt-two-spaces`: source `main io{print  1}`; kind `run`; stdout `1`; exit 0.
- `lex/v6-fmt-newline`: source `main io{` LF `print 1}`; kind `run`; stdout `1`; exit 0.
- `lex/v6-fmt-leading-space`: source ` main io{}`; kind `run`; stdout empty; exit 0.
- `lex/v6-fmt-trailing-lf`: source `main io{}` LF; kind `run`; stdout empty; exit 0.
- `lex/v6-first-error-only`: source `main  io{print;1}`; kind `compile-error`; E0001 at span 14 to 15, no fix. The double space is now accepted, so the `;` is the only error.
- `lex/v6-err-only-lf` (RFC 0104) and `kernel/cli-newline-only` (RFC 0109): source LF only; kind `compile-error`; E0302 at span 1 to 1, no fix. The empty program has no `main`.

## Open questions

None that this RFC needs decided. A formatter command, if one is wanted, is a separate RFC.
