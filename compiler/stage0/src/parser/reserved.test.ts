// Tests for reserved names (RFC 0113 W3, RFC 0104 G3). `while`, `return`, `example` and `print` are
// keywords, so a binding, a parameter or a declaration that takes one of them is E0003 at the word.
// `wh`, `ret`, `ex` and `put` are plain names and are accepted. Offsets are bytes from 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from './index.ts';

const parseText = (text: string) => {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null);
  return parse(tokens);
};

const e0003 = (start: number, end: number) => ({ error: { code: 'E0003', start, end } });

// `let` name: "main io{" is 8 bytes, so `let` is at 8 to 11 and the name is at 12.
test('let while=1 is E0003 at while (W3)', () => {
  assert.deepEqual(parseText('main io{let while=1}'), e0003(12, 17));
});

test('let return=1 is E0003 at return (W3)', () => {
  assert.deepEqual(parseText('main io{let return=1}'), e0003(12, 18));
});

test('let example=1 is E0003 at example (W3)', () => {
  assert.deepEqual(parseText('main io{let example=1}'), e0003(12, 19));
});

test('let print=1 is E0003 at print (W3)', () => {
  assert.deepEqual(parseText('main io{let print=1}'), e0003(12, 17));
});

test('var while=1 is E0003 at while (W3)', () => {
  assert.deepEqual(parseText('main io{var while=1}'), e0003(12, 17));
});

// Parameter: "f(" is 2 bytes, so the parameter name is at 2.
test('a parameter named while is E0003 at while (W3)', () => {
  assert.deepEqual(parseText('f(while Int)Int{return 1}main io{}'), e0003(2, 7));
});

test('a parameter named return is E0003 at return (W3)', () => {
  assert.deepEqual(parseText('f(return Int)Int{return 1}main io{}'), e0003(2, 8));
});

test('a parameter named example is E0003 at example (W3)', () => {
  assert.deepEqual(parseText('f(example Int)Int{return 1}main io{}'), e0003(2, 9));
});

test('a parameter named print is E0003 at print (W3)', () => {
  assert.deepEqual(parseText('f(print Int)Int{return 1}main io{}'), e0003(2, 7));
});

// Declaration name: the declaration starts at byte 0.
test('a declaration named while is E0003 at while (W3)', () => {
  assert.deepEqual(parseText('while Int{return 1}main io{}'), e0003(0, 5));
});

test('a declaration named return is E0003 at return (W3)', () => {
  assert.deepEqual(parseText('return Int{return 1}main io{}'), e0003(0, 6));
});

test('a declaration named example is E0003 at example (W3)', () => {
  assert.deepEqual(parseText('example Int{return 1}main io{}'), e0003(0, 7));
});

test('a declaration named print is E0003 at print (W3)', () => {
  assert.deepEqual(parseText('print Int{return 1}main io{}'), e0003(0, 5));
});

// The old short spellings are names, so each one is accepted in every position above.
test('let wh, ret, ex and put bind names, with no error (W1, W3)', () => {
  const r = parseText('main io{let wh=1 let ret=2 let ex=3 let put=4 print wh+ret+ex+put}');
  assert.ok(!('error' in r), 'expected no syntax error');
});

test('a parameter named wh, ret, ex or put is accepted (W1)', () => {
  const r = parseText('f(wh Int,ret Int,ex Int,put Int)Int{return wh+ret+ex+put}main io{}');
  assert.ok(!('error' in r), 'expected no syntax error');
});

test('declarations named wh, ret, ex or put are accepted (W1)', () => {
  for (const name of ['wh', 'ret', 'ex', 'put']) {
    const r = parseText(`${name} Int{return 1}main io{}`);
    assert.ok(!('error' in r), `${name}: expected no syntax error`);
  }
});
