// Tests for lexInt (RFC 0014 rule 8). Each case is one byte string; no file is read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lexInt } from './int.ts';
import { Kind } from './token.ts';

const at = (text: string, pos = 0) => lexInt(Buffer.from(text, 'utf8'), pos);

const int = (text: string, start = 0) => ({
  token: { kind: Kind.INT, start, end: start + Buffer.byteLength(text), text },
});

// The E0006 error for a literal with leading zeros, with its fix (RFC 0112 D4).
const zero = (start: number, end: number, replacement: string) => ({
  code: 'E0006',
  start,
  end,
  fix: { start, end, replacement },
});

test('0 is an integer literal with no error', () => {
  assert.deepEqual(at('0'), int('0'));
});

test('12 is an integer literal with no error', () => {
  assert.deepEqual(at('12'), int('12'));
});

test('9223372036854775807 is an integer literal; the range is the checker\'s job', () => {
  assert.deepEqual(at('9223372036854775807'), int('9223372036854775807'));
});

test('9223372036854775808 is still an integer literal; the lexer does no range check', () => {
  assert.deepEqual(at('9223372036854775808'), int('9223372036854775808'));
});

test('10 is an integer literal with no error (a zero after a non-zero digit is not a leading zero)', () => {
  assert.deepEqual(at('10'), int('10'));
});

test('the digits are recorded as written', () => {
  const r = at('1200');
  assert.ok('token' in r);
  assert.equal(r.token.text, '1200');
});

test('0 and 10 are integer literals with no error (RFC 0104 rule 8)', () => {
  assert.deepEqual(at('0'), int('0'));
  assert.deepEqual(at('10'), int('10'));
});

test('007 is E0006 over all three digits, with the fix 7 (RFC 0104 rule 8)', () => {
  assert.deepEqual(at('007'), {
    error: { code: 'E0006', start: 0, end: 3, fix: { start: 0, end: 3, replacement: '7' } },
  });
});

test('000 is E0006 over all three digits, with the fix 0', () => {
  assert.deepEqual(at('000'), {
    error: { code: 'E0006', start: 0, end: 3, fix: { start: 0, end: 3, replacement: '0' } },
  });
});

test('007 in main io{put 007} is E0006 at bytes 12 to 15, with that span as the fix span', () => {
  assert.deepEqual(at('main io{put 007}', 12), {
    error: { code: 'E0006', start: 12, end: 15, fix: { start: 12, end: 15, replacement: '7' } },
  });
});

test('the E0006 error carries no message: the words of a code are in spec/errors.json (RFC 0112 D1)', () => {
  const r = at('007');
  assert.ok('error' in r);
  assert.equal('message' in r.error, false);
  assert.equal('severity' in r.error, false);
});

test('00 is E0006 over both digits, with the fix 0 (one digit is kept)', () => {
  assert.deepEqual(at('00'), {
    error: { code: 'E0006', start: 0, end: 2, fix: { start: 0, end: 2, replacement: '0' } },
  });
});

test('0000 is E0006 with the fix 0, and 0012 with the fix 12', () => {
  assert.deepEqual(at('0000'), {
    error: { code: 'E0006', start: 0, end: 4, fix: { start: 0, end: 4, replacement: '0' } },
  });
  assert.deepEqual(at('0012'), {
    error: { code: 'E0006', start: 0, end: 4, fix: { start: 0, end: 4, replacement: '12' } },
  });
});

test('a leading zero then more digits and a letter is E0006 over the digits only', () => {
  assert.deepEqual(at('0012x'), {
    error: { code: 'E0006', start: 0, end: 4, fix: { start: 0, end: 4, replacement: '12' } },
  });
});

test('a literal ends at the first character that is not a digit', () => {
  assert.deepEqual(at('12+3'), int('12'));
});

test('a single 0 followed by a letter is the integer 0 and the letter is left for the next token', () => {
  assert.deepEqual(at('0x'), int('0'));
});

test('007 at bytes 12 to 15 of main io{put 007} gives the fix 7 over those bytes', () => {
  assert.deepEqual(at('main io{put 007}', 12), { error: zero(12, 15, '7') });
});

test('a literal read at a later position gives offsets from the start of the file', () => {
  assert.deepEqual(at('let 007', 4), {
    error: { code: 'E0006', start: 4, end: 7, fix: { start: 4, end: 7, replacement: '7' } },
  });
  assert.deepEqual(at('let 42', 4), int('42', 4));
});

test('a position at or past the end of the file is a caller error', () => {
  assert.throws(() => at('1', 1), RangeError);
});

test('a byte that is not an ASCII digit cannot start an integer', () => {
  assert.throws(() => at('a'), RangeError);
  assert.throws(() => at(' 1'), RangeError);
  assert.throws(() => at('-1'), RangeError);
});
