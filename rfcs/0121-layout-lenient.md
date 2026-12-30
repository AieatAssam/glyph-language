---
alters_tests: true
status: accepted
votes:
  designer-prag: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: layout-lenient
Amends: RFC 0104 (rules 3 and 4; the E0002 row of the diagnostic table; the lexical card's Source and Layout lines), RFC 0109 (test `kernel/cli-newline-only`).
Meaning is given by this RFC with RFC 0104 as amended. Codes: `spec/errors.json`.

## Summary

Spaces and LF between tokens are accepted in any amount, with one exception: two word tokens must have a space or LF between them. E0002 narrows to that case. The canonical form stays one line with the fewest tokens.

## Motivation

E0002 (non-canonical layout) is the most common diagnostic in the dev findings: 177 hits, against 97 for E0001 and 15 for E0302. The findings give diagnostic counts, not program counts, so this RFC claims only that the strict gap rule is the largest single cause of rejected first attempts. Dev pass1 is 0.1056 against a floor of 0.50.

Under RFC 0104 rule 4 a program with an extra space, a space inside `{ }` or `( )`, or a line end between statements is rejected. Its trailing LF is also rejected, which blocks the runner's final LF (`rfcs/0011.plan.md`, subtask 7).

## Design

Normative. Each rule binds implementers. These replace rules 3 and 4 of RFC 0104.

3. **Line end.** LF is not a token. Outside a text literal it is part of a gap, and rule 4 applies to that gap. Inside a text literal it is content (rule 9). A CR is E0001 (rule 2).

4. **Layout.** A *gap* is the text between two adjacent tokens, outside text literals. The text before the first token and after the last token is also a gap. Each gap is checked in this order:
   - (a) a control character in it (rule 2) is E0001 at the first such character;
   - (b) otherwise, if the last character of the token before the gap and the first character of the token after it are both word characters, the gap must contain a space (U+0020) or an LF. A gap with neither is E0002, zero-length at the point between the tokens, with the fix replacement one space;
   - (c) otherwise, the gap is accepted. Any gap of spaces and LFs means the same as any other, and an empty gap joins its two tokens by longest match.

   The canonical form of a program is one line with one space only between two word tokens and no other whitespace. Examples: `ret n` (one space); `if n<2{` (none); `put (1)` is accepted and is written `put(1)`; `main io{`, LF, `put 1}` is accepted and is written `main io{put 1}`.

Token boundaries are unchanged. The grammar (`spec/grammar.peg`) gets no gap rule: gaps are the lexer's business.

Diagnostics. E0002 stays, with a narrower meaning: missing space between two word tokens. In `spec/errors.json` its message is "missing space between word tokens" and its meaning is "two word tokens with no space or LF between them". In the RFC 0104 diagnostic table the E0002 row reads: "Two word tokens with no space or LF between them | the zero-length point between them | insert one space | 3, 4". No other code changes. Trailing and leading whitespace are no longer errors.

Card (`spec/card.md`). The lexical block's `Source` line drops "LF outside text: E0002." The `Layout` line becomes: "Layout: between two tokens, one space needed if both touch a word character (else E0002, fix inserts it). Otherwise any spaces or LF. Lexer stops at the first lexical error."

## Alternatives

- **Keep rule 4 and add a formatter.** Rejected. A formatter repairs a program only after a failed attempt. The findings show the strict check as the largest cause, and the repair rate is 0.041 on dev. The formatter can still be added later for the canonical text; this RFC does not need it.
- **Accept spaces but keep E0002 for line ends.** Rejected. The trailing LF that the runner adds stays a blocker, and a line end between statements stays a rejected form that models write.
- **Accept every gap, including a missing space between word tokens.** Rejected. `1put` would lex as two tokens with no visible separator, and the token boundary would rest on a rule no model reads.

## Cost

Counted with `sbx python3 -m tools.check.tokens`.

Example programs, same meaning in both columns where the program is accepted:

| program | tokens under this RFC | tokens in force |
|---|---|---|
| `main io{put 1}` | 7 | 7 (accepted) |
| `main io{put(1)}` | 7 | 7 (accepted) |
| `main io { put 1 }` | 7 | 7 (E0002) |
| `main io{` LF `put 1}` | 7 | 7 (E0002) |
| `main io{put 1put 2}` | 10 | 10 (E0002) |

Token cost does not change; the strict rule was a rejection cost, not a spelling cost.

Spec size. Core lexical rules 3 and 4 (the text quoted above against the current text): 319 tokens becomes 316. Card, Source and Layout lines: 75 tokens becomes 60. The diagnostic table row and the `errors.json` entry are not counted; they are short.

## Test plan

Changed expectations, rewritten by the implementing PR (tests of RFC 0104 unless named):

- `lex/v6-fmt-two-spaces`: run; `main io{put  1}`; stdout `1` LF; exit 0.
- `lex/v6-fmt-space-punct`: run; `main io{put (1)}`; stdout `1` LF; exit 0.
- `lex/v6-fmt-newline`: run; `main io{` LF `put 1}`; stdout `1` LF; exit 0.
- `lex/v6-fmt-trailing-lf`: run; `main io{}` LF; no stdout; exit 0.
- `lex/v6-fmt-leading-space`: run; ` main io{}`; no stdout; exit 0.
- `lex/v6-first-error-only`: compile-error; `main  io{put;1}`; E0001 at bytes 12 to 13, no fix.
- `lex/v6-err-only-lf`: compile-error; source LF only; E0302 (no main function); span per the E0302 rule (see Open questions).
- `kernel/cli-newline-only` (RFC 0109): the same as `lex/v6-err-only-lf`.

Unchanged, still E0002 with the same record: `lex/v6-fmt-missing-space` (bytes 13 to 13, fix ` `) and `lex/v6-err-ident-digit-start` (bytes 13 to 13, fix ` `).

New tests:

- `lex/v9-gap-mixed`: run; `main io {` LF `  put 1 }`; stdout `1` LF; exit 0.
- `lex/v9-gap-word-lf`: run; `main io{put 1` LF `put 2}`; stdout `1` LF `2` LF; exit 0.
- `lex/v9-gap-tab`: compile-error; `main` TAB `io{}` (source escape `\x09`); E0001 at bytes 4 to 5, no fix.

Every program above is in the test's own source. The coverage script finds no new grammar production.

## Open questions

- The span of E0302 for a file with no tokens. The rules for E0302 do not name one; the implementing PR takes it from the E0302 entry.
