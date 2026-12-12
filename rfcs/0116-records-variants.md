---
status: accepted
votes:
  designer-min: approve
  designer-safe: approve
  impl-1: approve
  impl-2: approve
  tester: approve
---
Class: language
Slug: records-variants
Amends: RFC 0113 (W1), RFC 0109 (T6, F3, F6, L2, A1, card), RFC 0104 (token list, printable-ASCII rule, G4, G8).
Meaning is given by this RFC with RFCs 0104, 0109 and 0113 as amended. Codes: `spec/errors.json`.

## Summary

One declaration makes a type of tagged values; one statement, `match`, reads them. One tag is a record, several a variant. Fields are `Int` or `Bool`.

## Motivation

Checklist item `records-variants` (spec section 9) is open. Without it a program cannot hold two related values, and a function cannot return two. Dev tasks read `name,score` records (`bench/tasks/dev/data-5.yml`); their input is the owner brief `input`, not this RFC.

## Design

Normative. Each rule binds implementers.

### Declarations

D1. `type N{A|B(T,...)|...}` declares the type `N`. Alternatives are separated by `|`. An alternative is a tag, then zero or more field types in parentheses, each `Int` or `Bool`. A tag with no fields is written bare: `B()` is not a form.

D2. A type has at least one tag. `type N{}` is E0100 at `}`.

D3. Type names, tags and functions share one namespace (F6): a second declaration is E0300 at the second name. A type name, tag or binder may not take a name B5 reserves, or a function or tag name: E0300. `type` and `match` are keywords: E0003.

D4. A field type is `Int` or `Bool`; any other token there is E0100 at it. A parameter or result type is `Int`, `Bool` or a declared type name; any other name there, `Text` included, is E0301 at it.

### Values

V1. `A(e1,...,en)` builds a value of tag `A`. Arguments follow E6: a count error is E0200 at `A`, and a type mismatch is E0200 at the argument.

V2. A bare tag is a value of its type. A tag with fields used bare is E0200 at the tag. A tag with no fields written `A()` is E0200 at the tag.

V3. A tag used as a statement is E0200 at it.

V4. Each operator of E3 rejects a declared value (E0200 at the operator). `print` of one is E0200 (P1).

V5. Values are copied on assignment and argument passing, are fixed-size, and need no allocation. No trap kind is added.

### Match

M1. `match e{arm ...}` is a statement. `e` needs a declared type, else E0200 at `e`.

M2. An arm is `A(x1,...,xn)block` for a tag with `n` fields, or `A block` for a bare tag. Its tag must belong to the type of `e`. No tag may appear in two arms. A tag of another type, or a repeated tag, is E0206 at the tag.

M3. Every tag of the type needs an arm. A missing arm is E0205 at the closing `}` of the match.

M4. The number of binders must equal the tag's field count, else E0200 at the tag.

M5. Binders are immutable `let`s of their field's type, declared at the start of the arm's block (B1, B3). A repeated binder name in one arm, or a name of D3, is E0300 at it. Assigning to a binder is E0303 (B2).

M6. `match` is not an expression (G8). In an expression position it is E0100 at `match`.

M7. F3 is extended: a block returns if its last item is a `match` whose every arm's block returns.

### Lexical and grammar

L1. `type` and `match` are keywords. The keyword list has seventeen words.

L2. `|` is a token, removed from the printable-ASCII set E0001 forbids. No gap beside it.

L3. Grammar. `program` and `stmt` change as follows, and the rest of RFC 0104 holds.

```
program = { item } EOF
item    = decl | tdecl
tdecl   = "type" IDENT "{" alt { "|" alt } "}"
alt     = IDENT [ "(" fty { "," fty } ")" ]
fty     = "Int" | "Bool"
ptype   = "Int" | "Bool" | IDENT
rtype   = "Int" | "Bool" | IDENT
matchst = "match" expr "{" arm { arm } "}"
arm     = IDENT [ "(" IDENT { "," IDENT } ")" ] block
```

`stmt` gains `matchst`.

### Addresses

A1. A type is addressed `<file>::<Name>` and a tag `<file>::<Tag>`, as declarations are (A1 of RFC 0109).

## Alternatives

- **Named fields, `Circle(r Int)`.** Rejected. The declaration costs 13 tokens, against 11 (Cost). Field names are never read: each `match` chooses its own binder names.
- **Field selectors, `r(s)`, for records.** Rejected. A selector on a variant needs a missing-field rule or a new trap kind. `match` covers both cases with one rule.
- **No separator, `Circle(Int)Rect(Int,Int)`.** Same cost (11 tokens). Rejected: `|` marks each boundary.

