// Operators and conditions (RFC 0109 E3, E5, E8, E9; subtask 7). The types pass (types.ts) types
// each operand, then asks these functions for the operator's error, if any.
//
// E8: a failed operator takes type ?, and so does an operator with an operand of type ?. An operand
// of type ? has already reported its own error, or is a name that a later subtask types, so no
// second error is reported for the operator or for a condition built on it.
//
// `==` and `!=` accept two equal types, Int, Bool or Text, and reject the rest (RFC 0128 T5). The order
// operators take Int only, so `<` on Text is E0200 here.
import type { Diagnostic } from '../diagnostic.ts';
import { checkError } from './record.ts';

// A type: Int, Bool, a declared type (RFC 0116 D1), or ? for an unknown type after an error or for a
// name or call not yet typed. A declared type is `type:N` for its name N; a colon is not in any name,
// so it never equals Int or Bool.
export type DeclTy = `type:${string}`;
// `[Int]` is the growable array of Int (RFC 0115 T1).
// `Text` is the immutable byte sequence of RFC 0128 T2.
// `Byte` is an integer from 0 through 255 (RFC 0124 Y1). It is a type in parameter, result and binding
// positions only (Y2), and no operator takes it (Y5).
export type Ty = 'Int' | 'Bool' | 'Byte' | 'Text' | '[Int]' | '?' | DeclTy;

// The type of the declared type named name.
export function declTy(name: string): DeclTy {
  return `type:${name}`;
}

// True for a declared type. No operator takes one (RFC 0116 V4), and put takes only Int (P1).
export function isDeclared(t: Ty): boolean {
  return t.startsWith('type:');
}

// The outcome of checking one operator: its type, and the error at the operator when there is one.
export interface OpResult {
  ty: Ty;
  diag: Diagnostic | null;
}

const ARITH = new Set(['+', '-', '*', '/', '%']);
const ORDER = new Set(['<', '<=', '>', '>=']);
const LOGIC = new Set(['and', 'or']);

// The result type of a binary operator (RFC 0109 Expressions). Arithmetic gives Int; comparison and
// the logical operators give Bool.
function resultOf(op: string): Ty {
  return ARITH.has(op) ? 'Int' : 'Bool';
}

// E3: binary operator op on operand types l and r. An error is at the operator, opStart to opEnd.
// A Byte operand is never accepted (RFC 0124 Y5): arithmetic and order take Int only, and and/or take
// Bool only, so a Byte fails those rules already; == and != are excluded below.
export function binaryOp(op: string, l: Ty, r: Ty, opStart: number, opEnd: number): OpResult {
  if (l === '?' || r === '?') return { ty: '?', diag: null };
  let ok: boolean;
  if (ARITH.has(op) || ORDER.has(op)) ok = l === 'Int' && r === 'Int';
  else if (LOGIC.has(op)) ok = l === 'Bool' && r === 'Bool';
  // == and != on two Int, or two Bool; never on a declared value (V4), an array (RFC 0115 M3), or a
  // Byte (RFC 0124 Y5, which says to convert each with int first)
  else ok = l === r && l !== '[Int]' && l !== 'Byte' && !isDeclared(l);
  if (ok) return { ty: resultOf(op), diag: null };
  return { ty: '?', diag: checkError({ code: 'E0200', start: opStart, end: opEnd }) };
}

// E3: unary operator op on operand type t. `-` takes Int and `not` takes Bool. The error is at the
// operator, opStart to opEnd.
export function unaryOp(op: '-' | 'not', t: Ty, opStart: number, opEnd: number): OpResult {
  if (t === '?') return { ty: '?', diag: null };
  const want: Ty = op === '-' ? 'Int' : 'Bool';
  if (t === want) return { ty: want, diag: null };
  return { ty: '?', diag: checkError({ code: 'E0200', start: opStart, end: opEnd }) };
}

// E5: the condition of if or wh is Bool. An error is at the condition, start to end.
export function conditionOp(t: Ty, start: number, end: number): Diagnostic | null {
  if (t === 'Bool' || t === '?') return null;
  return checkError({ code: 'E0200', start, end });
}
