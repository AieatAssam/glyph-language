// The lexical, syntax and checker part of `glyphc check` (RFC 0004 sections 2 and 3). A source file with a
// lexical or syntax error gets one JSON Lines record, for the first error, and check exits 1
// (main.ts). `check --module FILE` (RFC 0117 MD5) and `check FILE` both run the gate (MD6) first.
//
// ponytail: lexical, syntax, program-pass (check/program.ts) errors, and the types, return and effect
// passes (check/types.ts, returns.ts, effects.ts) get a record. Ceiling: the record is the first error
// only, and the passes run on the whole tree, so a later pass's error earlier in the file wins by
// position. Upgrade path: RFC 0109 fixes the order of passes; then this file follows it.
// ponytail: an entry with a `use` gets no example run (EX3): codegen does not yet emit calls into
// another module (RFC 0117 subtask 10). Ceiling: a false example in such an entry is not reported,
// though a module's examples are run (MD7). Upgrade path: subtask 10, then this branch runs for every file.
import type { Buffer } from 'node:buffer';
import { compile } from './compile.ts';
import { toJsonLine, type Diagnostic } from './diagnostic.ts';
import { checkEffects } from './check/effects.ts';
import { checkExamples } from './check/examples.ts';
import { checkProgram } from './check/program.ts';
import { checkReturns } from './check/returns.ts';
import { checkTypes } from './check/types.ts';
import { lex } from './lexer/index.ts';
import { type Reader, gateRecord, moduleCheck } from './modules/gate.ts';
import { firstReservedImport } from './modules/names.ts';
import { importedModules } from './modules/imports.ts';
import { buildScope } from './modules/scope.ts';
import { parse, type Program } from './parser/index.ts';

// The options of one check. A module (RFC 0117 MD5) has no main. A file with a source has its `use`
// lines read through the reader (MD3); without one it has no imports.
export interface CheckOptions {
  module?: boolean;
  source?: { path: string; read: Reader };
}

type LexError = NonNullable<ReturnType<typeof lex>['error']>;

// Returns the record line for the first lexical, syntax or checker error in buf, or null when buf
// passes. No file is read, so a file with a `use` line is checked without its modules.
export function checkRecord(buf: Buffer): string | null {
  const d = checkDiagnostic(buf);
  return d === null ? null : toJsonLine(d);
}

// Returns the record for the file at path with source buf, or null when it passes. The gate runs
// first (RFC 0117 MD6): when a module of the file fails, that failure is the record. Otherwise the
// file's own checks run, with `module` set for `check --module`.
export function checkFileRecord(path: string, buf: Buffer, read: Reader, module: boolean): string | null {
  const own = (source: Buffer, p: string) => checkDiagnostic(source, { module: true, source: { path: p, read } });
  const d = gateRecord(path, buf, read, moduleCheck(read, own)) ?? checkDiagnostic(buf, { module, source: { path, read } });
  return d === null ? null : toJsonLine(d);
}

// Returns the first lexical, syntax or checker error in buf as a record, or null when buf passes.
// The reserved-name check of a `use` (RFC 0117 MD2) runs first after a clean parse, and stops the
// file. The program pass (RFC 0109 F6, B5, M1) runs next. The types, return and effect passes run
// after it, over the file's own declarations and those it imports (MD3), and the earliest of their
// errors by position is the one returned.
export function checkDiagnostic(buf: Buffer, options: CheckOptions = {}): Diagnostic | null {
  const { tokens, error } = lex(buf);
  if (error !== null) return lexDiagnostic(error);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) {
    return { code: parsed.error.code, span: { start: parsed.error.start, end: parsed.error.end } };
  }
  const tree = parsed.tree;
  const reserved = firstReservedImport(tree.uses);
  if (reserved !== null) return { code: 'E0300', span: { start: reserved.start, end: reserved.end } };
  const source = options.source;
  const modules = source === undefined ? [] : importedModules(source.path, tree, source.read);
  if (source !== undefined && modules.length > 0) {
    const scope = buildScope(source.path, tree, modules);
    if ('code' in scope) return { code: scope.code, span: { start: scope.start, end: scope.end } };
  }
  const eof = tokens[tokens.length - 1].start;
  const program = checkProgram(tree, eof, { module: options.module === true });
  if (program !== null) return program;
  // The imported declarations are visible to the checks of this file (MD3). Each module passed its
  // own check (MD6), so the errors these checks find lie in this file.
  const seen: Program = {
    ...tree,
    decls: [...tree.decls, ...modules.flatMap((m) => m.tree.decls)],
    types: [...tree.types, ...modules.flatMap((m) => m.tree.types)],
  };
  const found: Diagnostic[] = [
    ...checkTypes(seen, tree),
    ...checkReturns(seen, tree),
    ...checkEffects(seen.decls, tree.decls),
  ];
  if (found.length > 0) {
    found.sort((a, b) => a.span.start - b.span.start);
    return found[0];
  }
  // C0: the examples are checked only when no other error is reported (EX2, subtask 12).
  const examples = checkExamples(tree);
  if (examples.length > 0) return examples[0];
  // ponytail: an entry with a use line gets no example run. Its examples may call an imported function,
  // and codegen does not yet emit calls into another module (RFC 0117 subtask 10). A module's examples
  // do run (MD7): a call it makes to an import makes codegen throw, so its examples then give no record.
  // Ceiling: those examples go unreported. Upgrade path: subtask 10.
  if (modules.length > 0 && options.module !== true) return null;
  // EX3: then each example is run, through the same codegen that build and run use. A false example
  // or a trapping one is E0202 with its span (subtask 19). Any other reason is not a record.
  const ran = compile(buf, { module: options.module === true });
  if (!('wasm' in ran) && ran.code === 'E0202' && ran.span !== undefined) {
    return { code: 'E0202', span: ran.span };
  }
  return null;
}

// Returns the record line for the first lexical error in buf, or null when buf lexes.
export function lexRecord(buf: Buffer): string | null {
  const { error } = lex(buf);
  return error === null ? null : toJsonLine(lexDiagnostic(error));
}

function lexDiagnostic(error: LexError): Diagnostic {
  const record: Diagnostic = { code: error.code, span: { start: error.start, end: error.end } };
  if (error.fix !== undefined) {
    const { start, end, replacement } = error.fix;
    record.fix = { span: { start, end }, replacement };
  }
  return record;
}
