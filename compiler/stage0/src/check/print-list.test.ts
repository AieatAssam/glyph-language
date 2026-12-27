// Tests for the type of each item of a print list (RFC 0130 P2; subtask 4). Each item is checked on its
// own: Int is allowed, a Bool, an array or a declared value is E0200 at that item, and a text literal in
// a list is E0200 at the literal until subtask 7 (RFC 0130 Conflicts 1). The conformance row is
// conformance/kernel/print-list-bool.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { checkTypes } from './types.ts';

type Found = { code: string; start: number; end: number };

function errors(text: string): Found[] {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null, text);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error(`parse failed in test: ${text}`);
  return checkTypes(parsed.tree).map((d) => ({ code: d.code, start: d.span.start, end: d.span.end }));
}

test('print of a list of Int items passes (RFC 0130 P2)', () => {
  assert.deepEqual(errors('main io{print 1,2}'), []);
});

test('print 1,1<2 is E0200 at the comparison item, bytes 16 to 19 (P2)', () => {
  // main io{print 1,1<2}: the second item is 1<2 at bytes 16 to 19.
  assert.deepEqual(errors('main io{print 1,1<2}'), [{ code: 'E0200', start: 16, end: 19 }]);
});

test('print 1,a where a is an array is E0200 at a (P2, A7)', () => {
  // main io{var a=arr()print 1,a}: a is at bytes 27 to 28.
  assert.deepEqual(errors('main io{var a=arr()print 1,a}'), [{ code: 'E0200', start: 27, end: 28 }]);
});

test('print 1,A where A is a declared value is E0200 at A (P2, V4)', () => {
  // type T{A}main io{print 1,A}: A is at bytes 25 to 26.
  assert.deepEqual(errors('type T{A}main io{print 1,A}'), [{ code: 'E0200', start: 25, end: 26 }]);
});

test('print 1,"a" is E0200 at the text literal until RFC 0130 subtask 7 (T3, Conflicts 1)', () => {
  // main io{print 1,"a"}: the literal is at bytes 16 to 19.
  assert.deepEqual(errors('main io{print 1,"a"}'), [{ code: 'E0200', start: 16, end: 19 }]);
});
