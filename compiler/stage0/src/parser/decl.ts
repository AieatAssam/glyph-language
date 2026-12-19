// Declarations (RFC 0104 grammar: decl, param, ptype, rtype, block; G2, G4, G5, G9, G10, G12, G13;
// RFC 0109 L1, L3 and F1: no `fail` mark). parseDecl reads one declaration that starts at
// tokens[at]. Its block is read by parseBlock in stmt.ts, and each expression is handed to the
// ExprParser that the caller passes in. The tree is the one in ast.ts.
//
//   decl = IDENT [ "(" param { "," param } ")" ] [ rtype ] [ "io" ] block { "example" expr }
//
// The marks come in that order (G10): result type, then io. Any other token where the block is
// expected, such as `fail`, is E0100 at that token.
//
// RFC 0116 adds the type declaration (L3 tdecl, alt, fty; D1 to D4). parseTypeDecl reads one
// `type NAME{alt|alt}`. ptype and rtype are now `Int`, `Bool` or any IDENT (L3): whether a name
// is a declared type is the checker's job (D4, E0301), so the parser takes any IDENT there.
import { Kind, type Token } from '../lexer/token.ts';
import type { Alt, ArrayType, Decl, Example, Ident, Param, Span, TypeDecl, TypeNode } from './ast.ts';
import { errAt, type ParseError, nameErr } from './errors.ts';
import type { Expr } from './ast.ts';
import { parseBlock } from './stmt.ts';

export type { ParseError, SyntaxCode } from './errors.ts';
export type { Decl, Ident, Param, Span } from './ast.ts';

// The expression parser's result: the tree, its span, and the index of the token after it.
export type ExprStep = { span: Span; next: number; expr: Expr } | ParseError;

// Reads the expression that starts at tokens[at]. Returns its tree, its span, and the index of the
// token after it, or an error.
export type ExprParser = (tokens: readonly Token[], at: number) => ExprStep;

export type DeclStep = { decl: Decl; next: number } | ParseError;

export type TypeStep = { type: TypeDecl; next: number } | ParseError;

function spanOf(t: Token): Span {
  return { start: t.start, end: t.end };
}

function identOf(t: Token): Ident {
  return { kind: 'ident', text: t.text ?? '', start: t.start, end: t.end };
}

// `Int` and `Bool` are IDENT tokens with that text (RFC 0104 grammar: "Int" and "Bool"). A field
// type (fty) is only these two (D4).
function isType(t: Token): boolean {
  return t.kind === Kind.IDENT && (t.text === 'Int' || t.text === 'Bool');
}

// Reads `type NAME { alt { | alt } }` starting at the `type` keyword at tokens[at] (L3 tdecl).
// A name that is a keyword is E0003 (G3). `type N{}` is E0100 at `}`, since an alt is needed (D2).
export function parseTypeDecl(tokens: readonly Token[], at: number): TypeStep {
  const kw = tokens[at];
  const nameTok = tokens[at + 1];
  if (nameTok.kind !== Kind.IDENT) return nameErr(nameTok);
  if (tokens[at + 2].kind !== Kind.LBRACE) return errAt(tokens[at + 2]);
  const alts: Alt[] = [];
  let i = at + 3;
  for (;;) {
    const alt = parseAlt(tokens, i);
    if ('code' in alt) return alt;
    alts.push(alt.alt);
    i = alt.next;
    if (tokens[i].kind !== Kind.PIPE) break;
    i += 1;
  }
  if (tokens[i].kind !== Kind.RBRACE) return errAt(tokens[i]);
  const type: TypeDecl = {
    kind: 'tdecl',
    name: identOf(nameTok),
    alts,
    start: kw.start,
    end: tokens[i].end,
  };
  return { type, next: i + 1 };
}

// Reads one alt, `IDENT [ "(" fty { "," fty } ")" ]` (L3). A bare tag has no parentheses. `A()` is
// E0100 at `)`, since a field type is needed (D1). Any field type other than Int or Bool is E0100
// at that token (D4).
function parseAlt(tokens: readonly Token[], at: number): { alt: Alt; next: number } | ParseError {
  const tagTok = tokens[at];
  if (tagTok.kind !== Kind.IDENT) return nameErr(tagTok);
  const fields: Ident[] = [];
  let i = at + 1;
  if (tokens[i].kind === Kind.LPAREN) {
    i += 1;
    for (;;) {
      const f = tokens[i];
      if (!isType(f)) return errAt(f);
      fields.push(identOf(f));
      i += 1;
      if (tokens[i].kind === Kind.COMMA) {
        i += 1;
        continue;
      }
      if (tokens[i].kind !== Kind.RPAREN) return errAt(tokens[i]);
      i += 1;
      break;
    }
  }
  const alt: Alt = {
    kind: 'alt',
    tag: identOf(tagTok),
    fields,
    start: tagTok.start,
    end: tokens[i - 1].end,
  };
  return { alt, next: i };
}

