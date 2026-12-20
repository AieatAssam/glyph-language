// The modules a file's `use` lines name, read and parsed (RFC 0117 MD3). Only the modules named are
// returned, not their own `use` lines. A use whose module does not read or does not lex or parse is
// left out: the gate (MD6) has already reported it before a file's own checks run.
import { dirname } from 'node:path';
import { lex } from '../lexer/index.ts';
import { parse, type Program } from '../parser/index.ts';
import type { Reader } from './gate.ts';
import { readModule } from './names.ts';
import type { Module } from './scope.ts';

export function importedModules(path: string, tree: Program, read: Reader): Module[] {
  const out: Module[] = [];
  for (const use of tree.uses) {
    const mod = readModule(dirname(path), use.name.text, read);
    if (!('path' in mod)) continue;
    const { tokens, error } = lex(mod.source);
    if (error !== null) continue;
    const parsed = parse(tokens);
    if ('tree' in parsed) out.push({ use, file: mod.path, tree: parsed.tree });
  }
  return out;
}
