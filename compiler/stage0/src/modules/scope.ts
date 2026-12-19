// The scope of one file (RFC 0117 MD3, MD4, MD9). A file's scope holds its own top-level names and
// the top-level names of each module its `use` lines name. It does not hold what those modules use
// (MD3). Function, type and tag names share one namespace (RFC 0116 D3), as in check/program.ts.
//
// A name bound twice is E0300 (MD4). An import that clashes with a declaration is reported at the
// declaration's name. Two imports that clash, including one module used twice, are reported at the
// NAME of the later `use`. Declaration order does not matter.
//
// Each bound name has the address `<file>::<name>` of the file that declares it (MD9). A tag has the
// address of its own file too, since it is a name in that file's namespace.
import type { Ident, Program, Use } from '../parser/index.ts';

// A module as the scope sees it: the `use` line that names it, the file it is read from (its
// address prefix), and its parsed tree. Its own `use` lines are not read here (MD3).
export interface Module {
  use: Use;
  file: string;
  tree: Program;
}

export interface Binding {
  name: string;
  address: string;
}

export type Scope = Map<string, Binding>;

export interface ScopeError {
  code: 'E0300';
  start: number;
  end: number;
}

// The top-level names a file declares, in source order: function names, type names and tags (RFC
// 0116 D3, RFC 0109 F6).
export function declaredNames(tree: Program): Ident[] {
  const names: Ident[] = tree.decls.map((decl) => decl.name);
  for (const td of tree.types) {
    names.push(td.name, ...td.alts.map((alt) => alt.tag));
  }
  return names.sort((a, b) => a.start - b.start);
}

function clash(at: { start: number; end: number }): ScopeError {
  return { code: 'E0300', start: at.start, end: at.end };
}

// Builds the scope of the file at `file` with tree `tree`, given the modules its `use` lines name.
// Returns the scope, or the first E0300 found: declarations are checked first in source order, then
// imports in source order of their `use` lines.
export function buildScope(file: string, tree: Program, modules: readonly Module[]): Scope | ScopeError {
  const scope: Scope = new Map();
  const declared = new Map<string, Ident>();
  for (const id of declaredNames(tree)) {
    if (declared.has(id.text)) return clash(id);
    declared.set(id.text, id);
    scope.set(id.text, { name: id.text, address: `${file}::${id.text}` });
  }
  const imported = new Set<string>();
  const inOrder = [...modules].sort((a, b) => a.use.start - b.use.start);
  for (const mod of inOrder) {
    for (const id of declaredNames(mod.tree)) {
      const own = declared.get(id.text);
      if (own !== undefined) return clash(own);
      if (imported.has(id.text)) return clash(mod.use.name);
      imported.add(id.text);
      scope.set(id.text, { name: id.text, address: `${mod.file}::${id.text}` });
    }
  }
  return scope;
}
