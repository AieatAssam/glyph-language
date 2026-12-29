// Tests for the RFC 0104 walking-skeleton form, `NAME io{ print INT }`, with no fn keyword (RFC 0113 W2). The
// spans are counted by hand from byte 0 of each source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { compile } from '../compile.ts';
import { parse } from './parse.ts';

const parseText = (text: string) => {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null);
  return parse(tokens);
};

test('main io{print 1} parses to one function whose body is one print with the argument 1', () => {
  // main 0..4, io 5..7, { at 7, print 8..13, 1 at 14..15, } at 15.
  assert.deepEqual(parseText('main io{print 1}'), {
    tree: {
      fn: {
        name: { text: 'main', start: 0, end: 4 },
        body: {
          callee: { text: 'print', start: 8, end: 13 },
          arg: { text: '1', start: 14, end: 15 },
          start: 8,
          end: 15,
        },
        start: 0,
        end: 16,
      },
    },
  });
});

test('main io{} parses to a function with no call', () => {
  const r = parseText('main io{}');
  assert.ok('tree' in r);
  assert.equal(r.tree.fn.body, null);
  assert.deepEqual([r.tree.fn.start, r.tree.fn.end], [0, 9]);
});

test('a number where print belongs is E0100 at that number', () => {
  // main 0..4, io 5..7, { at 7, the 1 at 8..9.
  assert.deepEqual(parseText('main io{1}'), { error: { code: 'E0100', start: 8, end: 9 } });
});

test('an unclosed block is E0100 at end of file', () => {
  assert.deepEqual(parseText('main io{print 1'), { error: { code: 'E0100', start: 15, end: 15 } });
});

test('compile of main io{print 1} gives a module, so bin/glyphc run can print 1', () => {
  const compiled = compile(Buffer.from('main io{print 1}', 'utf8'));
  assert.ok('wasm' in compiled, 'reason' in compiled ? compiled.reason : '');
});
