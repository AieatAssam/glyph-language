# Grammar

Normative. `"x"` is a keyword or punctuation token. `IDENT`, `INT`, `TEXT` and `EOF` are token kinds. `[ a ]` is zero or one, `{ a }` is zero or more, `|` separates alternatives. `"Int"` and `"Bool"` mean an `IDENT` token with that text. A program is one `program`.

```
program  = { item } EOF
item     = decl | tdecl
tdecl    = "type" IDENT "{" alt { "|" alt } "}"
alt      = IDENT [ "(" fty { "," fty } ")" ]
fty      = "Int" | "Bool"
decl     = IDENT [ "(" param { "," param } ")" ] [ rtype ] [ "io" ] block { "example" expr }
param    = IDENT ptype
ptype    = "Int" | "Bool" | "[" "Int" "]" | IDENT
rtype    = "Int" | "Bool" | "[" "Int" "]" | IDENT
block    = "{" { stmt } [ "return" [ expr ] ] "}"
stmt     = "let" IDENT "=" expr
         | "var" IDENT "=" expr
         | IDENT "=" expr
         | IDENT "[" expr "]" "=" expr
         | IDENT "(" [ args ] ")"
         | "print" expr
         | "if" expr block [ "else" block ]
         | "while" expr block
         | matchst
matchst  = "match" expr "{" arm { arm } "}"
arm      = IDENT [ "(" IDENT { "," IDENT } ")" ] block
args     = expr { "," expr }
expr     = and_expr { "or" and_expr }
and_expr = cmp_expr { "and" cmp_expr }
cmp_expr = add_expr [ cmp_op add_expr ]
cmp_op   = "==" | "!=" | "<" | "<=" | ">" | ">="
add_expr = mul_expr { ( "+" | "-" ) mul_expr }
mul_expr = unary { ( "*" | "/" | "%" ) unary }
unary    = ( "-" | "not" ) unary | primary
primary  = INT | TEXT | "true" | "false" | IDENT [ "(" [ args ] ")" | "[" expr "]" ] | "(" expr ")"
```

The grammar needs one token of lookahead. No statement starts with `(`, a unary operator or a binary operator, and no expression continues with a statement's first token (a name, `let`, `var`, `print`, `if`, `while` or `match`). So statements and declarations follow one another with no separator. `return` ends a block: it is the last item, so no statement can follow it. After a name, the next token tells the forms apart: `(` a call, `[` an index or an element write, `=` an assignment.

Syntax rules. Each names the token that carries E0100 or E0003.

G1. Statements and declarations have no separator. The parser never sees a gap: lexical rule 4 checks gaps first.

G2. `return` ends its block. After `return [expr]`, any token other than `}` is E0100 at that token. So `{return print 1}` is E0100 at `print`, and `{return x=1}` is E0100 at `=`.

G3. A keyword where the grammar needs an `IDENT` is E0003 at the keyword. An `IDENT` is needed for a declaration name, a parameter name, the name after `let` or `var`, a type name, a tag, and a binder. Any other keyword the grammar does not accept at a position is E0100 at it. At the start of a statement, a keyword other than `let`, `var`, `print`, `if`, `while`, `return` or `match` is E0100.

G4. `ptype` and `rtype` are `Int`, `Bool`, `[Int]` or an `IDENT`. Any other token in those positions is E0100 at it; in particular a `[` not followed by `Int` and `]` is E0100 at the token that is wrong (RFC 0115 T1). An `IDENT` there that is neither `Text` (`kernel.md` X2) nor a declared type name is E0301 at it (`records.md` D4), so `f(t Foo)io{}` is E0301 at `Foo`, and `f(t Text)io{}` is valid. A field type (`fty`) is `Int` or `Bool`; any other token there is E0100 at it (`records.md` D4).

G5. `example` is accepted only directly after a declaration's block, or after another `example` of the same declaration. Any other `example` is E0100 at it.

G6. Comparisons do not chain. After one `cmp_expr`, a second comparison operator is E0100 at it. So `1<2<3` is E0100 at the second `<`.

G7. `else` is followed by a block. `else if` is E0100 at `if`.

G8. `if`, `while`, `return`, `let`, `var`, `print`, `example`, `io`, `fail` and `match` are not expressions. In an expression position each is E0100 at the keyword.

G9. A parameter list is not empty. `f()Int{}` is E0100 at `)`. A declaration with no parameters has no parentheses, so its name is followed by its result type, `io` or `{`.

G10. The marks come in this order: result type, then `io`. `f io Int{}` is E0100 at `Int`, and `main fail{}` is E0100 at `fail`.

G11. A binding has no type annotation. `let a Int=1` is E0100 at `Int`.

G12. `fn` is an identifier, so `fn main io{}` declares `fn` with result type `main`, which is E0301 at `main` (`records.md` D4). A declaration name must be followed by `(`, a type, `io` or `{`.

G13. At end of file, if the grammar needs more tokens, the error is E0100 at `EOF`.

G14. An index is a name followed by `[`. A `[` after any other primary, such as `1[0]`, is E0100 at the `[` (RFC 0115 A4, `kernel.md`).
