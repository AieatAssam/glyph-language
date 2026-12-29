// Match checking (RFC 0116 M1 to M5; subtask 10). A match statement has one arm per tag of its
// scrutinee's declared type. types.ts types the scrutinee and passes it here with a callback that walks
// a block's statements. Each arm's binders are declared in the arm's block frame (M5, as parameters are
// in B4), so the block sees them and a later statement does not.
//
//   E0200  scrutinee without a declared type (M1), at the scrutinee; no tag checks follow from it
//   E0206  arm tag of another type, or repeated in this match (M2), at the tag
//   E0205  a tag of the scrutinee's type with no arm (M3), at the closing brace of the match
//   E0200  binder count not the tag's field count (M4), at the tag
//   E0300  binder repeated in one arm, or a reserved or taken name (M5, D3), at the binder
//   E0303  assignment to a binder (M5, B2) is reported by bindings.ts, not here
import type { Diagnostic } from '../diagnostic.ts';
import type { MatchStmt, Stmt } from '../parser/ast.ts';
import { checkError } from './record.ts';
import { isDeclared, type Ty } from './ops.ts';
import type { Env } from './types.ts';

// Checks one match statement. st is the type of its scrutinee, typed by the caller. walk types a
// block's statements in the frame the caller has open.
export function checkMatch(s: MatchStmt, st: Ty, env: Env, walk: (stmts: readonly Stmt[]) => void): void {
  const { out, sc, decls } = env;
  // M1: the scrutinee needs a declared type. An unknown type has already been reported (E8).
  const known = isDeclared(st);
  if (!known && st !== '?') out.push(record('E0200', s.scrutinee.start, s.scrutinee.end));
  const covered = new Set<string>();
  for (const arm of s.arms) {
    const name = arm.tag.text;
    const tag = decls.tags.get(name);
    // The tag's own type is st only when the scrutinee has a declared type and the tag belongs to it.
    const own = known && tag !== undefined && tag.ty === st ? tag : undefined;
    if (known) {
      // M2: the tag must belong to the scrutinee's type and appear in no other arm.
      if (own === undefined || covered.has(name)) out.push(record('E0206', arm.tag.start, arm.tag.end));
      if (own !== undefined) covered.add(name);
      // M4: the binders are as many as the tag's fields, at the tag.
      if (own !== undefined && arm.binders.length !== own.fields.length) {
        out.push(record('E0200', arm.tag.start, arm.tag.end));
      }
    }
    // M5: binders are immutable locals of their field types, declared in the arm's block frame.
    sc.push();
    arm.binders.forEach((b, i) => sc.declare(b, own?.fields[i] ?? '?', false, out));
    walk(arm.body.stmts);
    sc.pop();
  }
  // M3: every tag of the scrutinee's type needs an arm. One error at the closing brace covers them all.
  if (known) {
    for (const [name, tag] of decls.tags) {
      if (tag.ty === st && !covered.has(name)) {
        out.push(record('E0205', s.close.start, s.close.end));
        break;
      }
    }
  }
}

function record(code: string, start: number, end: number): Diagnostic {
  return checkError({ code, start, end });
}
