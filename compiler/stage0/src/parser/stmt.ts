// Blocks and statements (RFC 0104 grammar: block, stmt, args; G1, G2, G3, G7, G11).
//
//   block = "{" { stmt } [ "ret" [ expr ] ] "}"
//   stmt  = "let" IDENT "=" expr | "var" IDENT "=" expr | IDENT "=" expr | IDENT "(" [ args ] ")"
//         | "put" expr | "if" expr block [ "else" block ] | "wh" expr block
//
// Expressions come from the ExprParser that the caller passes in (parser/expr.ts, subtask 9).
// Statements have no separator (G1). Only `}` or `ret` may end the statement list, so `ret` is the
// last item (G2). parseBlock gives the statements as a tree, so the checker can read them (subtask 6).
import { Kind, type Token } from '../lexer/token.ts';
import { errAt, type ParseError, nameErr } from './errors.ts';
import type { Expr } from './expr.ts';
import type { ExprParser, Ident, Span } from './decl.ts';

// A statement as a tree. Each has the span of its source text, end exclusive.
export type Stmt =
  | { kind: 'let' | 'var' | 'assign'; name: Ident; value: Expr; start: number; end: number }
  | { kind: 'put'; value: Expr; start: number; end: number }
  | { kind: 'call'; call: Expr; start: number; end: number }
  | { kind: 'if'; cond: Expr; then: Stmt[]; otherwise: Stmt[] | null; start: number; end: number }
  | { kind: 'wh'; cond: Expr; body: Stmt[]; start: number; end: number }
  // value is null for a bare `ret` (C2).
  | { kind: 'ret'; value: Expr | null; start: number; end: number };

type Step = { next: number; stmt: Stmt } | ParseError;
type Read = { next: number; expr: Expr } | ParseError;

// The kinds that start a statement. Any other token before `}` or `ret` is E0100 at that token.
function startsStmt(kind: number): boolean {
  return kind === Kind.KW_LET || kind === Kind.KW_VAR || kind === Kind.IDENT || kind === Kind.KW_PUT
    || kind === Kind.KW_IF || kind === Kind.KW_WH;
}

// The end offset of the token before index next, so a node ends where its last token ends.
function endBefore(tokens: readonly Token[], next: number): number {
  return tokens[next - 1].end;
}

// Reads "{" { stmt } [ "ret" [ expr ] ] "}" starting at the "{" at index at.
export function parseBlock(
  tokens: readonly Token[],
  at: number,
  expr: ExprParser,
): { span: Span; next: number; stmts: Stmt[] } | ParseError {
  if (tokens[at].kind !== Kind.LBRACE) return errAt(tokens[at]);
  const stmts: Stmt[] = [];
  let i = at + 1;
  while (startsStmt(tokens[i].kind)) {
    const step = stmt(tokens, i, expr);
    if ('code' in step) return step;
    stmts.push(step.stmt);
    i = step.next;
  }
  if (tokens[i].kind === Kind.KW_RET) {
    const ret = tokens[i];
    i += 1;
    let value: Expr | null = null;
    if (tokens[i].kind !== Kind.RBRACE) {
      const read = exprRead(tokens, i, expr);
      if ('code' in read) return read;
      value = read.expr;
      i = read.next;
    }
    stmts.push({ kind: 'ret', value, start: ret.start, end: endBefore(tokens, i) });
  }
  // G2: after the statements and an optional ret, only `}` may follow.
  if (tokens[i].kind !== Kind.RBRACE) return errAt(tokens[i]);
  return { span: { start: tokens[at].start, end: tokens[i].end }, next: i + 1, stmts };
}

