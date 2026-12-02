// Tests for the types and literals pass (RFC 0109 T1, T3, T6, P1). Each case parses a source text
// with the real parser and lists the errors that checkTypes gives for it, as code and span.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { checkTypes } from './types.ts';

type Found = { code: string; start: number; end: number };

// Every types error for a source text, in source order.
function errors(text: string): Found[] {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null, text);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error(`parse failed in test: ${text}`);
  return checkTypes(parsed.tree).map((d) => ({ code: d.code, start: d.span.start, end: d.span.end }));
}

test('an Int literal at the largest value, or the smallest written as in T1, passes', () => {
  assert.deepEqual(errors('main io{put 9223372036854775807}'), []);
  assert.deepEqual(errors('main io{put-9223372036854775807-1}'), []);
});

test('an Int literal above the Int range is E0500 at the literal (T1), and no other error', () => {
  assert.deepEqual(errors('main io{put 9223372036854775808}'), [{ code: 'E0500', start: 12, end: 31 }]);
});

test('the range is checked before unary minus: put-9223372036854775808 is one E0500 at the literal', () => {
  assert.deepEqual(errors('main io{put-9223372036854775808}'), [{ code: 'E0500', start: 12, end: 31 }]);
});

test('a text literal as the whole argument of put passes (T3)', () => {
  assert.deepEqual(errors('main io{put "a"}'), []);
});

test('a text literal in a let is E0200 at the literal (T3)', () => {
  assert.deepEqual(errors('main io{let t="x"}'), [{ code: 'E0200', start: 14, end: 17 }]);
});

test('a text literal in parentheses under put is E0200 at the literal (T3)', () => {
  assert.deepEqual(errors('main io{put("a")}'), [{ code: 'E0200', start: 12, end: 15 }]);
});

test('a text literal in a return or an example is E0200 at the literal (T3)', () => {
  assert.deepEqual(errors('f Int{ret "x"}main io{}'), [{ code: 'E0200', start: 10, end: 13 }]);
  assert.deepEqual(errors('f Int{ret 1}ex 1=="a" main io{}'), [{ code: 'E0200', start: 18, end: 21 }]);
});

test('put of a Bool is E0200 at the expression (P1)', () => {
  assert.deepEqual(errors('main io{put true}'), [{ code: 'E0200', start: 12, end: 16 }]);
});

test('put of a comparison is E0200 at the whole comparison (P1)', () => {
  assert.deepEqual(errors('main io{put 1<2}'), [{ code: 'E0200', start: 12, end: 15 }]);
});

test('put of Int arithmetic and of a unary minus passes', () => {
  assert.deepEqual(errors('main io{put 1+2*3 put-7}'), []);
});

test('Int as a value is E0301 at the name (T6)', () => {
  assert.deepEqual(errors('main io{put Int}'), [{ code: 'E0301', start: 12, end: 15 }]);
});

test('Bool as a value in a let is E0301 at the name (T6)', () => {
  assert.deepEqual(errors('main io{let a=Bool}'), [{ code: 'E0301', start: 14, end: 18 }]);
});
