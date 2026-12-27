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
//   E0200  print item that is not Int (P1, RFC 0130 P2), at the item; a text literal alone is fine (T3)
//   E0200  operand of the wrong type (E3), at the operator; condition not Bool (E5), at the condition
//   E0200  index of a name that is not an array, at the name; index not Int (RFC 0115 A4, A7), at the index
//   E0200  call of a function with no result used as a value (T5), at the call
//   E0200  argument count (E6), at the callee; argument type (E6), at the argument
//   E0200  ret value of the wrong type, or a value from a function with no result (F4), at the value;
//          a bare ret in a function with a result (F4), at ret
//   E0301  parameter or result type that is not Int, Bool or a declared type (RFC 0116 D4), at the type
//   E0200  a tag with fields used bare (RFC 0116 V2), at the tag; a tag used as a statement (V3), at it
//   E0200, E0205, E0206, E0300  match checks (RFC 0116 M1 to M5), in match.ts
//
// A bare tag is a value of its declared type (V2). The return analysis (F3, E0201) is in returns.ts,
// and the effect rules (F2, E0400) are in effects.ts.
import type { Diagnostic } from '../diagnostic.ts';
import type { Expr, Stmt, TypeNode } from '../parser/ast.ts';
import type { Program } from '../parser/index.ts';
import { paramType, Scope } from './bindings.ts';
import { callType, type Sigs, signatures, tagCallType } from './calls.ts';
import { declared, type Declared } from './declared.ts';
import { checkMatch } from './match.ts';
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
  decls: Declared;
}

// Returns every types-and-literals error in the program, in source order.
export function checkTypes(tree: Program): Diagnostic[] {
  const out: Diagnostic[] = [];
  const decls = declared(tree);
  const sc = new Scope(decls.taken);
  const sigs = signatures(tree.decls, decls.names);
  for (const decl of tree.decls) {
    // D4: a parameter or result type is Int, Bool or a declared type name, and any other name is E0301.
    for (const p of decl.params ?? []) checkTypeName(p.type, decls, out);
    if (decl.result !== null) checkTypeName(decl.result, decls, out);
    const env: Env = {
      out,
      sc,
      sigs,
      result: decl.result === null ? null : paramType(decl.result.text, decls.names),
      decls,
    };
    // The parameters and the body share one frame (B4).
    sc.push();
    for (const p of decl.params ?? []) sc.declare(p.name, paramType(p.type.text, decls.names), false, out);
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

// D4: a type name is Int, Bool or a declared type name. Any other name is E0301 at it.
// The array type [Int] is a type too (RFC 0115 T1).
function checkTypeName(t: TypeNode, decls: Declared, out: Diagnostic[]): void {
  if (t.text === 'Int' || t.text === 'Bool' || t.text === 'Text' || t.text === '[Int]' || decls.names.has(t.text)) return;
  out.push(record('E0301', t.start, t.end));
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
      case 'index-assign': {
        // A[i]=x (RFC 0115 A5, M2). It changes the contents of the array, so it is never E0303. The name must be
        // an array (E0200 at the name, or E0301 when unknown), the index Int (E0200), the value Int (E0200).
        const arr = env.sc.resolve(s.target, out);
        if (arr !== '[Int]' && arr !== '?') out.push(record('E0200', s.target.start, s.target.end));
        checkIndex(s.index, env);
        const val = typeOf(s.value, env);
        if (val !== 'Int' && val !== '?') out.push(record('E0200', s.value.start, s.value.end));
        break;
      }
      case 'print':
        // Each item is checked on its own (RFC 0130 P2).
        for (const e of s.values) putArg(e, env, s.values.length > 1);
        break;
      case 'call-stmt':
        // A tag used as a statement is E0200 at the tag (V3). Its arguments are still typed (E7).
        if (env.decls.tags.has(s.call.callee.text)) {
          for (const a of s.call.args) typeOf(a, env);
          out.push(record('E0200', s.call.callee.start, s.call.callee.end));
          break;
        }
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
      case 'while':
        checkCond(s.cond, env);
        sc.push();
        walkStmts(s.body.stmts, env);
        sc.pop();
        break;
      case 'return':
        returnValue(s, env);
        break;
      case 'match':
        // M1 to M5 (match.ts). The scrutinee is typed first, then each arm is checked and walked.
        checkMatch(s, typeOf(s.scrutinee, env), env, (stmts) => walkStmts(stmts, env));
        break;
    }
  }
}