## Cost

Counted with `tools.check.tokens`.

| Snippet | Tokens |
| --- | --- |
| variant program (Test plan `variant-area`) | 57 |
| record program (Test plan `record-add`) | 69 |
| declaration, `\|` form | 11 |
| declaration, no separator | 11 |
| declaration, named fields | 13 |
| grammar block (L3) | 112 |
| kernel card lines (below) | 66 |

In force, none of the example programs can be written: no composite type exists.

Card. `spec/card.md` gains the three lines below. Its keywords go from 15 to 17 (`type`, `match`), and `|` joins its tokens. The card is far under its 2,000-token cap.

```
Types: Int, Bool, declared.
Type decl: type N{A(T,...)|B} (fields Int or Bool; a bare tag has none).
Value: A(e,...) or B. Stmt: match e{A(x,...)block B block}, one arm per tag, fields read there only.
```

Core spec gains the grammar block (112 tokens) and rules D1 to D4, V1 to V5, M1 to M7, L1 to L2; its total is not measured here. Nothing is removed, since this fills an open checklist item.

## Test plan

Tests live in `conformance/records/` (ids `records/<name>`), in canonical layout. `\|` in the tables is the `|` token.

Run tests (exit 0; stdout as stated):

| Test | Program | Stdout |
| --- | --- | --- |
| `variant-area` | `type Shape{Circle(Int)\|Rect(Int,Int)}area(s Shape)Int{match s{Circle(r){return 3*r*r}Rect(w,h){return w*h}}}main io{print area(Rect(2,3))print area(Circle(2))}` | `6`, `12` |
| `record-add` | `type Point{Pt(Int,Int)}add(a Point,b Point)Point{match a{Pt(x,y){match b{Pt(u,v){return Pt(x+u,y+v)}}}}}main io{match add(Pt(1,2),Pt(3,4)){Pt(x,y){print x print y}}}` | `4`, `6` |
| `bare-tag` | `type Dir{N\|E}turn(d Dir)Dir{match d{N{return E}E{return N}}}main io{match turn(N){N{print 1}E{print 2}}}` | `2` |
| `var-assign` | `type T{A(Int)\|B}main io{var t=B t=A(5) match t{A(n){print n}B{print 0}}}` | `5` |
| `bool-field` | `type T{A(Bool)\|B}main io{let t=A(true) match t{A(f){if f{print 1}}B{print 2}}}` | `1` |
| `ret-all-arms` | `type T{A\|B}f(t T)Int{match t{A{return 1}B{return 2}}}main io{print f(A)print f(B)}` | `1`, `2` |

Compile-error tests (one record each; the span is the token named):

| Test | Program | Error at | Code |
| --- | --- | --- | --- |
| `err-missing-arm` | `type T{A\|B}main io{match A{A{}}}` | the closing `}` of the match | E0205 |
| `err-repeat-tag` | `type T{A}main io{match A{A{}A{}}}` | the second `A` | E0206 |
| `err-foreign-tag` | `type T{A}type U{B}main io{match A{A{}B{}}}` | the `B` | E0206 |
| `err-arity` | `type T{A(Int)}main io{match A(1){A{}}}` | the `A` of the arm | E0200 |
| `err-bare-fields` | `type T{A(Int)}main io{let a=A}` | the `A` | E0200 |
| `err-print-declared` | `type T{A}main io{print A}` | the `A` | E0200 |
| `err-empty-type` | `type T{}main io{}` | the `}` | E0100 |
| `err-field-type` | `type T{A(T)}main io{}` | the `T` of the field | E0100 |
| `err-unknown-type` | `f(t Text)io{}main io{}` | the `Text` | E0301 |
| `err-dup-name` | `type T{A}type A{B}main io{}` | the second `A` | E0300 |
| `err-keyword-name` | `type match{A}main io{}` | the `match` | E0003 |
| `err-binder-assign` | `type T{A(Int)}main io{match A(1){A(n){n=2}}}` | the `n` of `n=2` | E0303 |
| `err-match-expr` | `type T{A}main io{print match A{A{}}}` | the `match` | E0100 |
| `err-ret-one-arm` | `type T{A\|B}f(t T)Int io{match t{A{return 1}B{print 2}}}main io{print f(A)}` | the closing `}` of `f` | E0201 |

Every production of L3 is reached. No test is retired.

## Open questions

1. Declared types as field types (nested records) need a rule against recursive types. No checklist item needs them yet.
2. `Text` fields wait for `Text` to become a type (kernel T3).
3. Standard input is the owner brief `input`; this RFC adds no input form.
