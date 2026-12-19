// Parser entry (RFC 0104 grammar: program = { decl } EOF; RFC 0116 L3: program = { item } EOF with
// item = decl | tdecl; RFC 0117: program = { use | decl } EOF, use = "use" IDENT, kept in `uses`). The parser reads the tokens that the lexer returns for a file that has no
// lexical error, and gives a tree or one E0100 (or E0003 for a keyword used as a name).
// The tree keeps declarations and type declarations in two lists, each in source order.
import { Kind, type Token } from '../lexer/token.ts';
import { type Decl, type ExprParser, type ParseError, parseDecl, parseTypeDecl, parseUse } from './decl.ts';
import type { TypeDecl, Use } from './ast.ts';
import { parseExpr } from './expr.ts';

export type { Decl, ParseError, Param, Ident, Span } from './decl.ts';
export type { Alt, TypeDecl, Use } from './ast.ts';
export type { Expr } from './expr.ts';

export interface Program {
  decls: Decl[];
  uses: Use[];
  types: TypeDecl[];
}

export type ParseResult = { tree: Program } | { error: ParseError };

// Parses a whole program. The tokens are those of lex(), which always end in EOF. Expressions are
// read by parser/expr.ts unless the caller passes another ExprParser (the statement tests do).
export function parse(tokens: readonly Token[], expr: ExprParser = parseExpr): ParseResult {
  // ponytail: NEWLINE tokens are dropped. The lexer ends a file with one, and LF is not a token
  // (RFC 0104 rule 3), so the grammar never sees it. Upgrade path: none needed.
  const toks = tokens.filter((t) => t.kind !== Kind.NEWLINE);
  if (toks.length === 0 || toks[toks.length - 1].kind !== Kind.EOF) {
    throw new Error('parse: tokens must be the output of lex() and end in EOF');
  }
  const decls: Decl[] = [];
  const uses: Use[] = [];
  const types: TypeDecl[] = [];
  let i = 0;
  while (toks[i].kind !== Kind.EOF) {
    if (toks[i].kind === Kind.KW_USE) {
      const step = parseUse(toks, i);
      if ('code' in step) return { error: step };
      uses.push(step.use);
      i = step.next;
      continue;
    }
    if (toks[i].kind === Kind.KW_TYPE) {
      const step = parseTypeDecl(toks, i);
      if ('code' in step) return { error: step };
      types.push(step.type);
      i = step.next;
      continue;
    }
    const step = parseDecl(toks, i, expr);
    if ('code' in step) return { error: step };
    decls.push(step.decl);
    i = step.next;
  }
  return { tree: { decls, uses, types } };
}
