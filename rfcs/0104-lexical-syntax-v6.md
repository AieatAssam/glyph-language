---
status: accepted
votes:
  designer-min: approve
  designer-safe: approve
  impl-1: approve
  tester: approve
  user-1: approve
  user-2: approve
---
# RFC draft: Lexical structure and core syntax

Class: language
Slug: lexical-syntax-v6
Replaces RFC 0048 for tokens and syntax. Amends RFC 0004 (`diag/fix-present`, `diag/record-shape` expectations), RFC 0014 (rules 3, 5, 7, 8, 13 to 15, as restated here) and RFC 0050 (`diag/record-shape`). Meaning of forms: `kernel-v46` (RFC 0105). Records: `spec/core/diagnostic.md`. Codes: `spec/errors.json`.

## Summary

Defines how a Glyph source file becomes tokens and how tokens form a program. One canonical layout, checked by the lexer. No `;`, no comments, no `fn`, no `:`. `put x` takes no parentheses. A parameter is `n Int`, a result follows `)` as `)Int`, and a declaration with no parameters has no parentheses. `ret` ends its block. `fail` is a keyword mark. A raw LF inside a text literal is content.

## Motivation

RFC 0048 left layout, separators and two parameter spellings open. Each costs tokens and each is a place for a model to err. The owner measured the base program at 94 tokens (RFC 0102). Dropping `;` gives 90; `put x` gives 88. Not re-measured here.

## Design

Normative. "Must" and "is" bind. A *character* is a Unicode scalar value. A *byte* is 8 bits. A *word character* is an ASCII letter, an ASCII digit or `_`. A *word token* ends in a word character.

### Lexical rules

1. Source must be valid UTF-8; invalid UTF-8 is E0001 at the first bad byte. U+FEFF is E0001 wherever it appears.
2. U+0000 to U+001F and U+007F are E0001 wherever they appear, except LF (U+000A), which rules 3, 4 and 9 govern. This includes TAB and CR.
3. LF is not a token. Outside text it lies in a gap (rule 4). Inside text it is content (rule 9).
4. A *gap* is the text between adjacent tokens outside text literals, including before the first and after the last token. The *canonical gap* is one space (U+0020) if the token before and the token after are both word tokens, else nothing. Before the first and after the last token it is nothing. Check each gap in order:
   (a) a control character in it is E0001 at the first one;
   (b) otherwise a gap that is not canonical is E0002, span = the gap (zero-length where a space is missing between word tokens), fix = the canonical gap.
   A canonical program is one line, with no indentation, no trailing LF and no other whitespace. Examples: `ret n` (one space); `if n<2{` (none); `put (1)` is E0002 at the space; `main io{` LF `put 1}` is E0002 at the LF.
5. There are no comments. `/` is always division. `//` is two `/` tokens; the parser rejects the second (E0100).
6. An identifier is one ASCII letter or `_`, then zero or more ASCII letters, digits or `_`. Case-sensitive. A non-ASCII character outside text is E0001 at that character. `Int`, `Bool`, `fn`, `print`, `while`, `return` and `example` are identifiers.
7. Exactly fifteen keywords, all lowercase: `let var if else wh ret true false and or not ex io put fail`. Each lexes as its own kind. No other word is reserved.
8. An integer literal is `0`, or a digit 1 to 9 then zero or more digits. No sign, no underscore. A leading zero (`007`, `00`) is E0006 at the literal. Its fix replaces the literal with its digits without leading zeros, keeping one digit: `007` becomes `7`, `00` becomes `0`. A value above 9223372036854775807 is E0500, reported by the checker, measured before unary `-`.
9. A text literal starts at `"` and ends at the next `"`. Between them: any valid UTF-8 character except `"`, `\` and characters rule 2 forbids; a raw LF is allowed. Escapes: `\"` and `\\` only. Any other `\` sequence is E0005 at the backslash and the next character. If the file ends before the closing quote, E0005 spans the opening quote to end of file. The value is the UTF-8 bytes after escapes; raw LF is 0x0A.
10. Exactly seventeen punctuation tokens: `( ) { } , = == != < <= > >= + - * / %`. The lexer takes the longest listed token at the current character, reading at most one character ahead. `=>` is `=` then `>`; `->` is `-` then `>`.
11. Every other printable ASCII character is E0001 at that character, including `:` `;` `[` `]` `.` `#` `'` `?` `@` `$` `^` `&` `|` `~` `` ` `` and `!` not followed by `=`, and `\` outside text.
12. Token kinds: one per keyword, one per punctuation token, and `IDENT`, `INT`, `TEXT`, `EOF`.
13. The lexer stops at its first lexical error (E0001, E0002, E0005, E0006), emits no tokens after it, and the parser is not run. That record is the file's only output.

### Grammar

Normative. `"x"` is a keyword or punctuation token. `IDENT`, `INT`, `TEXT` and `EOF` are token kinds. `[ a ]` is zero or one, `{ a }` zero or more. `"Int"` and `"Bool"` mean an `IDENT` with that text.

```
program  = { decl } EOF
decl     = IDENT [ "(" param { "," param } ")" ] [ rtype ] [ "io" ] [ "fail" ] block { "ex" expr }
param    = IDENT ptype
ptype    = "Int" | "Bool"
rtype    = "Int" | "Bool"
block    = "{" { stmt } [ "ret" [ expr ] ] "}"
stmt     = "let" IDENT "=" expr | "var" IDENT "=" expr | IDENT "=" expr
         | IDENT "(" [ args ] ")" | "put" expr
         | "if" expr block [ "else" block ] | "wh" expr block
