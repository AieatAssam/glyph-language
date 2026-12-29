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
Amends: RFC 0104 (its rule 3, its rule 4, and the E0002 row of its Diagnostics table). The tests named under Test plan are amended with it. RFC 0109 for the test `kernel/cli-newline-only`, which it lists.
alters_tests: true

## Summary

Spaces and line feeds between tokens are accepted and have no meaning. E0002 is kept for one case: an empty gap between an integer literal and a word token, which would otherwise read as a different program. The canonical layout of RFC 0104 is still the one the fixes, examples and conformance expectations use. It is no longer required to compile.

## Motivation

The benchmark findings show 53 of 180 first attempts refused with E0002 and no other error. The gaps were a space after `}` (`} put s}`), a space between statements, and a line break between two functions. Each gap sits between tokens the lexer already separates: no token and no grammar result depends on it. After three repair attempts, with the compiler's fix in hand, E0002 is still the most common code (176 diagnostics). A rule that models break in the findings is a defect under "Working first", and a repair that replaces a space with nothing does not stop them breaking it.

## Design

Normative. A *gap* is the text between two adjacent tokens, before the first token, or after the last token, outside text literals. A *word token* is one whose last character is a word character (RFC 0104).

1. **Accepted gaps.** A gap may contain any number of U+0020 and U+000A, in any order, including none. Such a gap is accepted in every position, leading and trailing gaps included, and it changes neither the tokens nor the grammar's result. A file that holds only accepted gaps is the empty program, which the grammar accepts.

2. **Gaps that are errors.**
   (a) A gap with any other character is an error that the character already has: a control character, including tab (U+0009) and CR (U+000D), is E0001 at the first such character (RFC 0104 rule 2). Printable characters are handled by RFC 0104 rule 11.
   (b) An empty gap between two word tokens is E0002. The span is zero-length at that point, and the fix replaces it with one space (U+0020). The lexer produces this case only after an integer literal, as in `1put 2`.

3. **Gaps inside an operator.** A gap inside `==`, `!=`, `<=` or `>=` is not a layout error. The lexer reads the two parts as separate tokens (RFC 0104 rule 10), and the parser reports E0100 at the first token it cannot place. No fix is offered. A `!` not followed by `=` is E0001 (RFC 0104 rule 11).

4. **Canonical form.** The canonical gap of RFC 0104 rule 4 is unchanged: one space between two word tokens, nothing otherwise. The E0002 fix inserts it. Examples and conformance expectations are written in the canonical form. The compiler does not otherwise require it.

5. **Diagnostics.** E0002 keeps its code. Its entry in `spec/errors.json` now describes rule 2(b) only. No code is added or reused.

6. **Unchanged.** RFC 0104 rules 1, 2, 5 to 13, and the grammar, are unchanged. Rule 13 applies to E0002 as to any lexical error: the first one stops lexing.

## Alternatives

A. **Status quo (RFC 0104).** Refuses every non-canonical gap. Rejected: the findings show models break it in 53 of 180 first attempts with no other error, and it persists after the fix is applied.

B. **Chosen.** Accept any run of spaces and line feeds. Keep E0002 for rule 2(b).

C. **Accept only gaps where the canonical gap is empty** (after `}`, before `)`). Keep E0002 for other extra gaps, such as two spaces between words or a line feed between words. Rejected: it needs two rules where B needs one, and the findings name no failure it avoids that B does not.

D. **Also accept tab and CR.** Rejected: no finding names them. The decision covers the gaps the findings show; tab and CR stay E0001.

## Cost

Counter output (`tools.check.tokens --text`):

- `main io{put 1}`: 7 tokens. Canonical programs cost the same before and after this RFC. Change for a program written correctly: 0.
- `put (1)` and `put(1)`: 7 and 7. The space after `put` costs nothing.
- `main io{s=s+x i=i+1}put s}`, `main io{s=s+x i=i+1} put s}`, and the same with a line feed for the space: 13 each. The gap the findings name costs nothing either way.
- `main io{put 1} ` with a trailing space: 8, against 7. This is the one measured cost: a model that adds a trailing space pays one token. The canonical form stays the form models are taught, so this RFC does not change what they write.
- `main io{put 1put 2}`: 10 tokens. It is refused by rule 2(b), as before.

Core spec: the old RFC 0104 rule 4 text before its examples counts 179 tokens. The new rules 1 and 2 count 212 tokens. Design rule 3 (operators) and the rule 4 canonical-gap sentence come on top of that, and were not counted separately. So the core spec grows by roughly 35 tokens or more, and the implementing PR must recover that from elsewhere in the spec, as the constitution requires for growth. Card: the layout line is replaced by one line: spaces and line feeds are free between tokens; put one space between an integer and a word.

## Test plan

Run tests (new):
- `lex/gap-run-spaces`: spaces before and after tokens, `put (1)`, a space after `}`, a trailing line feed. Expects the output of the canonical program.
- `lex/gap-run-lf-decls`: two declarations separated by a line feed, one of them called from the other. Expects the canonical output.

Compile-error tests (new):
- `lex/gap-int-word-e0002`: `main io{put 1put 2}`. Expects E0002 at the zero-length gap after `1`, with fix replacement U+0020.
- `lex/gap-split-op-e0100`: `main io{put 1< =2}`. Expects E0100 at the `=`, with no fix.
- `lex/gap-tab-e0001`: a tab in a gap. Expects E0001 at the tab.

Existing tests whose expectation changes (rewritten by the implementing PR, which needs `supermajority_ratio`):
- `lex/v6-fmt-space-punct`, `lex/v6-fmt-newline`, `lex/v6-fmt-two-spaces`, `lex/v6-fmt-leading-space`, `lex/v6-fmt-trailing-lf`, `lex/v6-err-only-lf`, and `kernel/cli-newline-only` (RFC 0109): each becomes a run test or a `check` with no diagnostics, under rule 1.
- `lex/v6-fmt-missing-space` and `lex/v6-first-error-only`: keep E0002 only where their gap is an empty gap between an integer and a word token. Otherwise they are rewritten as above.

## Open questions

None that this RFC needs decided. A formatter command, if one is wanted, is a separate RFC.
