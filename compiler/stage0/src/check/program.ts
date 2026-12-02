// The program pass (RFC 0109 F6, B5 for function names, M1, C0). It runs on the tree of a file that
// parsed, so a parse error has already stopped the file (C0). It returns the first error in source
// order as a record, or null.
//
// ponytail: only function names and `main` are checked here. Ceiling: no binding, type or effect
// rule. Upgrade path: subtasks 6 to 12 add their passes after this one.
import type { Diagnostic } from '../diagnostic.ts';
import { lexErrorRecord } from '../lexer/records.ts';
import type { Decl, Program } from '../parser/index.ts';

// Names no function may take (RFC 0109 B5).
const RESERVED = new Set(['Int', 'Bool', 'Byte', 'byte', 'int']);

// Returns the record for the first program error, or null. eof is the byte offset of the
// end-of-file token, where a missing `main` is reported (M1).
export function checkProgram(tree: Program, eof: number): Diagnostic | null {
  const found: Diagnostic[] = [];
  const seen = new Set<string>();
  let main: Decl | null = null;
  for (const decl of tree.decls) {
    const { text, start, end } = decl.name;
    // A second declaration of a name, or a reserved name, is E0300 at the name (F6, B5).
    if (seen.has(text) || RESERVED.has(text)) {
      found.push(lexErrorRecord({ code: 'E0300', start, end }));
    }
    seen.add(text);
    if (text === 'main' && main === null) main = decl;
  }
  if (main === null) {
    found.push(lexErrorRecord({ code: 'E0302', start: eof, end: eof }));
  } else if (main.result !== null || (main.params !== null && main.params.length > 0)) {
    // main takes no parameters and has no result (M1).
    found.push(lexErrorRecord({ code: 'E0200', start: main.name.start, end: main.name.end }));
  }
  if (found.length === 0) return null;
  // Errors are reported in byte order, so the earliest one is the one returned.
  found.sort((a, b) => a.span.start - b.span.start);
  return found[0];
}