args     = expr { "," expr }
expr     = and_expr { "or" and_expr }
and_expr = cmp_expr { "and" cmp_expr }
cmp_expr = add_expr [ cmp_op add_expr ]
cmp_op   = "==" | "!=" | "<" | "<=" | ">" | ">="
add_expr = mul_expr { ( "+" | "-" ) mul_expr }
mul_expr = unary { ( "*" | "/" | "%" ) unary }
unary    = ( "-" | "not" ) unary | primary
primary  = INT | TEXT | "true" | "false" | IDENT [ "(" [ args ] ")" ] | "(" expr ")"
```

One token of lookahead suffices. `put` takes any `expr`, so `put(1)` parses as `put` of the group `(1)`, and `put 1` is the same statement. Both are accepted.

Syntax rules. Each names the token that carries E0100 or E0003. Spans are of that token.

- G1. Statements and declarations have no separator. The parser never sees a gap; rule 4 is checked first.
- G2. `ret` ends its block. After `ret [expr]`, any token except `}` is E0100. `{ret put 1}` is E0100 at `put`.
- G3. A keyword where an `IDENT` is required (declaration name, parameter name, name after `let` or `var`) is E0003. Any other misplaced keyword is E0100.
- G4. `ptype` and `rtype` are `Int` or `Bool` only. Any other token there is E0100. `f(t Text)io{}` is E0100 at `Text`.
- G5. `ex` is accepted only after a declaration's block or after another `ex` of that declaration. Otherwise E0100.
- G6. Comparisons do not chain. A second `cmp_op` is E0100. `1<2<3` is E0100 at the second `<`.
- G7. `else` is followed by a block. `else if` is E0100 at `if`.
- G8. `if`, `wh`, `ret`, `let`, `var`, `put`, `ex`, `io`, `fail` are not expressions. In an expression position each is E0100.
- G9. A parameter list is not empty: `f()Int{}` is E0100 at `)`. A declaration without parameters is followed by its result type, `io`, `fail` or `{`.
- G10. Marks come in this order: result type, `io`, `fail`. `f io Int{}` is E0100 at `Int`; `f fail io{}` is E0100 at `io`.
- G11. A binding has no type. `let a Int=1` is E0100 at `Int`.
- G12. `fn` is an identifier. `fn main io{}` is E0100 at `main`.
- G13. A statement starts with `let`, `var`, `put`, `if`, `wh`, `ret` or `IDENT`. Any other token there is E0100. `main io{1+2}` is E0100 at `1`.
- G14. At end of file, where more tokens are needed, E0100 at `EOF`. The EOF span is zero-length at the end of the file.

### Diagnostics

| Code | Block | Meaning | Span | Fix | Rules |
| --- | --- | --- | --- | --- | --- |
| E0001 | lexical | Invalid byte or character | The character | none | 1, 2, 4a, 6, 11 |
| E0002 | lexical | Non-canonical layout | The gap; zero-length where a space is missing | Canonical gap | 3, 4b |
| E0003 | lexical | Keyword where an `IDENT` is required; reported by the parser | The keyword | none | 7, G3 |
| E0005 | lexical | Malformed text literal | Rule 9 | none | 9 |
| E0006 | lexical | Integer literal with a leading zero | The literal | Digits without leading zeros | 8 |
| E0100 | syntax | Unexpected token | The token; `EOF` at end of file | none | 5, 10, G1 to G14 |
| E0500 | limits | Integer literal above 9223372036854775807; reported by the checker | The literal | none | 8 |

E0002 and E0003 are not yet in `spec/errors.json`. The PR that first emits each adds it there.

Expected results. These replace the expectations named in the Amends line. `007` gives E0006 at bytes 0 to 3 with fix `{"span":{"start":0,"end":3},"replacement":"7"}`. `let let=1` gives E0003 at bytes 0 to 3, the first `let`.

## Alternatives

- `;` between statements (RFC 0048): rejected. It costs a token per boundary. G2 resolves the one ambiguity it solved.
- `fn` at top level: rejected. Every top-level item is a declaration, so `fn` adds a token and no information.
- `n:Int` and `):Int` (RFC 0048, RFC 0103): rejected. Each costs one token more. See Cost.
- `main()` for no parameters (RFC 0103): rejected. Empty parentheses carry nothing, and G9 makes them an error.
- Two-line programs (RFC 0103): rejected. Rule 4 gives one canonical layout.
- `put(e)` as the only form: rejected. It costs two tokens per call.
- Free layout: rejected. Same tokens with different layout would be two spellings.
- Non-canonical layout as E0100: rejected. The tokens are valid, so E0100 points at a valid token. E0002 with a fix gives the exact edit.
- Raw LF rejected in text, with a `\n` escape: rejected. The escape costs one token more, and a raw LF inside text is content.
- Comments or notes: rejected. The compiler ignores them and no program needs one.
- `fail` as an identifier after parameters: rejected. It is a name everywhere except one position, and the keyword costs one token.
- Leading zero as E0001: rejected. `007` is made of valid characters; E0006 is the code RFC 0014 rule 8 gives.

## Cost

Counted with `sbx python3 -m tools.check.tokens` on scratch files:

| Snippet | RFC 0103 form | This RFC |
| --- | --- | --- |
| fib with `fail`, and `main` | 45 | 41 |
| kernel sample | 51 | 47 |
| parameter | `n:Int` 3 | `n Int` 2 |
| parameter list and result | `(n:Int):Int` 7 | `(n Int)Int` 5 |

Counter facts: `wh`, `ret`, `ex`, `put`, `fail` and `true` cost 1; `false` costs 2; `while`, `return`, `example` and `print` cost 2. Each punctuation character costs 1, so `==`, `!=`, `<=` and `>=` cost 2. Layout is not counted.

Removed relative to RFC 0048: `;`, `fn` as keyword, `:`, `//` comments, the `\n` escape, `()` on no-parameter declarations, and annotations on `let` and `var`. Added: `put` and `fail` keywords, rule 4, E0002, E0003, G2 to G14.

