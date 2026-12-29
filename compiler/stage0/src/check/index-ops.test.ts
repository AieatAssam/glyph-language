// Tests for indexing and the operators on arrays (RFC 0115 A4, A5, A7 for indexing, M2, M3; subtask 6).
// Each case parses a source text and lists the type errors as code and span. The conformance rows are
// conformance/arrays/err-index-type and err-eq.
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

test('a[i] on an Int name is E0200 at the name', () => {
  // main io{var a=1 print a[0]}: a at bytes 22 to 23.
  assert.deepEqual(errors('main io{var a=1 print a[0]}'), [{ code: 'E0200', start: 22, end: 23 }]);
});

test('a[i] with an Int index passes; a Bool index is E0200 at the index (A4, A7)', () => {
  assert.deepEqual(errors('main io{var a=arr()print a[0]}'), []);
  // main io{var a=arr()print a[true]}: true at bytes 27 to 31 (conformance/arrays/err-index-type).
  assert.deepEqual(errors('main io{var a=arr()print a[true]}'), [{ code: 'E0200', start: 27, end: 31 }]);
});

test('a[i] on an unknown name is E0301 at the name, and the index is still checked', () => {
  // main io{print b[true]}: b at bytes 14 to 15 is unknown; true at 16 to 20.
  assert.deepEqual(errors('main io{print b[true]}'), [
    { code: 'E0301', start: 14, end: 15 },
    { code: 'E0200', start: 16, end: 20 },
  ]);
});

test('a[i] has type Int, so it can be an operand of +', () => {
  assert.deepEqual(errors('main io{var a=arr()print a[0]+1}'), []);
});

test('a[i]=x with an Int index and value passes (A5)', () => {
  assert.deepEqual(errors('main io{var a=arr()push(a,4)a[0]=5 print a[0]}'), []);
});

test('a[i]=x on a let array is never E0303: the contents change, not the name (M2)', () => {
  assert.deepEqual(errors('main io{let a=arr()push(a,1)a[0]=2}'), []);
});

test('a[i]=x on a parameter array is never E0303 (M2)', () => {
  assert.deepEqual(errors('add1(a[Int]){a[0]=1}main io{var a=arr()add1(a)}'), []);
});

test('a[i]=x on an Int name is E0200 at the name', () => {
  // main io{var a=1 a[0]=2}: a at bytes 16 to 17.
  assert.deepEqual(errors('main io{var a=1 a[0]=2}'), [{ code: 'E0200', start: 16, end: 17 }]);
});

test('a[i]=x with a Bool index is E0200 at the index, and a Bool value is E0200 at the value', () => {
  // main io{var a=arr()a[true]=false}: true at bytes 21 to 25, false at 27 to 32.
  assert.deepEqual(errors('main io{var a=arr()a[true]=false}'), [
    { code: 'E0200', start: 21, end: 25 },
    { code: 'E0200', start: 27, end: 32 },
  ]);
});

test('a[i]=x on a let name holding Int is E0200 at the name, not E0303', () => {
  assert.deepEqual(errors('main io{let a=1 a[0]=2}'), [{ code: 'E0200', start: 16, end: 17 }]);
});

test('a=... to a let array is still E0303 at the name (M2)', () => {
  // main io{let a=arr()a=arr()}: a at bytes 19 to 20.
  assert.deepEqual(errors('main io{let a=arr()a=arr()}'), [{ code: 'E0303', start: 19, end: 20 }]);
});

test('let a=arr() then push(a,2) raises nothing (M2)', () => {
  assert.deepEqual(errors('main io{let a=arr()push(a,2)}'), []);
});

test('== on arrays is E0200 at the operator (M3, conformance/arrays/err-eq)', () => {
  // main io{var a=arr()print a==a}: == at bytes 26 to 28.
  assert.deepEqual(errors('main io{var a=arr()print a==a}'), [{ code: 'E0200', start: 26, end: 28 }]);
});

test('!= on arrays is E0200 at the operator (M3)', () => {
  // main io{var a=arr()print a!=a}: != at bytes 26 to 28.
  assert.deepEqual(errors('main io{var a=arr()print a!=a}'), [{ code: 'E0200', start: 26, end: 28 }]);
});
