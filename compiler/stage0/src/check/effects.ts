// Effects (RFC 0109 F2; subtask 11). A function without `io` may not call a function that has `io`,
// and may not use `put`. Either is E0400: at the callee name for a call, and at the keyword for `put`.
// Whether a callee has `io` is read from its declaration's mark, never from its body (principle 2).
// Calls in examples are EX2, which subtask 12 adds.
//
// ponytail: only the statements of a function body are walked. Ceiling: calls inside examples are not
// checked here. Upgrade path: subtask 12 (check/examples.ts) adds EX2 after this pass.
import type { Diagnostic } from '../diagnostic.ts';
import type { Block, CallExpr, Decl, Expr, Stmt } from '../parser/ast.ts';

// Returns every E0400 in the declarations, in source order. A function with `io` is not checked: it
// may call and put freely (F2). decls holds the imported declarations too (RFC 0117 MD3), for the io
// marks of callees; only the declarations of own are walked (MD6), so each error lies in that file.
export function checkEffects(decls: readonly Decl[], own: readonly Decl[] = decls): Diagnostic[] {
  // input is a built-in with the io effect (RFC 0114 I2).
  const io = new Set<string>(['input']);
  for (const d of decls) {
    if (d.io !== null) io.add(d.name.text);
  }
  const out: Diagnostic[] = [];
  for (const d of own) {
    if (d.io === null) walkBlock(d.body, io, out);
  }
  return out.sort((a, b) => a.span.start - b.span.start);
}

function walkBlock(b: Block, io: ReadonlySet<string>, out: Diagnostic[]): void {
  for (const s of b.stmts) walkStmt(s, io, out);
}

function walkStmt(s: Stmt, io: ReadonlySet<string>, out: Diagnostic[]): void {
  switch (s.kind) {
    case 'let':
    case 'var':
    case 'assign':
      walkExpr(s.value, io, out);
      break;
    case 'call-stmt':
      walkCall(s.call, io, out);
      break;
    case 'print':
      // The keyword `print` is the first five bytes of the statement.
      out.push(effectError(s.start, s.start + 'print'.length));
      walkExpr(s.value, io, out);
      break;
    case 'if':
      walkExpr(s.cond, io, out);
      walkBlock(s.thenBlock, io, out);
      if (s.elseBlock !== null) walkBlock(s.elseBlock, io, out);
      break;
    case 'while':
      walkExpr(s.cond, io, out);
      walkBlock(s.body, io, out);
      break;
    case 'return':
      if (s.value !== null) walkExpr(s.value, io, out);
      break;
    case 'match':
      // RFC 0116 M7: the scrutinee and each arm's block are walked like any other statements.
      walkExpr(s.scrutinee, io, out);
      for (const arm of s.arms) walkBlock(arm.body, io, out);
      break;
  }
}

function walkCall(c: CallExpr, io: ReadonlySet<string>, out: Diagnostic[]): void {
  if (io.has(c.callee.text)) out.push(effectError(c.callee.start, c.callee.end));
  for (const a of c.args) walkExpr(a, io, out);
}

function walkExpr(e: Expr, io: ReadonlySet<string>, out: Diagnostic[]): void {
  switch (e.kind) {
    case 'call':
      walkCall(e, io, out);
      break;
    case 'unary':
      walkExpr(e.operand, io, out);
      break;
    case 'group':
      walkExpr(e.inner, io, out);
      break;
    case 'binary':
      walkExpr(e.left, io, out);
      walkExpr(e.right, io, out);
      break;
    default:
      // Literals and names have no effect.
      break;
  }
}

// The record for one effect error. It is built here, not by lexer/records.ts, which takes lexical
// codes only.
function effectError(start: number, end: number): Diagnostic {
  return { code: 'E0400', span: { start, end } };
}
