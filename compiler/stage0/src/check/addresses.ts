// Stable addresses (RFC 0109 A1, as amended by RFC 0116 A1). A declaration is `<file>::<name>`, with
// <file> repo-relative. Its examples are `<file>::<name>#<n>`, with n counting from 1 in source order
// among that function's examples. A type is `<file>::<Name>` and each of its tags is `<file>::<Tag>`.
// The table is the checker's own: no output carries an address. The wasm exports are numbered
// `example<n>`, and a diagnostic record has no address field. Keys are unique because function, type
// and tag names share one namespace (F6, RFC 0116 D3).
import type { Program } from '../parser/index.ts';

export interface Entry { start: number; end: number }

// Returns the address table of a parsed program. A declaration's entry spans its declaration; an
// example's entry spans from `ex` to the end of its expression, as E0202 does (RFC 0109 EX3). A
// type's entry spans its declaration, and a tag's entry spans its alternative (RFC 0116 A1).
export function symbolTable(tree: Program, file: string): Map<string, Entry> {
  const table = new Map<string, Entry>();
  for (const decl of tree.decls) {
    const base = `${file}::${decl.name.text ?? ''}`;
    table.set(base, { start: decl.start, end: decl.end });
    decl.examples.forEach((ex, i) => table.set(`${base}#${i + 1}`, { start: ex.start, end: ex.end }));
  }
  for (const td of tree.types) {
    table.set(`${file}::${td.name.text}`, { start: td.start, end: td.end });
    for (const alt of td.alts) {
      table.set(`${file}::${alt.tag.text}`, { start: alt.start, end: alt.end });
    }
  }
  return table;
}
