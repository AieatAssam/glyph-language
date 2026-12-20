// Tests for the gap check (RFC 0119 rules 1 and 2). A gap is the run of bytes between two tokens, or
// before the first or after the last. Each case is one byte string and one range.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { checkGap, scanGap } from './gap.ts';

const buf = (text: string) => Buffer.from(text, 'utf8');

test('one space between two word bytes is accepted', () => {
  assert.equal(checkGap(buf('a b'), 1, 2), null);
});

test('no gap around [ and ] in canonical layout, as in a[0]', () => {
  assert.equal(checkGap(buf('a[0]'), 1, 1), null);
  assert.equal(checkGap(buf('a[0]'), 3, 3), null);
});

test('no gap between a word and punctuation is canonical', () => {
  assert.equal(checkGap(buf('a(b'), 1, 1), null);
  assert.equal(checkGap(buf('a{'), 1, 1), null);
});

test('an empty gap between two word bytes is zero-length E0002, fixed by one space (RFC 0119 rule 2b)', () => {
  assert.deepEqual(checkGap(buf('a1'), 1, 1), {
    code: 'E0002', start: 1, end: 1, fix: { start: 1, end: 1, replacement: ' ' },
  });
});

test('a space before punctuation is accepted (RFC 0119 rule 1)', () => {
  assert.equal(checkGap(buf('a (b'), 1, 2), null);
});

test('two spaces between words are accepted (RFC 0119 rule 1)', () => {
  assert.equal(checkGap(buf('a  b'), 1, 3), null);
});

test('a line feed in a gap is accepted (RFC 0119 rule 1)', () => {
  assert.equal(checkGap(buf('{\nput'), 1, 2), null);
});

test('a space before the first token is accepted (RFC 0119 rule 1)', () => {
  assert.equal(checkGap(buf(' a'), 0, 1), null);
});

test('a line feed after the last token is accepted (RFC 0119 rule 1)', () => {
  assert.equal(checkGap(buf('a\n'), 1, 2), null);
});

test('a space beside | is accepted, as with any punctuation (RFC 0119 rule 1)', () => {
  assert.equal(checkGap(buf('A|B'), 1, 1), null);
  assert.equal(checkGap(buf('A |B'), 1, 2), null);
  assert.equal(checkGap(buf('A| B'), 2, 3), null);
});

test('an empty file has no gap', () => {
  assert.equal(checkGap(buf(''), 0, 0), null);
});

test('a tab in a gap is E0001 at the tab, not E0002', () => {
  assert.deepEqual(checkGap(buf('a\tb'), 1, 2), { code: 'E0001', start: 1, end: 2 });
});

test('a control character in a gap is E0001 at the first one, and it wins over a space', () => {
  assert.deepEqual(checkGap(buf('a \rb'), 1, 3), { code: 'E0001', start: 2, end: 3 });
});

test('scanGap takes spaces, line feeds and control characters, and stops at any other byte', () => {
  assert.equal(scanGap(buf('a \n\tb'), 1), 4);
  assert.equal(scanGap(buf('a(b'), 1), 1);
  assert.equal(scanGap(buf('a'), 1), 1);
});
