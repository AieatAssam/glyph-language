// Examples (RFC 0109 EX2, C0; subtask 12). An `ex e` must be Bool, else E0200 at e. It may call only
// functions without io, else E0400 at the callee name. An example sees no parameter and no binding,
// so a name in it is E0301, and a bad call or literal is reported by types.ts typeOf. Those errors go
// to the same list as the EX2 errors, so none is dropped. This pass runs only when the other passes
// find no error (C0), and check.ts calls it last.
import type { Diagnostic } from '../diagnostic.ts';
import type { Expr } from '../parser/ast.ts';
import type { Program } from '../parser/index.ts';
import { Scope } from './bindings.ts';
import { signatures } from './calls.ts';
import { declared } from './declared.ts';
import { checkError } from './record.ts';
import { type Env, typeOf } from './types.ts';

// Returns every error in the program's examples, in source order.
export function checkExamples(tree: Program): Diagnostic[] {
  const out: Diagnostic[] = [];
  // input, getc and line are built-ins with the io effect (RFC 0114 I2, RFC 0133 G2, RFC 0128 T8), so an example may not call them.
  const io = new Set<string>(['input', 'getc', 'line', 'more']);
  for (const d of tree.decls) {
    if (d.io !== null) io.add(d.name.text);
  }
  const decls = declared(tree);
  const sc = new Scope(decls.taken);
  const sigs = signatures(tree.decls, decls.names);
  for (const decl of tree.decls) {
    for (const example of decl.examples) {
      // typeOf pushes its errors (unknown names, arity, literal range) into out, the list this pass returns.
      const env: Env = { out, sc, sigs, result: null, decls };
      sc.push();
      const ty = typeOf(example.expr, env);
      sc.pop();
      // EX2: an unknown type after an error is not reported again (E8).
      if (ty !== 'Bool' && ty !== '?') out.push(checkError({ code: 'E0200', start: example.expr.start, end: example.expr.end }));
      ioCalls(example.expr, io, out);
    }
  }
  return out.sort((a, b) => a.span.start - b.span.start);
}

// EX2: a call to an io function in an example is E0400 at the callee name. The arguments are walked too.
function ioCalls(e: Expr, io: ReadonlySet<string>, out: Diagnostic[]): void {
  switch (e.kind) {
    case 'call':
      if (io.has(e.callee.text)) {
        out.push(checkError({ code: 'E0400', start: e.callee.start, end: e.callee.end }));
      }
      for (const a of e.args) ioCalls(a, io, out);
      break;
    case 'unary':
      ioCalls(e.operand, io, out);
      break;
    case 'group':
      ioCalls(e.inner, io, out);
      break;
    case 'binary':
      ioCalls(e.left, io, out);
      ioCalls(e.right, io, out);
      break;
    default:
      // Literals and names have no effect.
      break;
  }
}