export type UseStep = { use: Use; next: number } | ParseError;

// Reads `use NAME` starting at the `use` keyword at tokens[at] (RFC 0117 grammar: use = "use"
// IDENT). Where NAME is required, a keyword is E0003 and any other token is E0100 (G3, MD1).
export function parseUse(tokens: readonly Token[], at: number): UseStep {
  const kw = tokens[at];
  const nameTok = tokens[at + 1];
  if (nameTok.kind !== Kind.IDENT) return nameErr(nameTok);
  const use: Use = { kind: 'use', name: identOf(nameTok), start: kw.start, end: nameTok.end };
  return { use, next: at + 2 };
}

export function parseDecl(tokens: readonly Token[], at: number, expr: ExprParser): DeclStep {
  const nameTok = tokens[at];
  if (nameTok.kind !== Kind.IDENT) return nameErr(nameTok);
  let i = at + 1;

  let params: Param[] | null = null;
  if (tokens[i].kind === Kind.LPAREN) {
    const list = parseParams(tokens, i);
    if ('code' in list) return list;
    params = list.params;
    i = list.next;
  }

  let result: TypeNode | null = null;
  if (tokens[i].kind === Kind.IDENT) {
    result = identOf(tokens[i]);
    i += 1;
  } else if (tokens[i].kind === Kind.LBRACKET) {
    const arr = parseArrayType(tokens, i);
    if ('code' in arr) return arr;
    result = arr.type;
    i = arr.next;
  }

  let io: Span | null = null;
  if (tokens[i].kind === Kind.KW_IO) {
    io = spanOf(tokens[i]);
    i += 1;
  }

  const block = parseBlock(tokens, i, expr);
  if ('code' in block) return block;
  i = block.next;

  const examples: Example[] = [];
  while (tokens[i].kind === Kind.KW_EXAMPLE) {
    const clause = expr(tokens, i + 1);
    if ('code' in clause) return clause;
    examples.push({ kind: 'example', expr: clause.expr, start: tokens[i].start, end: clause.span.end });
    i = clause.next;
  }

  const decl: Decl = {
    kind: 'decl',
    name: identOf(nameTok),
    params,
    result,
    io,
    body: block.block,
    examples,
    start: nameTok.start,
    end: tokens[i - 1].end,
  };
  return { decl, next: i };
}

// Reads "(" param { "," param } ")" starting at the "(" at index at.
function parseParams(tokens: readonly Token[], at: number): { params: Param[]; next: number } | ParseError {
  let i = at + 1;
  // G9: a parameter list that is present is not empty.
  if (tokens[i].kind === Kind.RPAREN) return errAt(tokens[i]);
  const params: Param[] = [];
  for (;;) {
    const p = parseParam(tokens, i);
    if ('code' in p) return p;
    params.push(p.param);
    i = p.next;
    if (tokens[i].kind === Kind.COMMA) {
      i += 1;
      continue;
    }
    if (tokens[i].kind === Kind.RPAREN) return { params, next: i + 1 };
    return errAt(tokens[i]);
  }
}

// Reads the array type `[Int]` (arr_type, RFC 0115 T1) starting at the "[" at index at. The element must be the
// IDENT Int, and "]" must follow it. Any other token there is E0100 at that token, so `[Bool]` is E0100
// at Bool.
export function parseArrayType(tokens: readonly Token[], at: number): { type: ArrayType; next: number } | ParseError {
  const elem = tokens[at + 1];
  if (elem.kind !== Kind.IDENT || elem.text !== 'Int') return errAt(elem);
  const close = tokens[at + 2];
  if (close.kind !== Kind.RBRACKET) return errAt(close);
  const type: ArrayType = { kind: 'array', text: '[Int]', start: tokens[at].start, end: close.end };
  return { type, next: at + 3 };
}

// Reads one param, `IDENT ptype`. A keyword as the name is E0003 (G3); any other non-IDENT is E0100.
function parseParam(tokens: readonly Token[], at: number): { param: Param; next: number } | ParseError {
  const nameTok = tokens[at];
  if (nameTok.kind !== Kind.IDENT) return nameErr(nameTok);
  const typeTok = tokens[at + 1];
  // ptype (L3): Int, Bool or a declared type name, which is any IDENT, or the array type [Int] (T1).
  // Any other token is E0100.
  if (typeTok.kind === Kind.LBRACKET) {
    const arr = parseArrayType(tokens, at + 1);
    if ('code' in arr) return arr;
    const param: Param = { kind: 'param', name: identOf(nameTok), type: arr.type, start: nameTok.start, end: arr.type.end };
    return { param, next: arr.next };
  }
  if (typeTok.kind !== Kind.IDENT) return errAt(typeTok);
  const param: Param = {
    kind: 'param',
    name: identOf(nameTok),
    type: identOf(typeTok),
    start: nameTok.start,
    end: typeTok.end,
  };
  return { param, next: at + 2 };
}