// The ret rules (F4). A bare ret is fine only with no result clause. A value must match the result,
// and a function with no result takes no value. A value of type ? has already reported its error,
// and an unknown result type (?) is not compared, so neither gets a second error (E8).
function returnValue(s: Extract<Stmt, { kind: 'return' }>, env: Env): void {
  if (s.value === null) {
    if (env.result !== null) env.out.push(record('E0200', s.start, s.start + 'return'.length));
    return;
  }
  const got = typeOf(s.value, env);
  if (got === '?' || env.result === '?') return;
  if (env.result === null || got !== env.result) {
    env.out.push(record('E0200', s.value.start, s.value.end));
  }
}

// One item of print (RFC 0130 P2, P1, T3). Each item must be Int, or unknown after an error. A Bool, an
// array and a declared value are E0200 at the item (V4). A text literal is allowed only as the whole
// argument, so inList makes a Text item E0200 too.
// ponytail: RFC 0130 subtask 7 lets a Text item stand in a print list; delete the inList test there.
function putArg(e: Expr, env: Env, inList: boolean): void {
  const ty = typeOf(e, env);
  if (ty === 'Int' || ty === '?') return;
  if (ty === 'Text' && !inList) return;
  env.out.push(record('E0200', e.start, e.end));
}

// The index of A[i] is Int (RFC 0115 A4), else E0200 at the index expression. An unknown index is not reported again.
function checkIndex(index: Expr, env: Env): void {
  const ty = typeOf(index, env);
  if (ty !== 'Int' && ty !== '?') env.out.push(record('E0200', index.start, index.end));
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
      // T2: a text literal is a Text value wherever an expression may stand.
      return 'Text';
    case 'group':
      // Parentheses have no type of their own (T3: a text literal in parentheses is still outside put).
      return typeOf(e.inner, env);
    case 'index': {
      // A[i] (RFC 0115 A4, A7): the indexed name must be an array, else E0200 at it, and the index is Int.
      // The element type is Int. A failed name gives ?, so the read is not typed further (E8).
      const arr = env.sc.resolve(e.array, env.out);
      if (arr !== '[Int]') {
        if (arr !== '?') env.out.push(record('E0200', e.array.start, e.array.end));
        checkIndex(e.index, env);
        return '?';
      }
      checkIndex(e.index, env);
      return 'Int';
    }
    case 'name': {
      // V2: a bare tag is a value of its declared type. A tag with fields is E0200 at the tag. A binding
      // may not take a tag name (D3, E0300 at the binding), so a tag name here is never a binding.
      const tag = env.decls.tags.get(e.text);
      if (tag !== undefined) {
        if (tag.fields.length > 0) {
          env.out.push(record('E0200', e.start, e.end));
          return '?';
        }
        return tag.ty;
      }
      // B3 and T6: a name is typed by its binding, or is E0301 when none is in scope.
      return env.sc.resolve(e, env.out);
    }
    case 'call': {
      // A tag applied to arguments builds a value (V1). Otherwise a call in an expression has a value,
      // so a function with no result is E0200 (T5).
      const tag = env.decls.tags.get(e.callee.text);
      if (tag !== undefined) return tagCallType(e, tag, (x) => typeOf(x, env), env.out);
      return callType(e, env.sigs, (x) => typeOf(x, env), true, env.out);
    }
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
