// Tests for the `let` and `var` check in the RFC 0104 body of parse.ts (G3). A keyword in the name
// position is E0003 at the keyword. A name that is an identifier falls through to the body rule,
// which still gives E0100 at the `let`, since no binding statement is parsed here yet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from './parse.ts';

const parseText = (text: string) => {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null);
  return parse(tokens);
};

test('main io{let let=1} gives E0003 at the second let, the bound name (G3)', () => {
  // main 0..4, io 5..7, { at 7, first let 8..11, second let 12..15.
  assert.deepEqual(parseText('main io{let let=1}'), { error: { code: 'E0003', start: 12, end: 15 } });
});

test('main io{var io=1} gives E0003 at io, the name after var (G3)', () => {
  assert.deepEqual(parseText('main io{var io=1}'), { error: { code: 'E0003', start: 12, end: 14 } });
});

test('main io{let x=1} keeps E0100 at the let, since no binding statement is parsed yet', () => {
  assert.deepEqual(parseText('main io{let x=1}'), { error: { code: 'E0100', start: 8, end: 11 } });
});
