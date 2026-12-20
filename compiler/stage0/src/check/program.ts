// The program pass (RFC 0109 F6, B5 for function names, M1, C0). It runs on the tree of a file that
// parsed, so a parse error has already stopped the file (C0). It returns the first error in source
// order as a record, or null.
//
// Function names, type names and tags share one namespace (RFC 0116 D3). `main` is checked here.
// ponytail: no binding, type or effect rule is checked here. Ceiling: those are later passes. Upgrade
// path: subtasks 7 to 12 add their passes after this one.
import type { Diagnostic } from '../diagnostic.ts';
import { checkError } from './record.ts';
import type { Decl, Ident, Program } from '../parser/index.ts';
import { RESERVED } from './bindings.ts';

// The names no function may take (RFC 0109 B5, RFC 0114 I1, RFC 0115 A6), one set in bindings.ts. The
// module reserved-name check (RFC 0117 MD2) reads it from here.
export { RESERVED };

export interface ProgramOptions {
  // A module (RFC 0117 MD5) has no main: it is checked without M1 and a main in it is E0300.
  module?: boolean;
}

// Returns the record for the first program error, or null. eof is the byte offset of the
// end-of-file token, where a missing `main` is reported (M1).
export function checkProgram(tree: Program, eof: number, options: ProgramOptions = {}): Diagnostic | null {
  const found: Diagnostic[] = [];
  const seen = new Set<string>();
  let main: Decl | null = null;
  // Function names, type names and tags share one namespace (RFC 0116 D3, F6). They are checked in
  // source order, so the second of two equal names is the one reported.
  const names: Ident[] = tree.decls.map((decl) => decl.name);
  for (const td of tree.types) {
    names.push(td.name, ...td.alts.map((alt) => alt.tag));
  }
  names.sort((a, b) => a.start - b.start);
  for (const { text, start, end } of names) {
    // A second declaration of a name, or a reserved name, is E0300 at the name (F6, B5).
    if (seen.has(text) || RESERVED.has(text)) {
      found.push(checkError({ code: 'E0300', start, end }));
    }
    seen.add(text);
  }
  for (const decl of tree.decls) {
    if (decl.name.text === 'main' && main === null) main = decl;
  }
  if (options.module) {
    // RFC 0117 MD5: a module has no main, so a main declared in one is E0300 at its name.
    if (main !== null) found.push(checkError({ code: 'E0300', start: main.name.start, end: main.name.end }));
  } else if (main === null) {
    found.push(checkError({ code: 'E0302', start: eof, end: eof }));
  } else if (main.result !== null || (main.params !== null && main.params.length > 0)) {
    // main takes no parameters and has no result (M1).
    found.push(checkError({ code: 'E0200', start: main.name.start, end: main.name.end }));
  }
  if (found.length === 0) return null;
  // Errors are reported in byte order, so the earliest one is the one returned.
  found.sort((a, b) => a.span.start - b.span.start);
  return found[0];
}
