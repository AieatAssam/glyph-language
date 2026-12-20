// Return analysis (RFC 0109 F3, as amended by RFC 0116 M7; subtasks 10 and 11). A block returns if its
// last item is `ret`, or if its last item is an `if` with an `else` whose two blocks both return, or if
// its last item is a `match` whose every arm's block returns (M7). A `wh` never returns. A function with a
// result clause whose body does not return is E0201 at the closing `}` of its body (the last byte of
// the body span). A bare `ret` is always the last item of its block (parser/stmt.ts), so it counts as a
// return here whether or not it has a value; its value is checked by calls.ts (F4).
import type { Diagnostic } from '../diagnostic.ts';
import type { Stmt } from '../parser/ast.ts';
import type { Program } from '../parser/index.ts';
import { checkError } from './record.ts';

// Whether a block, given as its statements, returns (F3).
export function returns(stmts: readonly Stmt[]): boolean {
  const last = stmts[stmts.length - 1];
  if (last === undefined) return false;
  if (last.kind === 'return') return true;
  if (last.kind === 'if' && last.elseBlock !== null) {
    return returns(last.thenBlock.stmts) && returns(last.elseBlock.stmts);
  }
  // M7: a match returns when every arm returns. The grammar gives each match at least one arm (L3).
  if (last.kind === 'match') return last.arms.every((arm) => returns(arm.body.stmts));
  return false;
}

// Returns every E0201 in the program, in declaration order. Functions with no result clause are not
// checked (F1, F3).
// own is the set of declarations checked (RFC 0117 MD6); it defaults to tree.
export function checkReturns(tree: Program, own: Program = tree): Diagnostic[] {
  const out: Diagnostic[] = [];
  for (const decl of own.decls) {
    if (decl.result === null || returns(decl.body.stmts)) continue;
    // decl.body ends just after the closing }, so the brace is the byte before its end.
    out.push(checkError({ code: 'E0201', start: decl.body.end - 1, end: decl.body.end }));
  }
  return out;
}
