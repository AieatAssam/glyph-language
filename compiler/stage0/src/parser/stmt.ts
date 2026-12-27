// Blocks and statements (RFC 0104 grammar: block, stmt, args; G1, G2, G3, G7, G11). The trees are
// the ones in ast.ts: a block holds its statements in order, and a `return` is the last of them.
//
//   block = "{" { stmt } [ "return" [ expr ] ] "}"
//   stmt  = "let" IDENT "=" expr | "var" IDENT "=" expr | IDENT "=" expr | IDENT "(" [ args ] ")"
//         | "print" expr { "," expr } | "if" expr block [ "else" block ] | "while" expr block
//         | "match" expr "{" arm { arm } "}"
//   arm   = IDENT [ "(" IDENT { "," IDENT } ")" ] block      (RFC 0116 L3 matchst, arm)
//
// Expressions come from the ExprParser that the caller passes in (parser/expr.ts, subtask 9).
// Statements have no separator (G1). Only `}` or `return` may end the statement list, so `return` is
// the last item (G2).
import { Kind, type Token } from '../lexer/token.ts';
import type { Arm, Block, CallExpr, Expr, Ident, Stmt } from './ast.ts';
import { errAt, type ParseError, nameErr } from './errors.ts';
import type { ExprParser, Span } from './decl.ts';

type Step = { stmt: Stmt; next: number } | ParseError;

// The kinds that start a statement. Any other token before `}` or `return` is E0100 at that token.
function startsStmt(kind: number): boolean {
  return kind === Kind.KW_LET || kind === Kind.KW_VAR || kind === Kind.IDENT || kind === Kind.KW_PRINT
    || kind === Kind.KW_IF || kind === Kind.KW_WHILE || kind === Kind.KW_MATCH;
}

function identOf(t: Token): Ident {
  return { kind: 'ident', text: t.text ?? '', start: t.start, end: t.end };
}

// Reads "{" { stmt } [ "return" [ expr ] ] "}" starting at the "{" at index at. The span is the block's
// braces, and the block is its tree.
export function parseBlock(
  tokens: readonly Token[],
  at: number,
  expr: ExprParser,
): { span: Span; block: Block; next: number } | ParseError {
  if (tokens[at].kind !== Kind.LBRACE) return errAt(tokens[at]);
  const stmts: Stmt[] = [];
  let i = at + 1;
  while (startsStmt(tokens[i].kind)) {
    const step = stmt(tokens, i, expr);
    if ('code' in step) return step;
    stmts.push(step.stmt);
    i = step.next;
  }
  if (tokens[i].kind === Kind.KW_RETURN) {
    const ret = tokens[i];
    i += 1;
    let value: Expr | null = null;
    let end = ret.end;
    if (tokens[i].kind !== Kind.RBRACE) {
      const v = expr(tokens, i);
      if ('code' in v) return v;
      value = v.expr;
      end = v.span.end;
      i = v.next;
    }
    stmts.push({ kind: 'return', value, start: ret.start, end });
  }
  // G2: after the statements and an optional return, only `}` may follow.
  if (tokens[i].kind !== Kind.RBRACE) return errAt(tokens[i]);
  const span: Span = { start: tokens[at].start, end: tokens[i].end };
  return { span, block: { kind: 'block', stmts, start: span.start, end: span.end }, next: i + 1 };
}

