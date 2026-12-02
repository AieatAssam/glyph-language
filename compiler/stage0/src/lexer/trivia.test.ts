// Tests for skipTrivia (RFC 0014 rules 3 to 5). Each case is one byte string; no file is read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { skipTrivia } from './trivia.ts';

const at = (text: string, pos = 0) => skipTrivia(Buffer.from(text, 'utf8'), pos);

test('CR LF is one line end of two bytes', () => {
  assert.deepEqual(at('\r\nx'), { pos: 2, lineEnds: [{ start: 0, end: 2 }] });
});

test('a lone LF is one line end of one byte', () => {
  assert.deepEqual(at('\nx'), { pos: 1, lineEnds: [{ start: 0, end: 1 }] });
});

test('// is not trivia: skipping stops at the first slash, and no line end is passed (RFC 0104 rule 5)', () => {
  assert.deepEqual(at('// abc\nx'), { pos: 0, lineEnds: [] });
});

test('a // after a token stops at its first slash, so the comment text is never skipped', () => {
  // "x //" : the space at 1 is skipped, and the slash at 2 is the token byte.
  assert.deepEqual(at('x // \n', 1), { pos: 2, lineEnds: [] });
});

test('a line end after a // is not passed, because the slash stopped the scan', () => {
  assert.deepEqual(at('//\r\nx'), { pos: 0, lineEnds: [] });
});

test('a line end at the end of the file is passed', () => {
  assert.deepEqual(at('a\n', 1), { pos: 2, lineEnds: [{ start: 1, end: 2 }] });
});

test('a CR LF at the end of the file is one two-byte line end', () => {
  assert.deepEqual(at('a\r\n', 1), { pos: 3, lineEnds: [{ start: 1, end: 3 }] });
});

test('spaces are skipped and produce no line end', () => {
  assert.deepEqual(at('   x'), { pos: 3, lineEnds: [] });
});

test('spaces around a line end are skipped, and the line end is recorded', () => {
  assert.deepEqual(at('  \n  x'), { pos: 5, lineEnds: [{ start: 2, end: 3 }] });
});

test('a tab is not skipped', () => {
  assert.deepEqual(at('\t// c\n'), { pos: 0, lineEnds: [] });
});

test('a lone CR is not skipped, because it is not a line end', () => {
  assert.deepEqual(at('\rx'), { pos: 0, lineEnds: [] });
});

test('a single slash is not a comment, and neither is a pair of them', () => {
  assert.deepEqual(at('//'), { pos: 0, lineEnds: [] });
  assert.deepEqual(at('/ 1'), { pos: 0, lineEnds: [] });
});

test('trivia stops at the first token byte and reports every line end before it', () => {
  // "a" LF, blank LF, "  " CR LF, then the token at byte 7.
  const text = 'a\n\n  \r\nlet';
  const r = at(text, 1);
  assert.equal(r.pos, text.indexOf('let'));
  assert.deepEqual(r.lineEnds, [
    { start: 1, end: 2 },
    { start: 2, end: 3 },
    { start: 5, end: 7 },
  ]);
});

test('the start position is honoured: bytes before pos are not read', () => {
  assert.deepEqual(at('x\n y', 1), { pos: 3, lineEnds: [{ start: 1, end: 2 }] });
});

test('an empty buffer, or a position at the end, gives the position back with no line ends', () => {
  assert.deepEqual(at(''), { pos: 0, lineEnds: [] });
  assert.deepEqual(at('ab', 2), { pos: 2, lineEnds: [] });
});
