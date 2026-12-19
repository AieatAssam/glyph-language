// The lexical and syntax part of `glyphc check` (RFC 0004 sections 2 and 3). A source file with a
// lexical or syntax error gets one JSON Lines record, for the first error, and check exits 1
// (main.ts).
//
// ponytail: lexical, syntax, program-pass (check/program.ts) errors, and the types, return and effect
// passes (check/types.ts, returns.ts, effects.ts) get a record. Ceiling: the record is the first error
// only, and the passes run on the whole tree, so a later pass's error earlier in the file wins by
// position. Upgrade path: RFC 0109 fixes the order of passes; then this file follows it.
import type { Buffer } from 'node:buffer';
import { compile } from './compile.ts';
import { toJsonLine, type Diagnostic } from './diagnostic.ts';
import { checkEffects } from './check/effects.ts';
import { checkExamples } from './check/examples.ts';
import { checkProgram } from './check/program.ts';
import { checkReturns } from './check/returns.ts';
import { checkTypes } from './check/types.ts';
import { firstReservedImport } from './modules/names.ts';
import { lex } from './lexer/index.ts';
import { parse } from './parser/index.ts';

// Returns the record line for the first lexical, syntax or checker error in buf, or null when buf
// passes. The reserved-name check of a `use` (RFC 0117 MD2) runs first after a clean parse, and
// stops the file. The program pass (RFC 0109 F6, B5, M1) runs next, on the parser's declarations.
// The types, return and effect passes run after it, and the earliest of their errors by position is
// the one returned.
export function checkRecord(buf: Buffer): string | null {
  const lexed = lexRecord(buf);
  if (lexed !== null) return lexed;
  const { tokens } = lex(buf);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) {
    return toJsonLine({ code: parsed.error.code, span: { start: parsed.error.start, end: parsed.error.end } });
  }
  const reserved = firstReservedImport(parsed.tree.uses);
  if (reserved !== null) {
    return toJsonLine({ code: 'E0300', span: { start: reserved.start, end: reserved.end } });
  }
  const eof = tokens[tokens.length - 1].start;
  const program = checkProgram(parsed.tree, eof);
  if (program !== null) return toJsonLine(program);
  const found: Diagnostic[] = [
    ...checkTypes(parsed.tree),
    ...checkReturns(parsed.tree),
    ...checkEffects(parsed.tree.decls),
  ];
  if (found.length > 0) {
    found.sort((a, b) => a.span.start - b.span.start);
    return toJsonLine(found[0]);
  }
  // C0: the examples are checked only when no other error is reported (EX2, subtask 12).
  const examples = checkExamples(parsed.tree);
  if (examples.length > 0) return toJsonLine(examples[0]);
  // EX3: then each example is run, through the same codegen that build and run use. A false example
  // or a trapping one is E0202 with its span (subtask 19). Any other reason is not a record.
  const ran = compile(buf);
  if (!('wasm' in ran) && ran.code === 'E0202' && ran.span !== undefined) {
    return toJsonLine({ code: 'E0202', span: ran.span });
  }
  return null;
}

// Returns the record line for the first lexical error in buf, or null when buf lexes.
export function lexRecord(buf: Buffer): string | null {
  const { error } = lex(buf);
  if (error === null) return null;
  const record: Diagnostic = { code: error.code, span: { start: error.start, end: error.end } };
  if (error.fix !== undefined) {
    const { start, end, replacement } = error.fix;
    record.fix = { span: { start, end }, replacement };
  }
  return toJsonLine(record);
}
