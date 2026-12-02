// The types and literals pass (RFC 0109 T1, T3, T6, P1; subtask 6), with the operator and condition
// checks of ops.ts (RFC 0109 E3, E5, E8; subtask 7) and the bindings of bindings.ts (RFC 0109 B1 to
// B5; subtask 8). It walks every function body and every example, and types each expression as Int,
// Bool or ? (unknown). It runs on a tree that parsed, after the program pass (C0). It returns every
// error it finds, in source order.
//
//   E0500  integer literal above 9223372036854775807 (T1), at the literal
//   E0200  text literal that is not the whole argument of put (T3), at the literal
//   E0301  name used before its declaration, unknown, or Int or Bool used as a value (B3, T6), at the name
//   E0300  binding or parameter with a reserved or repeated name (B4, B5), at the new name
//   E0303  assignment to a let or a parameter (B2), at the target name
//   E0200  assignment of a value of another type (B2), at the value
//   E0200  put of a value that is not Int (P1), at the expression; put of a text literal is fine
//   E0200  operand of the wrong type (E3), at the operator; condition not Bool (E5), at the condition
//
// ponytail: a call's callee is not resolved, and a function name used as a value gives ? with no
// error. Ceiling: no call types yet. Upgrade path: subtask 9 (calls) adds arity, argument types and
// the function-as-value error to the walk.
import type { Diagnostic } from '../diagnostic.ts';
import { lexErrorRecord } from '../lexer/records.ts';
import type { Expr } from '../parser/expr.ts';
import type { Program } from '../parser/index.ts';
import type { Stmt } from '../parser/stmt.ts';
import { paramType, Scope } from './bindings.ts';
import { binaryOp, conditionOp, type Ty, unaryOp } from './ops.ts';

// The largest Int (RFC 0109 T1).
const INT_MAX = 9223372036854775807n;

// Returns every types-and-literals error in the program, in source order.
export function checkTypes(tree: Program): Diagnostic[] {
  const out: Diagnostic[] = [];
  const sc = new Scope(new Set(tree.decls.map((d) => d.name.text)));
  for (const decl of tree.decls) {
    // The parameters and the body share one frame (B4).
    sc.push();
    for (const p of decl.params ?? []) sc.declare(p.name, paramType(p.type.text), false, out);
    walkStmts(decl.stmts, out, sc);
    sc.pop();
    // An example sees no parameter or binding (EX2).
    for (const example of decl.examples) {
      sc.push();
      typeOf(example, out, sc);
      sc.pop();
    }
  }
  return out.sort((a, b) => a.span.start - b.span.start);
}

function walkStmts(stmts: readonly Stmt[], out: Diagnostic[], sc: Scope): void {
  for (const s of stmts) {
    switch (s.kind) {
      case 'let':
      case 'var': {
        // B1: the binding takes the type of its value, and is visible only after this statement (B3).
        const ty = typeOf(s.value, out, sc);
        sc.declare(s.name, ty, s.kind === 'var', out);
        break;
      }
      case 'assign': {
        const ty = typeOf(s.value, out, sc);
        sc.assign(s.name, ty, s.value, out);
        break;
      }
      case 'put':
        putArg(s.value, out, sc);
        break;
      case 'call':
        typeOf(s.call, out, sc);
        break;
      case 'if':
        checkCond(s.cond, out, sc);
        sc.push();
        walkStmts(s.then, out, sc);
        sc.pop();
        if (s.otherwise !== null) {
          sc.push();
          walkStmts(s.otherwise, out, sc);
          sc.pop();
        }
        break;
      case 'wh':
        checkCond(s.cond, out, sc);
        sc.push();
        walkStmts(s.body, out, sc);
        sc.pop();
        break;
      case 'ret':
        if (s.value !== null) typeOf(s.value, out, sc);
        break;
    }
  }
}

// The one argument of put (P1, T3). A text literal is allowed here and only here, with no
// parentheses around it. Any other expression must be Int, or unknown after an error.
function putArg(e: Expr, out: Diagnostic[], sc: Scope): void {
  if (e.kind === 'text') return;
  const ty = typeOf(e, out, sc);
  if (ty !== 'Bool') return;
  out.push(record('E0200', e.start, e.end));
}

// The condition of if or wh is Bool (E5), at the condition.
function checkCond(e: Expr, out: Diagnostic[], sc: Scope): void {
  const d = conditionOp(typeOf(e, out, sc), e.start, e.end);
  if (d !== null) out.push(d);
}

// The type of an expression, reporting its errors into out. A text literal reaching this point is
// outside put (T3), so it is E0200 there.
function typeOf(e: Expr, out: Diagnostic[], sc: Scope): Ty {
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
      // B3 and T6: a name is typed by its binding, or is E0301 when none is in scope.
      return sc.resolve(e, out);
    case 'call':
      for (const arg of e.args) typeOf(arg, out, sc);
      return '?';
    case 'group':
      return typeOf(e.inner, out, sc);
    case 'unary': {
      const r = unaryOp(e.op, typeOf(e.operand, out, sc), e.start, e.start + e.op.length);
      if (r.diag !== null) out.push(r.diag);
      return r.ty;
    }
    case 'binary': {
      const left = typeOf(e.left, out, sc);
      const right = typeOf(e.right, out, sc);
      const r = binaryOp(e.op, left, right, e.opStart, e.opEnd);
      if (r.diag !== null) out.push(r.diag);
      return r.ty;
    }
  }
}

function record(code: string, start: number, end: number): Diagnostic {
  return lexErrorRecord({ code, start, end });
}
