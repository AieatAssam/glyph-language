// Tests for match checking (RFC 0116 M1 to M5; subtask 10). Each case parses a source text with the
// real parser and lists the errors that checkTypes gives for it, as code and span.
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

test('a match with one arm per tag of a declared scrutinee passes (M1, M2, M3)', () => {
  assert.deepEqual(errors('type T{A|B}main io{match A{A{}B{}}}'), []);
});

test('M3: a tag with no arm is E0205 at the closing brace of the match', () => {
  assert.deepEqual(errors('type T{A|B}main io{match A{A{}}}'), [{ code: 'E0205', start: 30, end: 31 }]);
});

test('M2: a tag repeated in two arms is E0206 at the second tag', () => {
  assert.deepEqual(errors('type T{A}main io{match A{A{}A{}}}'), [{ code: 'E0206', start: 28, end: 29 }]);
});

test('M2: an arm tag of another type is E0206 at the tag, and the first type still needs its arms', () => {
  assert.deepEqual(errors('type T{A}type U{B}main io{match A{A{}B{}}}'), [{ code: 'E0206', start: 37, end: 38 }]);
});

test('M4: an arm with too few binders is E0200 at its tag', () => {
  assert.deepEqual(errors('type T{A(Int)}main io{match A(1){A{}}}'), [{ code: 'E0200', start: 33, end: 34 }]);
});

test('M4: an arm with a binder for a bare tag is E0200 at its tag', () => {
  assert.deepEqual(errors('type T{A}main io{match A{A(x){}}}'), [{ code: 'E0200', start: 25, end: 26 }]);
});

test('M5: a binder named twice in one arm is E0300 at the second binder', () => {
  assert.deepEqual(
    errors('type T{A(Int,Int)}main io{match A(1,2){A(x,x){}}}'),
    [{ code: 'E0300', start: 43, end: 44 }],
  );
});

test('M5: a binder named with a reserved name is E0300 at the binder (D3, B5)', () => {
  assert.deepEqual(errors('type T{A(Int)}main io{match A(1){A(Int){}}}'), [{ code: 'E0300', start: 35, end: 38 }]);
});

test('M5: assigning to a binder is E0303 at the target (B2)', () => {
  assert.deepEqual(errors('type T{A(Int)}main io{match A(1){A(n){n=2}}}'), [{ code: 'E0303', start: 38, end: 39 }]);
});

test('M5: a binder is a value of its field type, so print of it passes', () => {
  assert.deepEqual(errors('type T{A(Int)|B}main io{match A(1){A(n){print n}B{}}}'), []);
});

test('M1: a scrutinee that is not of a declared type is E0200 at the scrutinee', () => {
  assert.deepEqual(errors('type T{A}main io{match 1{A{}}}'), [{ code: 'E0200', start: 23, end: 24 }]);
});

test('M5: a binder is not visible after its arm', () => {
  assert.deepEqual(
    errors('type T{A(Int)}main io{match A(1){A(n){}}print n}'),
    [{ code: 'E0301', start: 46, end: 47 }],
  );
});
