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
Amends: RFC 0104 (its rule 3, its rule 4, and the E0002 row of its Diagnostics table); RFC 0116 (its L2 in `spec/core/records.md`, which makes a space beside `|` an E0002); RFC 0109 (the test `kernel/cli-newline-only`, which it lists). The tests named under Test plan are amended with this RFC.
alters_tests: true

## Summary

Spaces and line feeds between tokens are accepted and have no meaning. E0002 is kept for one case: an empty gap between two word characters, which would otherwise read as a different program. The canonical layout of RFC 0104 is still the one the fixes, examples and conformance expectations use. It is no longer required to compile.

## Motivation

The benchmark findings show 53 of 180 first attempts refused with E0002 and no other error. The gaps were a space after `}` (`} print s}`), a space between statements, and a line break between two functions. Each gap sits between tokens the lexer already separates: no token and no grammar result depends on it. After three repair attempts, with the compiler's fix in hand, E0002 is still the most common code (176 diagnostics). A rule that models break in the findings is a defect under "Working first", and a repair that replaces a space with nothing does not stop them breaking it.

## Design

Normative. A *gap* is the text between two adjacent tokens, before the first token, or after the last token, outside text literals. A *word character* is an ASCII letter, an ASCII digit or `_` (RFC 0104). Examples use the keyword spellings of RFC 0113: `print`, `return`, `while` and `example`. `put` and `ret` are identifiers.

1. **Accepted gaps.** A gap may contain any number of U+0020 and U+000A, in any order, including none. Such a gap is accepted in every position, leading and trailing gaps included, and it changes neither the tokens nor the grammar's result. A file that holds only accepted gaps is the empty program, which the grammar accepts.

2. **Gaps that are errors.**
   (a) A control character in a gap, including tab (U+0009) and CR (U+000D), is E0001 at the first such character (RFC 0104 rule 2). Printable characters are handled by RFC 0104 rule 11.
   (b) An empty gap whose preceding character and following character are both word characters is E0002. The span is zero-length at that point, and the fix replaces it with one space (U+0020). The lexer produces this case only after an integer literal, as in `1print 2`.

3. **Gaps inside an operator.** A gap inside `==`, `!=`, `<=` or `>=` is not a layout error. The lexer reads the two parts as separate tokens (RFC 0104 rule 10), and the parser reports E0100 at the first token it cannot place. No fix is offered. A `!` not followed by `=` is E0001 (RFC 0104 rule 11).

4. **Canonical form.** The canonical gap of RFC 0104 rule 4 is unchanged: one space (U+0020) when the characters on either side of the gap are both word characters, nothing otherwise. The E0002 fix inserts it. Examples and conformance expectations are written in the canonical form. The compiler does not otherwise require it.

5. **Diagnostics.** E0002 keeps its code. Its entry in `spec/errors.json` now describes rule 2(b) only. No code is added or reused.

6. **Unchanged.** RFC 0104 rules 1, 2, 5 to 13, and the grammar, are unchanged. Rule 13 applies to E0002 as to any lexical error: the first one stops lexing.

## Alternatives

A. **Status quo (RFC 0104).** Refuses every non-canonical gap. Rejected: the findings show models break it in 53 of 180 first attempts with no other error, and it persists after the fix is applied.

B. **Chosen.** Accept any run of spaces and line feeds. Keep E0002 for rule 2(b).

C. **Accept only gaps where the canonical gap is empty** (after `}`, before `)`). Keep E0002 for other extra gaps, such as two spaces between words or a line feed between words. Rejected: it needs two rules where B needs one, and the findings name no failure it avoids that B does not.

D. **Also accept tab and CR.** Rejected: no finding names them. The decision covers the gaps the findings show; tab and CR stay E0001.

## Cost

Counter output (`tools.check.tokens --text`), with the spellings of this revision:

- `main io{print 1}`: 7 tokens. Canonical programs cost the same before and after this RFC. Change for a program written correctly: 0.
- `main io{print (1)}`: 7. The space after `print` costs nothing.
- `main io{print 1} ` with one trailing space: 8, against 7. This is the one measured cost: a model that adds a trailing space pays one token. The canonical form stays the form models are taught.
- `main io{print 1print 2}`: 10 tokens. It is refused by rule 2(b), as before.

Core spec: the counter gives 358 tokens for Design rules 1 to 4 of this RFC, and 240 for RFC 0104 rules 3 and 4, which they replace. Growth: 118 tokens. The implementing PR must recover at least that much elsewhere in `spec/core/`, as the constitution requires for growth. Card: the layout line is replaced by one line: spaces and line feeds are free between tokens; put one space between an integer and a word.

## Test plan

Conformance tests live in `conformance/`; each test's id is its path without `.test`. Byte offsets count from the first byte of the program. "Bytes a to b" means start a, end b, exclusive. A `\x0A` or `\x09` in a source is written with `source-escapes: hex`, as the existing tests do. A compile-error record with no fix has no `fix` key, as `lex/v6-err-semi` has.

New tests (meta `rfc: 0119`):

Run tests (exit 0):
- `lex/gap-run-spaces`: source ` main io{ print (1) } ` followed by LF. Stdout `1`.
- `lex/gap-run-lf-decls`: source `f(n Int)Int{return n+1}` LF `main io{print f(1)}`. Stdout `2`.

Compile-error tests (one record each):
- `lex/gap-int-word-e0002`: `main io{print 1print 2}`. E0002, bytes 15 to 15, fix replacement ` ` (one space).
- `lex/gap-split-op-e0100`: `main io{print 1< =2}`. E0100, bytes 17 to 18 (the `=`), no fix.
- `lex/gap-tab-e0001`: `main io{print` TAB `1}`. E0001, bytes 13 to 14 (the tab), no fix.

Existing tests whose expectation changes (rewritten by the implementing PR, which needs `supermajority_ratio`):
- `lex/v6-fmt-space-punct` (`main io{print (1)}`), `lex/v6-fmt-newline` (`main io{` LF `print 1}`) and `lex/v6-fmt-two-spaces` (`main io{print  1}`): each becomes kind `run` with stdout `1` and exit 0.
- `lex/v6-fmt-leading-space` (` main io{}`), `lex/v6-fmt-trailing-lf` (`main io{}` LF), `lex/v6-err-only-lf` (LF only) and `kernel/cli-newline-only` (LF only, RFC 0109): each becomes kind `run` with empty stdout and exit 0.
- `lex/v6-first-error-only` (`main  io{print;1}`): compile-error, E0001 at bytes 14 to 15 (the `;`), no fix. Its double space is now accepted.
- Unchanged: `lex/v6-fmt-missing-space` and `lex/v6-err-ident-digit-start`. Their gap is between an integer and a word, so they keep E0002 at bytes 15 to 15 and 13 to 13.

Unit tests in `compiler/stage0` that assert E0002 for a gap this RFC accepts (the non-canonical cases in `gap.test.ts`, `newline.test.ts`, and the line-feed-between-words case in `records.test.ts`) are rewritten by the implementing PR to rules 1 and 2. They are not conformance tests.

## Open questions

None that this RFC needs decided. A formatter command, if one is wanted, is a separate RFC.
