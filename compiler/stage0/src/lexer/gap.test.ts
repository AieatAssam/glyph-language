// Tests for the gap check (RFC 0104 rule 4). A gap is the run of bytes between two tokens, or
// before the first or after the last. Each case is one byte string and one range. The last tests
// run lex on whole programs, so the gap check is seen where the lexer calls it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { checkGap, scanGap } from './gap.ts';
import { lex } from './index.ts';

const buf = (text: string) => Buffer.from(text, 'utf8');

// An E0002 record for the gap start..end, with the fix replacement given.
const layout = (start: number, end: number, replacement: string) => ({
  code: 'E0002', start, end, fix: { span: { start, end }, replacement },
});

test('one space between two word bytes is the canonical gap', () => {
  assert.equal(checkGap(buf('a b'), 1, 2), null);
});

test('no gap between a word and punctuation is canonical', () => {
  assert.equal(checkGap(buf('a(b'), 1, 1), null);
  assert.equal(checkGap(buf('a{'), 1, 1), null);
});

test('a missing space between two word bytes is zero-length E0002, fixed by one space', () => {
  assert.deepEqual(checkGap(buf('a1'), 1, 1), layout(1, 1, ' '));
});

test('a space before punctuation is E0002 with empty replacement', () => {
  assert.deepEqual(checkGap(buf('a (b'), 1, 2), layout(1, 2, ''));
});

test('two spaces between words are E0002, fixed by one space', () => {
  assert.deepEqual(checkGap(buf('a  b'), 1, 3), layout(1, 3, ' '));
});

test('a line feed in a gap is E0002 with empty replacement', () => {
  assert.deepEqual(checkGap(buf('{\nput'), 1, 2), layout(1, 2, ''));
});

test('a space before the first token is E0002 with empty replacement', () => {
  assert.deepEqual(checkGap(buf(' a'), 0, 1), layout(0, 1, ''));
});

test('a line feed after the last token is E0002 with empty replacement', () => {
  assert.deepEqual(checkGap(buf('a\n'), 1, 2), layout(1, 2, ''));
});

test('an empty file has no gap', () => {
  assert.equal(checkGap(buf(''), 0, 0), null);
});

test('a tab in a gap is E0001 at the tab, not E0002', () => {
  assert.deepEqual(checkGap(buf('a\tb'), 1, 2), { code: 'E0001', start: 1, end: 2 });
});

test('a control character wins over a non-canonical gap, and it is the first one that counts', () => {
  assert.deepEqual(checkGap(buf('a \rb'), 1, 3), { code: 'E0001', start: 2, end: 3 });
});

test('scanGap takes spaces, line feeds and control characters, and stops at any other byte', () => {
  assert.equal(scanGap(buf('a \n\tb'), 1), 4);
  assert.equal(scanGap(buf('a(b'), 1), 1);
  assert.equal(scanGap(buf('a'), 1), 1);
});

test('main io{ LF put 1} gives E0002 at bytes 8 to 9, with empty replacement', () => {
  assert.deepEqual(lex(buf('main io{\nput 1}')).error, layout(8, 9, ''));
});

test('main io{put  1} gives E0002 at bytes 11 to 13, with replacement one space', () => {
  assert.deepEqual(lex(buf('main io{put  1}')).error, layout(11, 13, ' '));
});

test('main io{put 1put 2} gives zero-length E0002 at 13, with replacement one space', () => {
  assert.deepEqual(lex(buf('main io{put 1put 2}')).error, layout(13, 13, ' '));
});

test('main io{put (1)} gives E0002 at bytes 11 to 12, with empty replacement', () => {
  assert.deepEqual(lex(buf('main io{put (1)}')).error, layout(11, 12, ''));
});

test(' main io{} gives E0002 at bytes 0 to 1, with empty replacement', () => {
  assert.deepEqual(lex(buf(' main io{}')).error, layout(0, 1, ''));
});

test('main io{} followed by a line feed gives E0002 at bytes 9 to 10, with empty replacement', () => {
  assert.deepEqual(lex(buf('main io{}\n')).error, layout(9, 10, ''));
});

test('a tab in a gap of a program is E0001 at the tab', () => {
  assert.deepEqual(lex(buf('main io{put\t1}')).error, { code: 'E0001', start: 11, end: 12 });
});

test('the canonical form of a program has no lexical error', () => {
  assert.equal(lex(buf('main io{put 1}')).error, null);
  assert.equal(lex(buf('main io{put"x"}')).error, null);
  assert.equal(lex(buf('main io{if n<2{ret n}}')).error, null);
});
