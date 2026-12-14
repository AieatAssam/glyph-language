// Declared types and their tags (RFC 0116 D1, D3, D4, V2; subtask 8). A type declaration gives a type
// name and one tag per alternative. A tag's value has its type, and a bare tag (no fields) is a value on
// its own. The names that a binding may not take (D3) are the function, type and tag names of the file.
import type { Program } from '../parser/index.ts';
import { declTy, type DeclTy, type Ty } from './ops.ts';

// A tag: the declared type it builds, and the type of each of its fields, in order (empty for a bare tag).
export interface Tag {
  ty: DeclTy;
  fields: Ty[];
}

export interface Declared {
  // The declared type names, for the type of a parameter or result (D4).
  names: ReadonlySet<string>;
  // Each tag of each type, by its name. A repeated tag keeps its first entry; the repeat is E0300 (D3).
  tags: ReadonlyMap<string, Tag>;
  // Every function, type and tag name of the file. A binding may not take one of them (D3, B5).
  taken: ReadonlySet<string>;
}

export function declared(tree: Program): Declared {
  const names = new Set<string>();
  const tags = new Map<string, Tag>();
  const taken = new Set<string>(tree.decls.map((d) => d.name.text));
  for (const td of tree.types) {
    names.add(td.name.text);
    taken.add(td.name.text);
    for (const alt of td.alts) {
      taken.add(alt.tag.text);
      // A field is Int or Bool (D4): the parser allows nothing else there.
      const fields: Ty[] = alt.fields.map((f) => (f.text === 'Int' ? 'Int' : 'Bool'));
      if (!tags.has(alt.tag.text)) tags.set(alt.tag.text, { ty: declTy(td.name.text), fields });
    }
  }
  return { names, tags, taken };
}
