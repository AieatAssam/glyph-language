// The built-in diagnostic catalogue for `glyphc explain` (RFC 0112 D7).
// ponytail: a copy of spec/errors.json. Ceiling: the copy can drift from the file, and only the
// diag/v9-explain test catches it. Upgrade path: generate this file from spec/errors.json in the
// build once tools/ allows a build step. Until then the data must match the file exactly.
import type { Entry } from './explain.ts';

export const CATALOGUE: readonly Entry[] = [
  { code: 'E0001', message: 'invalid byte or character in source', meaning: 'invalid byte or character in source' },
  { code: 'E0002', message: 'non-canonical layout', meaning: 'non-canonical layout: a gap that is not the canonical gap' },
  { code: 'E0003', message: 'keyword where an identifier is required', meaning: 'keyword where an identifier is required' },
  { code: 'E0005', message: 'malformed text literal', meaning: 'malformed text literal: unknown escape or no closing quote' },
  { code: 'E0006', message: 'integer literal has a leading zero', meaning: 'an integer literal starts with 0 and has more digits' },
  { code: 'E0010', message: 'source file does not end in .gl', meaning: 'the path given is not a source file' },
  { code: 'E0100', message: 'unexpected token', meaning: 'the grammar does not accept this token at this position' },
  { code: 'E0200', message: 'type mismatch', meaning: 'an expression or signature has a type the rules reject' },
  { code: 'E0201', message: 'result function body does not return', meaning: 'a result function body can end without returning' },
  { code: 'E0202', message: 'example is false or traps', meaning: 'an example evaluates to false or traps' },
  { code: 'E0205', message: 'match has no arm for a tag of its type', meaning: "a match has no arm for one of the tags of its scrutinee's type" },
  { code: 'E0206', message: 'match arm tag is not of the type or is repeated', meaning: 'a match arm names a tag of another type, or a tag that another arm of the same match already names' },
  { code: 'E0300', message: 'duplicate or reserved name', meaning: 'a name is declared twice or is reserved' },
  { code: 'E0301', message: 'unknown name, or type or function used as value', meaning: 'unknown name, or type or function used as value' },
  { code: 'E0302', message: 'no main function', meaning: 'the program has no main function' },
  { code: 'E0303', message: 'assignment to a let or parameter', meaning: 'assignment to a let binding or a parameter' },
  { code: 'E0305', message: 'module missing, failing, has main, or cyclic', meaning: 'a use names a missing, failing, main-carrying or cyclic module' },
  { code: 'E0400', message: 'io effect in a function without io', meaning: 'io call or put in a function without io' },
  { code: 'E0500', message: 'integer literal is above the Int range', meaning: 'an integer literal is larger than 9223372036854775807' },
];
