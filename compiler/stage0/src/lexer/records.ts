// Lexical errors as RFC 0112 diagnostic records (RFC 0014 subtask 10; RFC 0112 D1 to D3). A LexError
// from source.ts (or from lex) becomes a Diagnostic with its code and byte span, and its JSON Lines
// form comes from toJsonLine in diagnostic.ts. A record carries no words: the words of a code are in
// spec/errors.json, and `glyphc explain` prints them (RFC 0112 D7).
import { toJsonLine, type Diagnostic } from '../diagnostic.ts';
import type { LexError } from './source.ts';

// Returns the record for one lexical error. The fix, when the error has one, is carried over.
export function lexErrorRecord(error: LexError): Diagnostic {
  const record: Diagnostic = { code: error.code, span: { start: error.start, end: error.end } };
  if (error.fix !== undefined) record.fix = error.fix;
  return record;
}

// Returns the record for one lexical error as one JSON line, with no line feed.
export function lexErrorLine(error: LexError): string {
  return toJsonLine(lexErrorRecord(error));
}
