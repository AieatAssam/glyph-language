# Records and variants

Normative. Covers the declared types of RFC 0116. Syntax is `grammar.md`, and the keywords and `|` are `lexical.md` rules 7, 10 and 11. Where this file says "as amended", the rule is the one of the named RFC with the change in this file applied.

## Declarations

D1. `type N{A|B(T,...)|...}` declares the type `N`. Alternatives are separated by `|`. An alternative is a tag, then zero or more field types in parentheses, each `Int` or `Bool`. A tag with no fields is written bare: `B`. `B()` in a declaration is E0100 at `)`.

D2. A type has at least one tag. `type N{}` is E0100 at `}`.

D3. Function names, type names and tags share one namespace (RFC 0109 F6): a second declaration of a name is E0300 at the second name. A type name or tag may not take a name that RFC 0109 B5 reserves: E0300 at it. A binder may not take a function, type or tag name, or a name that B5 reserves: E0300 at it (M5). `type` and `match` are keywords: E0003 where an identifier is required (G3).

D4. A field type is `Int` or `Bool`. Any other token there is E0100 at it (G4). A parameter or result type is `Int`, `Bool`, `Byte` (RFC 0124 Y2), `Text` (RFC 0128 T3) or the name of a declared type. Any other name there is E0301 at it (RFC 0109 T6, as amended by RFC 0124 Y2).

## Values

V1. `A(e1,...,en)` builds a value of tag `A`. The arguments follow RFC 0109 E6: a count error is E0200 at `A`, and an argument of the wrong type is E0200 at that argument.

V2. A bare tag is a value of its type. A tag with fields used bare is E0200 at the tag. `A()` in an expression, for a tag with no fields, is E0200 at the tag.

V3. A tag used as a statement is E0200 at it.

V4. Each operator of RFC 0109 E3 rejects a declared value: E0200 at the operator. `print` of a declared value is E0200 at the argument (P1).

V5. A value is copied on assignment and on argument passing. It has a fixed size and needs no allocation. No trap kind is added.

## Match

M1. `match e{arm ...}` is a statement. `e` needs a declared type, else E0200 at `e`.

M2. An arm is `A(x1,...,xn)block` for a tag with `n` fields, or `A block` for a bare tag. Its tag belongs to the type of `e`, and no tag appears in two arms. A tag of another type, or a tag repeated in the same match, is E0206 at the tag.

M3. Every tag of the type needs an arm. A missing arm is E0205 at the closing `}` of the match. A match with no arm is E0100 at `}` (`grammar.md`, `matchst`).

M4. The number of binders is the tag's field count, else E0200 at the tag.

M5. Binders are immutable `let`s of their field's type, declared at the start of the arm's block (RFC 0109 B1, B3). A binder repeated in one arm, or a name D3 forbids, is E0300 at it. Assigning to a binder is E0303 (RFC 0109 B2).

M6. `match` is not an expression (G8). In an expression position it is E0100 at `match`.

M7. A block returns if its last item is a `match` whose every arm's block returns (RFC 0109 F3, as amended). A function with a result that does not return is E0201, as F3 gives.

## Lexical, statements and addresses

L1. `type` and `match` are keywords. The keyword list has seventeen words (`lexical.md` rule 7; RFC 0113 W1, as amended).

L2. `|` is a token (`lexical.md` rule 10). It is not in the printable-ASCII set that E0001 forbids (rule 11). A gap beside it is accepted, as beside any punctuation (`lexical.md` rule 4).

S1. A statement starts with `let`, `var`, `print`, `if`, `while`, `match` or a name, never with an operator, `(` or a literal (RFC 0109 L2, as amended).

A1. A type is addressed `<file>::<Name>` and a tag `<file>::<Tag>`, as declarations are (RFC 0109 A1, as amended).
