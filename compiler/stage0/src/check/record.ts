// The record for one checker error (RFC 0109; RFC 0004 section 2). lexer/records.ts takes lexical
// codes only, so the checker builds its records here. Any E0200 to E0500 code is built the same way.
import type { Diagnostic } from '../diagnostic.ts';

export function checkError(e: { code: string; start: number; end: number }): Diagnostic {
  return { code: e.code, span: { start: e.start, end: e.end } };
}
