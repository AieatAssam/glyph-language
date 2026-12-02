// Tests for the walking-skeleton parser (RFC 0014 rule 13). Each case lexes a source text and parses it.
// Layout is canonical (RFC 0104 rule 4): no gap between punctuation and a word, no gap inside braces.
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

const PROGRAM = 'fn main()io{print(1)}';

test('the walking-skeleton program parses to one function with one call', () => {
  assert.deepEqual(parseText(PROGRAM), {
    tree: {
      fn: {
        name: { text: 'main', start: 3, end: 7 },
        body: {
          callee: { text: 'print', start: 12, end: 17 },
          arg: { text: '1', start: 18, end: 19 },
          start: 12,
          end: 20,
        },
        start: 0,
        end: PROGRAM.length,
      },
    },
  });
});

test('a trailing LF changes no tree, and a trailing CR LF is E0001 at the CR (RFC 0048 rule 3)', () => {
  const plain = parseText(PROGRAM);
  assert.deepEqual(parseText(PROGRAM + '\n'), plain);
  assert.deepEqual(lex(Buffer.from(PROGRAM + '\r\n', 'utf8')).error, { code: 'E0001', start: 21, end: 22 });
});

test('an empty block parses to a function with no call (RFC 0048)', () => {
  assert.deepEqual(parseText('fn main()io{}'), {
    tree: { fn: { name: { text: 'main', start: 3, end: 7 }, body: null, start: 0, end: 13 } },
  });
});

test('a space inside an empty block is E0002 at the space, since layout is canonical (RFC 0104 rule 4)', () => {
  assert.deepEqual(lex(Buffer.from('fn main()io{ }', 'utf8')).error, {
    code: 'E0002',
    start: 12,
    end: 13,
    fix: { span: { start: 12, end: 13 }, replacement: '' },
  });
});

test('a block that is not closed is E0100 at end of file (RFC 0048)', () => {
  assert.deepEqual(parseText('fn main()io{'), { error: { code: 'E0100', start: 12, end: 12 } });
});

test('a missing io effect is E0100 at the opening brace', () => {
  assert.deepEqual(parseText('fn main(){print(1)}'), {
    error: { code: 'E0100', start: 9, end: 10 },
  });
});

test('a missing closing brace is E0100 at end of file', () => {
  const text = 'fn main()io{print(1)';
  assert.deepEqual(parseText(text), { error: { code: 'E0100', start: text.length, end: text.length } });
});

test('an unbalanced closing parenthesis after the body is E0100 at that token', () => {
  assert.deepEqual(parseText('fn main()io{print(1)})'), {
    error: { code: 'E0100', start: 21, end: 22 },
  });
});

test('a name as the argument is E0100, since only an integer is accepted here', () => {
  assert.deepEqual(parseText('fn main()io{print(x)}'), {
    error: { code: 'E0100', start: 18, end: 19 },
  });
});

test('an empty file is E0100 at end of file, which is at offset 0', () => {
  assert.deepEqual(parseText(''), { error: { code: 'E0100', start: 0, end: 0 } });
});

test('a second statement is E0100 at its first token', () => {
  assert.deepEqual(parseText('fn main()io{print(1)print(2)}'), {
    error: { code: 'E0100', start: 20, end: 25 },
  });
});

test('the arrow form of a result type is E0100 at the minus sign', () => {
  assert.deepEqual(parseText('fn main()->Int{print(1)}'), {
    error: { code: 'E0100', start: 9, end: 10 },
  });
});
