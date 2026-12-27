// Tests for the type of each item of a print list (RFC 0130 P2; subtasks 4 and 7). Each item is checked on its
// own: Int and Text are allowed, a Bool, an array or a declared value is E0200 at that item. The conformance
// rows are conformance/kernel/print-list-bool and conformance/kernel/print-list-text.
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

test('print 1,"a" passes: a Text item stands in a print list (RFC 0130 P2, subtask 7)', () => {
  assert.deepEqual(errors('main io{print 1,"a"}'), []);
});

test('print"sum=",3 passes: a text literal may lead a list (RFC 0130 subtask 7)', () => {
  assert.deepEqual(errors('main io{print"sum=",3}'), []);
});
