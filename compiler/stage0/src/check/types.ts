// The types and literals pass (RFC 0109 T1, T3, T6, P1; subtask 6), with the operator and condition
// checks of ops.ts (RFC 0109 E3, E5, E8; subtask 7). It walks every function body and every example,
// and types each expression as Int, Bool or ? (unknown). It runs on a tree that parsed, after the
// program pass (C0). It returns every error it finds, in source order.
//
//   E0500  integer literal above 9223372036854775807 (T1), at the literal
//   E0200  text literal that is not the whole argument of put (T3), at the literal
//   E0301  Int or Bool used as a value (T6), at the name
//   E0200  put of a value that is not Int (P1), at the expression; put of a text literal is fine
//   E0200  operand of the wrong type (E3), at the operator; condition not Bool (E5), at the condition
//
// ponytail: names other than Int and Bool, and calls, have type ? here. Ceiling: no binding or
// function types, so no E0200 for them yet. Upgrade path: subtask 8 (bindings) and subtask 9
// (calls) give those names their types, and the operator checks in ops.ts then apply to them.
import type { Diagnostic } from '../diagnostic.ts';
import { lexErrorRecord } from '../lexer/records.ts';
import type { Expr } from '../parser/expr.ts';
import type { Program } from '../parser/index.ts';
import type { Stmt } from '../parser/stmt.ts';
import { binaryOp, conditionOp, type Ty, unaryOp } from './ops.ts';

// The largest Int (RFC 0109 T1).
const INT_MAX = 9223372036854775807n;

// Returns every types-and-literals error in the program, in source order.
export function checkTypes(tree: Program): Diagnostic[] {
  const out: Diagnostic[] = [];
  for (const decl of tree.decls) {
    walkStmts(decl.stmts, out);
    for (const example of decl.examples) typeOf(example, out);
  }
  return out.sort((a, b) => a.span.start - b.span.start);
}

function walkStmts(stmts: readonly Stmt[], out: Diagnostic[]): void {
  for (const s of stmts) {
    switch (s.kind) {
      case 'let':
      case 'var':
      case 'assign':
        typeOf(s.value, out);
        break;
      case 'put':
        putArg(s.value, out);
        break;
      case 'call':
        typeOf(s.call, out);
        break;
      case 'if':
        checkCond(s.cond, out);
        walkStmts(s.then, out);
        if (s.otherwise !== null) walkStmts(s.otherwise, out);
        break;
      case 'wh':
        checkCond(s.cond, out);
        walkStmts(s.body, out);
        break;
      case 'ret':
        if (s.value !== null) typeOf(s.value, out);
        break;
    }
  }
}

// The one argument of put (P1, T3). A text literal is allowed here and only here, with no
// parentheses around it. Any other expression must be Int, or unknown after an error.
function putArg(e: Expr, out: Diagnostic[]): void {
  if (e.kind === 'text') return;
  const ty = typeOf(e, out);
  if (ty !== 'Bool') return;
  out.push(record('E0200', e.start, e.end));
}

// The condition of if or wh is Bool (E5), at the condition.
function checkCond(e: Expr, out: Diagnostic[]): void {
  const d = conditionOp(typeOf(e, out), e.start, e.end);
  if (d !== null) out.push(d);
}

// The type of an expression, reporting its errors into out. A text literal reaching this point is
// outside put (T3), so it is E0200 there.
function typeOf(e: Expr, out: Diagnostic[]): Ty {
  switch (e.kind) {
    case 'int':
      // T1: the range is checked on the literal, before any unary minus.
      if (BigInt(e.text) > INT_MAX) {
        out.push(record('E0500', e.start, e.end));
        return '?';
      }
      return 'Int';
    case 'bool':
      return 'Bool';
    case 'text':
      out.push(record('E0200', e.start, e.end));
      return '?';
    case 'name':
      // T6: Int and Bool are types, not values. Other names are typed by later subtasks.
      if (e.text === 'Int' || e.text === 'Bool') {
        out.push(record('E0301', e.start, e.end));
      }
      return '?';
    case 'call':
      for (const arg of e.args) typeOf(arg, out);
      return '?';
    case 'group':
      return typeOf(e.inner, out);
    case 'unary': {
      const r = unaryOp(e.op, typeOf(e.operand, out), e.start, e.start + e.op.length);
      if (r.diag !== null) out.push(r.diag);
      return r.ty;
    }
    case 'binary': {
      const left = typeOf(e.left, out);
      const right = typeOf(e.right, out);
      const r = binaryOp(e.op, left, right, e.opStart, e.opEnd);
      if (r.diag !== null) out.push(r.diag);
      return r.ty;
    }
  }
}

function record(code: string, start: number, end: number): Diagnostic {
  return lexErrorRecord({ code, start, end });
}
