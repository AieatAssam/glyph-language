// The lexical, syntax, program, types and returns part of `glyphc check` (RFC 0004 sections 2 and 3). A
// source file with an error gets one JSON Lines record, for the first error, and check exits 1 (main.ts).
//
// The program pass (check/program.ts, RFC 0109 F6, M1), the types pass (check/types.ts, RFC 0109 T1,
// T3, T6, P1) and the return analysis (check/returns.ts, RFC 0109 F3) run on a file that parses. Their
// records are sorted by byte offset, and the first one is the record, so a parse error still stops the
// file before the passes (C0).
//
// ponytail: only the program, types and returns passes are checked after the parser. Ceiling: no effect
// rule yet. Upgrade path: the effects pass (subtask 11) adds its pass after these, one error kind at a
// time.
//
// The E0006 fix is worked out in lexer/int.ts and carried on the LexError (RFC 0112 D4).
import type { Buffer } from 'node:buffer';
import { toJsonLine, type Diagnostic } from './diagnostic.ts';
import { checkProgram } from './check/program.ts';
import { checkReturns } from './check/returns.ts';
import { checkTypes } from './check/types.ts';
import { lex } from './lexer/index.ts';
import { parse } from './parser/index.ts';

// Returns the record line for the first lexical, syntax or checker error in buf, or null when buf
// passes. The syntax part uses the full RFC 0104 parser (parser/index.ts), so G6 and G9 give their
// positions. compile.ts still reads the walking-skeleton parser (parser/parse.ts) for `run` and `build`.
export function checkRecord(buf: Buffer): string | null {
  const lexed = lexRecord(buf);
  if (lexed !== null) return lexed;
  const { tokens } = lex(buf);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) {
    return toJsonLine({ code: parsed.error.code, span: { start: parsed.error.start, end: parsed.error.end } });
  }
  // The end-of-file token is the last token; a missing main is reported there (M1).
  const eof = tokens[tokens.length - 1].start;
  const found: Diagnostic[] = [
    checkProgram(parsed.tree, eof),
    ...checkTypes(parsed.tree),
    ...checkReturns(parsed.tree),
  ]
    .filter((d): d is Diagnostic => d !== null)
    .sort((a, b) => a.span.start - b.span.start);
  return found.length === 0 ? null : toJsonLine(found[0]);
}

// Returns the record line for the first lexical error in buf, or null when buf lexes.
export function lexRecord(buf: Buffer): string | null {
  const { error } = lex(buf);
  if (error === null) return null;
  const record: Diagnostic = { code: error.code, span: { start: error.start, end: error.end } };
  if (error.fix !== undefined) {
    record.fix = error.fix;
  }
  return toJsonLine(record);
}
