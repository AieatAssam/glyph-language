// The output order of the declarations of several files (RFC 0117 MD8, pure part). The entry's
// declarations come first, in source order. Then each module's declarations, in the order a
// depth-first walk of `use` lines first reaches them, each module once. The order has no meaning
// beyond keeping the output byte-identical (RFC 0020). The file reader is passed in, so this file
// reads nothing itself.
import { normalize } from 'node:path';
import { type Decl, type Program } from '../parser/index.ts';
import type { Reader } from './gate.ts';
import { importedModules } from './imports.ts';

// A file of the program: its path (its key in the walk) and its parsed tree.
export interface Unit {
  file: string;
  tree: Program;
}

// One declaration with the file that declares it, so its address is `<file>::<name>` (MD9).
export interface Placed {
  file: string;
  decl: Decl;
}

// Returns the declarations of entry and of every module it reaches by `use` lines, in output order.
// A module that is missing, or does not lex or parse, contributes nothing: the gate (MD6) has
// already reported it.
export function outputOrder(entry: Unit, read: Reader): Placed[] {
  const out: Placed[] = [];
  const seen = new Set<string>();
  // Emits the declarations of unit when first reached, then walks its use lines in source order.
  const visit = (unit: Unit): void => {
    seen.add(normalize(unit.file));
    for (const decl of unit.tree.decls) out.push({ file: unit.file, decl });
    for (const mod of importedModules(unit.file, unit.tree, read)) {
      if (seen.has(normalize(mod.file))) continue;
      visit({ file: mod.file, tree: mod.tree });
    }
  };
  visit(entry);
  return out;
}