// Reads one statement that starts at tokens[at]. The caller has checked that it starts a statement.
function stmt(tokens: readonly Token[], at: number, expr: ExprParser): Step {
  const t = tokens[at];
  switch (t.kind) {
    case Kind.KW_LET:
    case Kind.KW_VAR: {
      // G3: a keyword where the name is required is E0003; any other non-identifier is E0100.
      const name = tokens[at + 1];
      if (name.kind !== Kind.IDENT) return nameErr(name);
      if (tokens[at + 2].kind !== Kind.ASSIGN) return errAt(tokens[at + 2]);
      const read = exprRead(tokens, at + 3, expr);
      if ('code' in read) return read;
      const kind = t.kind === Kind.KW_LET ? 'let' : 'var';
      const ident = { text: name.text ?? '', start: name.start, end: name.end };
      return { next: read.next, stmt: { kind, name: ident, value: read.expr, start: t.start, end: endBefore(tokens, read.next) } };
    }
    case Kind.KW_PUT: {
      const read = exprRead(tokens, at + 1, expr);
      if ('code' in read) return read;
      return { next: read.next, stmt: { kind: 'put', value: read.expr, start: t.start, end: endBefore(tokens, read.next) } };
    }
    case Kind.KW_IF: {
      const cond = exprRead(tokens, at + 1, expr);
      if ('code' in cond) return cond;
      const then = parseBlock(tokens, cond.next, expr);
      if ('code' in then) return then;
      // G7: else takes a block, so `else if` is E0100 at the if (parseBlock refuses it).
      if (tokens[then.next].kind !== Kind.KW_ELSE) {
        return { next: then.next, stmt: { kind: 'if', cond: cond.expr, then: then.stmts, otherwise: null, start: t.start, end: then.span.end } };
      }
      const otherwise = parseBlock(tokens, then.next + 1, expr);
      if ('code' in otherwise) return otherwise;
      return { next: otherwise.next, stmt: { kind: 'if', cond: cond.expr, then: then.stmts, otherwise: otherwise.stmts, start: t.start, end: otherwise.span.end } };
    }
    case Kind.KW_WH: {
      const cond = exprRead(tokens, at + 1, expr);
      if ('code' in cond) return cond;
      const body = parseBlock(tokens, cond.next, expr);
      if ('code' in body) return body;
      return { next: body.next, stmt: { kind: 'wh', cond: cond.expr, body: body.stmts, start: t.start, end: body.span.end } };
    }
    case Kind.IDENT: {
      const after = tokens[at + 1];
      if (after.kind === Kind.ASSIGN) {
        const read = exprRead(tokens, at + 2, expr);
        if ('code' in read) return read;
        const ident = { text: t.text ?? '', start: t.start, end: t.end };
        return { next: read.next, stmt: { kind: 'assign', name: ident, value: read.expr, start: t.start, end: endBefore(tokens, read.next) } };
      }
      if (after.kind === Kind.LPAREN) {
        const call = callArgs(tokens, at + 1, t, expr);
        if ('code' in call) return call;
        return { next: call.next, stmt: { kind: 'call', call: call.expr, start: t.start, end: endBefore(tokens, call.next) } };
      }
      return errAt(after);
    }
    default:
      return errAt(t);
  }
}

// Reads one expression at tokens[at] and returns its tree and the index after it.
function exprRead(tokens: readonly Token[], at: number, expr: ExprParser): Read {
  const value = expr(tokens, at);
  if ('code' in value) return value;
  return { next: value.next, expr: value.expr };
}

// Reads "(" [ args ] ")" starting at the "(" at index at, for the call to the name token callee.
// args = expr { "," expr }. The tree is a call expression that starts at the name.
function callArgs(tokens: readonly Token[], at: number, callee: Token, expr: ExprParser): Read {
  const args: Expr[] = [];
  let i = at + 1;
  if (tokens[i].kind !== Kind.RPAREN) {
    for (;;) {
      const arg = exprRead(tokens, i, expr);
      if ('code' in arg) return arg;
      args.push(arg.expr);
      i = arg.next;
      if (tokens[i].kind !== Kind.COMMA) break;
      i += 1;
    }
  }
  if (tokens[i].kind !== Kind.RPAREN) return errAt(tokens[i]);
  const call: Expr = { kind: 'call', callee: callee.text ?? '', args, start: callee.start, end: tokens[i].end };
  return { next: i + 1, expr: call };
}