// Reads one statement that starts at tokens[at]. The caller has checked that it starts a statement.
function stmt(tokens: readonly Token[], at: number, expr: ExprParser): Step {
  const t = tokens[at];
  switch (t.kind) {
    case Kind.KW_LET:
    case Kind.KW_VAR: {
      // G3: a keyword where the name is required is E0003; any other non-identifier is E0100.
      const nameTok = tokens[at + 1];
      if (nameTok.kind !== Kind.IDENT) return nameErr(nameTok);
      if (tokens[at + 2].kind !== Kind.ASSIGN) return errAt(tokens[at + 2]);
      const value = expr(tokens, at + 3);
      if ('code' in value) return value;
      const name = identOf(nameTok);
      const end = value.span.end;
      if (t.kind === Kind.KW_LET) {
        return { stmt: { kind: 'let', name, value: value.expr, start: t.start, end }, next: value.next };
      }
      return { stmt: { kind: 'var', name, value: value.expr, start: t.start, end }, next: value.next };
    }
    case Kind.KW_PRINT: {
      // print = "print" expr { "," expr } (RFC 0130 P1). A comma with no expression before it, or none after
      // it, is E0100 at the token that follows the comma (P4). The comma after `print` is checked here,
      // since the expression parser would report it at the comma.
      if (tokens[at + 1].kind === Kind.COMMA) return errAt(tokens[at + 2]);
      const first = expr(tokens, at + 1);
      if ('code' in first) return first;
      const values: Expr[] = [first.expr];
      let end = first.span.end;
      let i = first.next;
      while (tokens[i].kind === Kind.COMMA) {
        if (tokens[i + 1].kind === Kind.COMMA) return errAt(tokens[i + 2]);
        const next = expr(tokens, i + 1);
        if ('code' in next) return next;
        values.push(next.expr);
        end = next.span.end;
        i = next.next;
      }
      return { stmt: { kind: 'print', values, start: t.start, end }, next: i };
    }
    case Kind.KW_IF: {
      const cond = expr(tokens, at + 1);
      if ('code' in cond) return cond;
      const then = parseBlock(tokens, cond.next, expr);
      if ('code' in then) return then;
      // G7: else takes a block, so `else if` is E0100 at the if (parseBlock refuses it).
      if (tokens[then.next].kind !== Kind.KW_ELSE) {
        return {
          stmt: { kind: 'if', cond: cond.expr, thenBlock: then.block, elseBlock: null, start: t.start, end: then.span.end },
          next: then.next,
        };
      }
      const otherwise = parseBlock(tokens, then.next + 1, expr);
      if ('code' in otherwise) return otherwise;
      return {
        stmt: {
          kind: 'if', cond: cond.expr, thenBlock: then.block, elseBlock: otherwise.block,
          start: t.start, end: otherwise.span.end,
        },
        next: otherwise.next,
      };
    }
    case Kind.KW_WHILE: {
      const cond = expr(tokens, at + 1);
      if ('code' in cond) return cond;
      const body = parseBlock(tokens, cond.next, expr);
      if ('code' in body) return body;
      return { stmt: { kind: 'while', cond: cond.expr, body: body.block, start: t.start, end: body.span.end }, next: body.next };
    }
    case Kind.IDENT: {
      const after = tokens[at + 1];
      if (after.kind === Kind.LBRACKET) {
        // NAME "[" expr "]" "=" expr (index_assign, RFC 0115 A5). Without the = the error is at the token after ].
        const index = expr(tokens, at + 2);
        if ('code' in index) return index;
        if (tokens[index.next].kind !== Kind.RBRACKET) return errAt(tokens[index.next]);
        const eq = tokens[index.next + 1];
        if (eq.kind !== Kind.ASSIGN) return errAt(eq);
        const value = expr(tokens, index.next + 2);
        if ('code' in value) return value;
        const target = identOf(t);
        const stmt: Stmt = {
          kind: 'index-assign', target, index: index.expr, value: value.expr, start: t.start, end: value.span.end,
        };
        return { stmt, next: value.next };
      }
      if (after.kind === Kind.ASSIGN) {
        const value = expr(tokens, at + 2);
        if ('code' in value) return value;
        const target = identOf(t);
        return { stmt: { kind: 'assign', target, value: value.expr, start: t.start, end: value.span.end }, next: value.next };
      }
      if (after.kind === Kind.LPAREN) {
        const call = callArgs(tokens, identOf(t), at + 1, expr);
        if ('code' in call) return call;
        return { stmt: { kind: 'call-stmt', call: call.call, start: t.start, end: call.call.end }, next: call.next };
      }
      return errAt(after);
    }
    case Kind.KW_MATCH:
      return matchStmt(tokens, at, expr);
    default:
      return errAt(t);
  }
}

// Reads "match" expr "{" arm { arm } "}" starting at the `match` keyword at index at (L3 matchst).
// The scrutinee is read by the same path as an if or while condition, which stops before "{". An empty
// match is E0100 at its closing brace, since one arm is needed (RFC 0116 Decision 5). The span of
// that closing brace is kept as close, for the missing-arm check (M3).
function matchStmt(tokens: readonly Token[], at: number, expr: ExprParser): Step {
  const t = tokens[at];
  const scrut = expr(tokens, at + 1);
  if ('code' in scrut) return scrut;
  if (tokens[scrut.next].kind !== Kind.LBRACE) return errAt(tokens[scrut.next]);
  let i = scrut.next + 1;
  if (tokens[i].kind === Kind.RBRACE) return errAt(tokens[i]);
  const arms: Arm[] = [];
  while (tokens[i].kind !== Kind.RBRACE) {
    const arm = parseArm(tokens, i, expr);
    if ('code' in arm) return arm;
    arms.push(arm.arm);
    i = arm.next;
  }
  const close: Span = { start: tokens[i].start, end: tokens[i].end };
  return {
    stmt: { kind: 'match', scrutinee: scrut.expr, arms, close, start: t.start, end: close.end },
    next: i + 1,
  };
}

// Reads one arm: IDENT [ "(" IDENT { "," IDENT } ")" ] block (L3 arm). A bare tag has no
// parentheses. `A()` is E0100 at `)`, since a binder is needed. A keyword where a tag or binder
// name is needed is E0003 (G3). The arm's span runs from its tag to the end of its block.
function parseArm(tokens: readonly Token[], at: number, expr: ExprParser): { arm: Arm; next: number } | ParseError {
  const tagTok = tokens[at];
  if (tagTok.kind !== Kind.IDENT) return nameErr(tagTok);
  const binders: Ident[] = [];
  let i = at + 1;
  if (tokens[i].kind === Kind.LPAREN) {
    i += 1;
    for (;;) {
      const b = tokens[i];
      if (b.kind !== Kind.IDENT) return nameErr(b);
      binders.push(identOf(b));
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
  const body = parseBlock(tokens, i, expr);
  if ('code' in body) return body;
  const arm: Arm = {
    kind: 'arm',
    tag: identOf(tagTok),
    binders,
    body: body.block,
    start: tagTok.start,
    end: body.block.end,
  };
  return { arm, next: body.next };
}

// Reads "(" [ args ] ")" starting at the "(" at index at, for the call of callee. args = expr { "," expr }.
function callArgs(
  tokens: readonly Token[],
  callee: Ident,
  at: number,
  expr: ExprParser,
): { call: CallExpr; next: number } | ParseError {
  const args: Expr[] = [];
  let i = at + 1;
  if (tokens[i].kind !== Kind.RPAREN) {
    for (;;) {
      const arg = expr(tokens, i);
      if ('code' in arg) return arg;
      args.push(arg.expr);
      i = arg.next;
      if (tokens[i].kind !== Kind.COMMA) break;
      i += 1;
    }
  }
  if (tokens[i].kind !== Kind.RPAREN) return errAt(tokens[i]);
  const call: CallExpr = { kind: 'call', callee, args, start: callee.start, end: tokens[i].end };
  return { call, next: i + 1 };
}
