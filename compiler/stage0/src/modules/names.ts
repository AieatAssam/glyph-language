// Module names and the reserved-name check (RFC 0117 MD2). A `use NAME` names the file NAME.gl in
// the directory of the file that holds the `use`. The file reader is passed in, so this file reads
// nothing itself and a test can give it an in-memory map.
import type { Buffer } from 'node:buffer';
import { join } from 'node:path';
import { RESERVED } from '../check/program.ts';
import type { Ident, Use } from '../parser/index.ts';

// The codes a `use` can give before any module is checked (MD2). E0305 is the gate's code (MD6).
export type ModuleError = 'E0300' | 'E0305';

// A module's path (its key for the gate's cycle check) and source, or the code of its failure.
export type ModuleSource = { path: string; source: Buffer } | { code: ModuleError };

// The path of the module file for NAME in dir (MD2), or null when NAME is not a word.
// ponytail: the lexer already excludes a name that is not a word, since a use takes an IDENT
// (RFC 0117 Conflict 5), so this branch is unreachable from source. Ceiling: a caller that passes
// its own string gets null. Upgrade path: none needed.
export function moduleFile(dir: string, name: string): string | null {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return null;
  return join(dir, `${name}.gl`);
}

// True when a `use` may not name this module (MD2): the names no function may take (RFC 0109 B5).
export function reservedImport(name: string): boolean {
  return RESERVED.has(name);
}

// The NAME of the first use, in source order, whose name is reserved, or null (MD2).
export function firstReservedImport(uses: readonly Use[]): Ident | null {
  for (const use of uses) {
    if (reservedImport(use.name.text)) return use.name;
  }
  return null;
}

// Reads the module for NAME in dir. A reserved name is E0300 and the reader is not called. A name
// with no file, or a file the reader does not have, is E0305 (MD2, MD6).
export function readModule(
  dir: string,
  name: string,
  read: (path: string) => Buffer | undefined,
): ModuleSource {
  if (reservedImport(name)) return { code: 'E0300' };
  const path = moduleFile(dir, name);
  if (path === null) return { code: 'E0305' };
  const source = read(path);
  return source === undefined ? { code: 'E0305' } : { path, source };
}
