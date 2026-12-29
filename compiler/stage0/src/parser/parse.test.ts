// Tests for the walking-skeleton parser (RFC 0104 grammar, decl and print; RFC 0113 W2). Each case lexes a source
// text in canonical layout and parses it.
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

const PROGRAM = 'main io{print 1}';

test('the walking-skeleton program parses to one function whose body is one print of 1', () => {
  assert.deepEqual(parseText(PROGRAM), {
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
        end: PROGRAM.length,
      },
    },
  });
});

test('an empty block parses to a function with no call (RFC 0104 block)', () => {
  assert.deepEqual(parseText('main io{}'), {
    tree: { fn: { name: { text: 'main', start: 0, end: 4 }, body: null, start: 0, end: 9 } },
  });
});

test('a block that is not closed is E0100 at end of file', () => {
  assert.deepEqual(parseText('main io{'), { error: { code: 'E0100', start: 8, end: 8 } });
  assert.deepEqual(parseText('main io{print 1'), { error: { code: 'E0100', start: 15, end: 15 } });
});

test('a parameter list is E0100 at the opening parenthesis (G9)', () => {
  assert.deepEqual(parseText('main()io{}'), { error: { code: 'E0100', start: 4, end: 5 } });
});

test('the old fn spelling is E0100 at the name after fn (G12)', () => {
  assert.deepEqual(parseText('fn main()io{}'), { error: { code: 'E0100', start: 3, end: 7 } });
});

test('a missing io mark is E0100 at the opening brace', () => {
  assert.deepEqual(parseText('main{print 1}'), { error: { code: 'E0100', start: 4, end: 5 } });
});

test('a statement other than print is E0100 at its first token', () => {
  assert.deepEqual(parseText('main io{return 1}'), { error: { code: 'E0100', start: 8, end: 14 } });
});

test('a print with a name as its argument is E0100, since only an integer is accepted here', () => {
  assert.deepEqual(parseText('main io{print x}'), { error: { code: 'E0100', start: 14, end: 15 } });
});

test('a second print is E0100 at its print keyword', () => {
  assert.deepEqual(parseText('main io{print 1 print 2}'), { error: { code: 'E0100', start: 16, end: 21 } });
});

test('an empty file is E0100 at end of file, which is at offset 0', () => {
  assert.deepEqual(parseText(''), { error: { code: 'E0100', start: 0, end: 0 } });
});