Spec card: the lexical section adds about 224 tokens (measured), against the 2,000 cap.

## Test plan

Conformance tests live in `conformance/lex/` (ids `lex/<name>`) and `conformance/parse/`. A run test states stdout and exit status. A compile-error test holds one program with one error and states the expected record; the runner compares `code`, `span` and `fix` (RFC 0004 section 7). Byte offsets count from the first byte of the program; "a to b" is start a, end b, exclusive. A program that calls a function declared in the file carries `fail` on its caller.

Run tests (exit 0):

| Test | Program | Output |
| --- | --- | --- |
| `v6-min` | `main io{}` | none |
| `v6-put` | `main io{put 1 put 2}` | `1`, `2` |
| `v6-ret-last` | `f(n Int)Int fail{ret n+1}main io fail{put f(1)}` | `2` |
| `v6-ret-bare` | `g(n Int)io{if n==0{ret}put n}main io fail{g(0)g(1)}` | `1` |
| `v6-if-else` | `main io{if false{put 1}else{put 2}}` | `2` |
| `v6-wh` | `main io fail{var i=0 wh i<2{i=i+1}put i}` | `2` |
| `v6-params` | `two(a Int,b Int)io{put a put b}main io fail{two(1,2)}` | `1`, `2` |
| `v6-rtype-ex` | `h Int{ret 1}ex h()==1 main io fail{put h()}` | `1` |
| `v6-unary` | `main io fail{put-((4))}` | `-4` |
| `v6-logic` | `main io{if not false and true or false{put 1}}` | `1` |
| `v6-cmp-all` | `main io{if 1<=1 and 2>=2 and 1!=2 and 1==1 and 2>1 and 1<2{put 1}}` | `1` |
| `v6-text` | `main io{put"x"}` | `x` |
| `v6-text-lf` | `main io{put"a` LF `b"}` | `a` LF `b` |
| `v6-text-escape` | `main io{put"a\"b\\c"}` | `a"b\c` |
| `v6-fail-mark` | `main io fail{put 1+1}` | `2` |

Compile-error tests (one record each; fix `none` unless stated):

