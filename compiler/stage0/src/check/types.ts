// The types and literals pass (RFC 0109 T1, T3, T6, P1; subtask 6). It walks every function body
// and every example, and types each expression as Int, Bool or ? (unknown). It runs on a tree that
// parsed, after the program pass (C0). It returns every error it finds, in source order.
//
//   E0500  integer literal above 9223372036854775807 (T1), at the literal
//   E0200  text literal that is not the whole argument of put (T3), at the literal
//   E0301  Int or Bool used as a value (T6), at the name
//   E0200  put of a value that is not Int (P1), at the expression; put of a text literal is fine
//
// ponytail: names other than Int and Bool, and calls, have type ? here. Ceiling: no binding or
// function types, so no E0200 for them yet. Upgrade path: subtask 8 (bindings) and subtask 9
// (calls) give those names their types. Operators take the result type of their operator (E8),
// with no operand check; subtask 7 adds that check.
import type { Diagnostic } from '../diagnostic.ts';
import { lexErrorRecord } from '../lexer/records.ts';
import type { Expr } from '../parser/expr.ts';
import type { Program } from '../parser/index.ts';
import type { Stmt } from '../parser/stmt.ts';

// The largest Int (RFC 0109 T1).
const INT_MAX = 9223372036854775807n;

// A type: Int, Bool, or ? for an unknown type after an error or for a name or call not yet typed.
type Ty = 'Int' | 'Bool' | '?';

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
        typeOf(s.cond, out);
        walkStmts(s.then, out);
        if (s.otherwise !== null) walkStmts(s.otherwise, out);
        break;
      case 'wh':
        typeOf(s.cond, out);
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
    case 'unary':
      typeOf(e.operand, out);
      return e.op === '-' ? 'Int' : 'Bool';
    case 'binary':
      typeOf(e.left, out);
      typeOf(e.right, out);
      return resultOf(e.op);
  }
}

// The result type of a binary operator (RFC 0109 Expressions, E8). Arithmetic gives Int; comparison
// and the logical operators give Bool.
function resultOf(op: string): Ty {
  return op === '+' || op === '-' || op === '*' || op === '/' || op === '%' ? 'Int' : 'Bool';
}

function record(code: string, start: number, end: number): Diagnostic {
  return lexErrorRecord({ code, start, end });
}
