# Glyph

Source: *.gl, compiler glyphc

# Card: diagnostics

Diagnostic: one line on stderr, compact JSON: `{"code":"E0006","span":{"start":12,"end":15}}`. `code` is `E` + 4 digits. `span` is byte offsets into the file named on the command line, end exclusive. Optional `"fix":{"span":{"start":N,"end":N},"replacement":S}` when one edit repairs the code. No other key.

Meaning of a code: `glyphc explain E0006` prints its catalogue entry. Nothing else on stderr says what a code means.

No errors: no diagnostic lines, exit 0. Trap: exit 1 and `trap: <kind>` on stderr, no code.

Codes: E0001-E0099 lexical, E0100-E0199 syntax, E0200-E0299 types, E0300-E0399 names, E0400-E0499 effects, E0500-E0599 limits. Codes live in spec/errors.json and are never reused.

# Card: lexical

Source: UTF-8, no BOM. TAB, CR and other control characters: E0001. LF outside text: E0002.

Word: ASCII letter or `_`, then letters, digits, `_`. Case-sensitive. Keywords (15): let var if else wh ret true false and or not ex io put fail. Other words are identifiers: fn while return example print Int Bool.

Tokens: `( ) { } , = == != < <= > >= + - * / %`, INT, TEXT, IDENT, EOF.

INT: `0`, or 1-9 then digits. Max 9223372036854775807 (checker: E0500). Leading zero: E0006, fix drops zeros.

TEXT: `"..."`. Raw LF allowed. Escapes `\"` and `\\` only; other `\`: E0005. Unclosed at end of file: E0005.

No comments: `//` is two `/`. Other printable ASCII (`: ; [ ] . # ' ? @ $ ^ & | ~`, backquote, backslash outside text, and `!` not before `=`): E0001.

Layout: between two tokens, one space if both touch a word character, else nothing. No leading or trailing whitespace. Any other gap: E0002, fix gives the canonical gap. Lexer stops at the first lexical error.