| Test | Program | Record | Code |
| --- | --- | --- | --- |
| `v6-err-cr` | `main io{` CR `put 1}` | 8 to 9 | E0001 |
| `v6-err-semi` | `main io{put 1;put 2}` | 13 to 14 | E0001 |
| `v6-err-colon` | `main io{let a:Int=1}` | 13 to 14 | E0001 |
| `v6-err-comment` | `main io{put 1//2}` | 14 to 15 | E0100 |
| `v6-fmt-two-spaces` | `main io{put  1}` | 11 to 13, fix ` ` | E0002 |
| `v6-fmt-missing-space` | `main io{put 1put 2}` | 13 to 13, fix ` ` | E0002 |
| `v6-fmt-space-punct` | `main io{put (1)}` | 11 to 12, fix empty | E0002 |
| `v6-fmt-newline` | `main io{` LF `put 1}` | 8 to 9, fix empty | E0002 |
| `v6-fmt-trailing-lf` | `main io{}` LF | 9 to 10, fix empty | E0002 |
| `v6-fmt-leading-space` | ` main io{}` | 0 to 1, fix empty | E0002 |
| `v6-err-zero-fix` | `main io{put 007}` | 12 to 15, fix `"7"` | E0006 |
| `v6-err-zero-00` | `main io{put 00}` | 12 to 14, fix `"0"` | E0006 |
| `v6-err-int-big` | `main io{put 9223372036854775808}` | 12 to 31 | E0500 |
| `v6-err-escape` | `main io{put"\n"}` | 12 to 14 | E0005 |
| `v6-err-unterminated` | `main io{put"ab` (file ends) | 11 to 14 | E0005 |
| `v6-err-keyword-let` | `let let=1` | 0 to 3 | E0003 |
| `v6-err-keyword-let-block` | `main io{let let=1}` | 12 to 15 | E0003 |
| `v6-err-keyword-io-name` | `io io{}` | 0 to 2 | E0003 |
| `v6-err-keyword-fail-name` | `fail io{}` | 0 to 4 | E0003 |
| `v6-err-keyword-param` | `f(ret Int)io{}` | 2 to 5 | E0003 |
| `v6-err-ptype` | `f(t Text)io{}` | 4 to 8 | E0100 |
| `v6-err-empty-params` | `f()Int{}` | 2 to 3 | E0100 |
| `v6-err-result-order` | `f io Int{}` | 5 to 8 | E0100 |
| `v6-err-fail-order` | `f fail io{}` | 7 to 9 | E0100 |
| `v6-err-let-type` | `main io{let a Int=1}` | 14 to 17 | E0100 |
| `v6-err-fn-old` | `fn main io{}` | 3 to 7 | E0100 |
| `v6-err-ret-mid` | `main io{ret put 1}` | 12 to 15 | E0100 |
| `v6-err-expr-stmt` | `main io{1+2}` | 8 to 9 | E0100 |
| `v6-err-ex-block` | `main io{ex 1}` | 8 to 10 | E0100 |
| `v6-err-cmp-chain` | `main io{put 1<2<3}` | 15 to 16 | E0100 |
| `v6-err-else-if` | `main io{if true{}else if true{}}` | 22 to 24 | E0100 |
| `v6-err-if-expr` | `main io{let x=if true{}}` | 14 to 16 | E0100 |
| `v6-err-eof` | `main io{put 1` (file ends) | 13 to 13 | E0100 |

Format test `lex/v6-fmt-canon` (kind `fmt`): `fib(n Int)Int fail{if n<2{ret n}ret fib(n-1)+fib(n-2)}main io fail{put fib(10)}`; the formatter prints it unchanged.

Retained tests, names and results unchanged: `lex/ident-run`, `lex/int-run`, `lex/ident-keyword`, `lex/ident-ascii`, `lex/ident-io`, `lex/bad-utf8`, `lex/bom`, `lex/cr-alone`, `lex/tab`, `lex/punct-bracket`, `lex/bang-alone`, `lex/int-too-big`, `lex/kw-<word>` for `let var if else true false and or not io`, plus `lex/kw-fail`.

Every grammar production is reached by a `v6-` test, except `ptype` and `rtype`, which are reached by `v6-err-ptype` and `v6-params`.

Retired by this RFC (agents may not edit them; they fail under this RFC): `lex/v4-lf-only` (LF is E0002), `lex/punct-semicolon`, `lex/comment-line`, `lex/kw-fn`, `lex/kw-while`, `lex/kw-return`, `lex/kw-example`, `lex/text-escape` (`\n` removed), `lex/text-unterminated` (span runs to end of file), `lex/int-leading-zero` (no fix in its record), `lex/newline-in-group`, `lex/newline-blank`, `lex/ws-crlf` (CR is E0001). `kernel/print-one` is not changed here; its retirement follows `kernel-v46`.

## Open questions

1. `false` costs 2 tokens and `true` costs 1. A shorter form needs a counter measurement and its own RFC.
2. E0003 sits in the lexical range (E0001 to E0099) but the parser reports it. Moving it needs a new code, chosen before any PR emits it.
