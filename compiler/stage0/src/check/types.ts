// The types and literals pass (RFC 0109 T1, T3, T6, P1; subtask 6), with the operator and condition
// checks of ops.ts (RFC 0109 E3, E5, E8; subtask 7), the bindings of bindings.ts (RFC 0109 B1 to
// B5; subtask 8), and the calls and returns of calls.ts (RFC 0109 E6, T5, F4, F6; subtask 9). It walks
// every function body and every example, and types each expression as Int, Bool or ? (unknown). It
// runs on a tree that parsed, after the program pass (C0). It returns every error it finds, in
// source order.
//
//   E0500  integer literal above 9223372036854775807 (T1), at the literal
//   E0200  text literal that is not the whole argument of put (T3), at the literal
//   E0301  name used before its declaration, unknown, or Int or Bool or a function name used as a value
//          (B3, T6, F6), at the name; a callee that is not a function (E0301), at the callee
//   E0300  binding or parameter with a reserved or repeated name (B4, B5), at the new name
//   E0303  assignment to a let or a parameter (B2), at the target name
//   E0200  assignment of a value of another type (B2), at the value
//   E0200  put of a value that is not Int (P1), at the expression; put of a text literal is fine
//   E0200  operand of the wrong type (E3), at the operator; condition not Bool (E5), at the condition
//   E0200  argument count (E6), at the callee; argument type (E6), at the argument
//   E0200  call of a function with no result used as a value (T5), at the call
//   E0200  ret value of the wrong type, or a value from a function with no result (F4), at the value;
//          a bare ret in a function with a result (F4), at ret
//
// The return analysis (F3, E0201) is in returns.ts, and the effect rules (F2, E0400) are in effects.ts.
import type { Diagnostic } from '../diagnostic.ts';
import type { Expr, Stmt } from '../parser/ast.ts';
import type { Program } from '../parser/index.ts';
import { paramType, Scope } from './bindings.ts';
import { callType, type Sigs, signatures } from './calls.ts';
import { binaryOp, conditionOp, type Ty, unaryOp } from './ops.ts';
import { checkError } from './record.ts';

// The largest Int (RFC 0109 T1).
const INT_MAX = 9223372036854775807n;

// What a walk of one function body needs: the output, the scope, the file's signatures, and the
// result type of the function (null when it has no result clause, F4).
export interface Env {
  out: Diagnostic[];
  sc: Scope;
  sigs: Sigs;
  result: Ty | null;
}

// Returns every types-and-literals error in the program, in source order.
export function checkTypes(tree: Program): Diagnostic[] {
  const out: Diagnostic[] = [];
  const sc = new Scope(new Set(tree.decls.map((d) => d.name.text)));
  const sigs = signatures(tree.decls);
  for (const decl of tree.decls) {
    const env: Env = {
      out,
      sc,
      sigs,
      result: decl.result === null ? null : paramType(decl.result.text),
    };
    // The parameters and the body share one frame (B4).
    sc.push();
    for (const p of decl.params ?? []) sc.declare(p.name, paramType(p.type.text), false, out);
    walkStmts(decl.body.stmts, env);
    sc.pop();
    // An example sees no parameter or binding (EX2).
    for (const example of decl.examples) {
      sc.push();
      typeOf(example.expr, env);
      sc.pop();
    }
  }
  return out.sort((a, b) => a.span.start - b.span.start);
}

