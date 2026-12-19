// The gate (RFC 0117 MD6). After a file parses, each module it uses, directly or through other
// modules, must pass `check --module` before the file's other checks run. A module fails when it is
// missing, when its own check fails (MD5, which includes its own gate), or when it is already in
// progress: a `use` cycle (RFC 0117 Conflict 3). A file with a failing module reports E0305 at the
// NAME of its first failing `use` in source order, and nothing else.
//
// The file reader and the module check are passed in, so this file reads nothing itself.
import type { Buffer } from 'node:buffer';
import { dirname, normalize } from 'node:path';
import type { Diagnostic } from '../diagnostic.ts';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { readModule } from './names.ts';

export type Reader = (path: string) => Buffer | undefined;

// The check --module of the file at path with this source, given the files above it in the walk
// (inProgress, not including path). Null when it passes.
export type ModuleCheck = (path: string, source: Buffer, inProgress: readonly string[]) => Diagnostic | null;

// The gate of the file at path with this source. Returns the file's record, or null when every module
// it uses passes. inProgress holds the files above this one in the walk, not including this one.
// A file that does not lex or parse has no `use` lines to read; its own check reports that error.
export function gateRecord(
  path: string,
  source: Buffer,
  read: Reader,
  checkModule: ModuleCheck,
  inProgress: readonly string[] = [],
): Diagnostic | null {
  const { tokens, error } = lex(source);
  if (error !== null) return null;
  const parsed = parse(tokens);
  if (!('tree' in parsed)) return null;
  const chain = [...inProgress, normalize(path)];
  const dir = dirname(path);
  for (const use of parsed.tree.uses) {
    const span = { start: use.name.start, end: use.name.end };
    const mod = readModule(dir, use.name.text, read);
    if ('code' in mod) return { code: mod.code, span };
    if (chain.includes(normalize(mod.path))) return { code: 'E0305', span };
    if (checkModule(mod.path, mod.source, chain) !== null) return { code: 'E0305', span };
  }
  return null;
}

// The check --module of a file: its gate (MD6), then own, the checks of the module alone (MD5).
// own is passed in, so this file does not depend on the checker. It gets the source and the path,
// since the module's own imports are read from its directory.
export function moduleCheck(
  read: Reader,
  own: (source: Buffer, path: string) => Diagnostic | null,
): ModuleCheck {
  const check: ModuleCheck = (path, source, inProgress) =>
    gateRecord(path, source, read, check, inProgress) ?? own(source, path);
  return check;
}
