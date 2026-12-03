// The lexical and syntax part of `glyphc check` (RFC 0004 sections 2 and 3). A source file with a
// lexical or syntax error gets one JSON Lines record, for the first error, and check exits 1
// (main.ts).
//
// ponytail: lexical, syntax and program-pass (check/program.ts) errors get a record. Ceiling: the
// types, return and effect passes (check/types.ts, returns.ts, effects.ts) are not wired, because
// they need the statement and expression trees of parser/ast.ts, which the parser does not build
// yet. Upgrade path: the parser stage that builds ast.ts, then wire those passes here.
import type { Buffer } from 'node:buffer';
import { toJsonLine, type Diagnostic } from './diagnostic.ts';
import { checkProgram } from './check/program.ts';
import { lex } from './lexer/index.ts';
import { parse } from './parser/index.ts';

// Returns the record line for the first lexical, syntax or program error in buf, or null when buf
// passes. The program pass (RFC 0109 F6, B5, M1) runs on the parser's declarations after a clean
// parse (C0). The types, return and effect passes need statement and expression trees, which the
// parser does not build yet (parser/ast.ts is the target shape), so they are not wired here.
export function checkRecord(buf: Buffer): string | null {
  const lexed = lexRecord(buf);
  if (lexed !== null) return lexed;
  const { tokens } = lex(buf);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) {
    return toJsonLine({ code: parsed.error.code, span: { start: parsed.error.start, end: parsed.error.end } });
  }
  const eof = tokens[tokens.length - 1].start;
  const program = checkProgram(parsed.tree, eof);
  return program === null ? null : toJsonLine(program);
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