function walkStmts(stmts: readonly Stmt[], env: Env): void {
  const { out, sc } = env;
  for (const s of stmts) {
    switch (s.kind) {
      case 'let':
      case 'var': {
        // B1: the binding takes the type of its value, and is visible only after this statement (B3).
        const ty = typeOf(s.value, env);
        sc.declare(s.name, ty, s.kind === 'var', out);
        break;
      }
      case 'assign': {
        const ty = typeOf(s.value, env);
        sc.assign(s.target, ty, s.value, out);
        break;
      }
      case 'put':
        putArg(s.value, env);
        break;
      case 'call-stmt':
        // A call statement drops the result, so a function with no result is allowed here (T5).
        callType(s.call, env.sigs, (x) => typeOf(x, env), false, out);
        break;
      case 'if':
        checkCond(s.cond, env);
        sc.push();
        walkStmts(s.thenBlock.stmts, env);
        sc.pop();
        if (s.elseBlock !== null) {
          sc.push();
          walkStmts(s.elseBlock.stmts, env);
          sc.pop();
        }
        break;
      case 'wh':
        checkCond(s.cond, env);
        sc.push();
        walkStmts(s.body.stmts, env);
        sc.pop();
        break;
      case 'ret':
        returnValue(s, env);
        break;
    }
  }
}

// The ret rules (F4). A bare ret is fine only with no result clause. A value must match the result,
// and a function with no result takes no value. A value of type ? has already reported its error,
// and an unknown result type (?) is not compared, so neither gets a second error (E8).
function returnValue(s: Extract<Stmt, { kind: 'ret' }>, env: Env): void {
  if (s.value === null) {
    if (env.result !== null) env.out.push(record('E0200', s.start, s.start + 'ret'.length));
    return;
  }
  const got = typeOf(s.value, env);
  if (got === '?' || env.result === '?') return;
  if (env.result === null || got !== env.result) {
    env.out.push(record('E0200', s.value.start, s.value.end));
  }
}

// The one argument of put (P1, T3). A text literal is allowed here and only here, with no
// parentheses around it. Any other expression must be Int, or unknown after an error.
function putArg(e: Expr, env: Env): void {
  if (e.kind === 'text') return;
  const ty = typeOf(e, env);
  if (ty !== 'Bool') return;
  env.out.push(record('E0200', e.start, e.end));
}

// The condition of if or wh is Bool (E5), at the condition.
function checkCond(e: Expr, env: Env): void {
  const d = conditionOp(typeOf(e, env), e.start, e.end);
  if (d !== null) env.out.push(d);
}

// The type of an expression, reporting its errors into env.out. A text literal reaching this point
// is outside put (T3), so it is E0200 there.
export function typeOf(e: Expr, env: Env): Ty {
  switch (e.kind) {
    case 'int':
      // T1: the range is checked on the literal, before any unary minus.
      if (BigInt(e.text) > INT_MAX) {
        env.out.push(record('E0500', e.start, e.end));
        return '?';
      }
      return 'Int';
    case 'bool':
      return 'Bool';
    case 'text':
      env.out.push(record('E0200', e.start, e.end));
      return '?';
    case 'group':
      // Parentheses have no type of their own (T3: a text literal in parentheses is still outside put).
      return typeOf(e.inner, env);
    case 'name':
      // B3 and T6: a name is typed by its binding, or is E0301 when none is in scope.
      return env.sc.resolve(e, env.out);
    case 'call':
      // A call in an expression has a value, so a function with no result is E0200 (T5).
      return callType(e, env.sigs, (x) => typeOf(x, env), true, env.out);
    case 'unary': {
      const r = unaryOp(e.op, typeOf(e.operand, env), e.start, e.start + e.op.length);
      if (r.diag !== null) env.out.push(r.diag);
      return r.ty;
    }
    case 'binary': {
      const left = typeOf(e.left, env);
      const right = typeOf(e.right, env);
      // ponytail: the operator starts one byte after the left operand for a word operator (and, or),
      // which canonical layout gives one space (RFC 0104 rule 4), and at the left operand's end otherwise.
      // Ceiling: a word operator after `)` is off by one. Upgrade path: the parser keeps the operator span.
      const opStart = e.left.end + (e.op === 'and' || e.op === 'or' ? 1 : 0);
      const r = binaryOp(e.op, left, right, opStart, opStart + e.op.length);
      if (r.diag !== null) env.out.push(r.diag);
      return r.ty;
    }
  }
}

function record(code: string, start: number, end: number): Diagnostic {
  return checkError({ code, start, end });
}
