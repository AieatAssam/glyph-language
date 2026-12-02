// Tests for the token kinds and spelling tables (RFC 0014 rules 7, 10 and 12; RFC 0104 rule 7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Kind,
  KEYWORDS,
  KEYWORD_KIND,
  PUNCTUATION,
  PUNCTUATION_KIND,
  keywordKind,
} from './token.ts';

// The fifteen keywords of RFC 0104 rule 7, in its order.
const RFC_KEYWORDS = [
  'let', 'var', 'if', 'else', 'wh', 'ret', 'true', 'false', 'and', 'or', 'not', 'ex', 'io', 'put', 'fail',
];

const RFC_PUNCTUATION = [
  '(', ')', '{', '}', ',', '=', '==', '!=', '<', '<=', '>', '>=', '+', '-', '*', '/', '%',
];

test('the keywords equal the RFC 0104 list, in order', () => {
  assert.deepEqual([...KEYWORDS], RFC_KEYWORDS);
  assert.deepEqual(Object.keys(KEYWORD_KIND), RFC_KEYWORDS);
});

test('there are fifteen keyword kinds, one per keyword', () => {
  const kinds = RFC_KEYWORDS.map((word) => KEYWORD_KIND[word as keyof typeof KEYWORD_KIND]);
  assert.equal(kinds.length, 15);
  assert.equal(new Set(kinds).size, 15);
});

test('put, fail, wh, ret and ex each have their own keyword kind, not an identifier', () => {
  assert.equal(keywordKind('put'), Kind.KW_PUT);
  assert.equal(keywordKind('fail'), Kind.KW_FAIL);
  assert.equal(keywordKind('wh'), Kind.KW_WH);
  assert.equal(keywordKind('ret'), Kind.KW_RET);
  assert.equal(keywordKind('ex'), Kind.KW_EX);
});

test('fn, while, return, example and print are not keywords (RFC 0104 rule 7)', () => {
  for (const word of ['fn', 'while', 'return', 'example', 'print']) {
    assert.equal(keywordKind(word), null, word);
    assert.equal(word in KEYWORD_KIND, false, word);
  }
});

test('the punctuation spellings equal the seventeen RFC 0104 rule 10 tokens, in order', () => {
  assert.deepEqual([...PUNCTUATION], RFC_PUNCTUATION);
  assert.deepEqual(Object.keys(PUNCTUATION_KIND), RFC_PUNCTUATION);
});

test('there are seventeen punctuation kinds, one per token', () => {
  const kinds = RFC_PUNCTUATION.map((p) => PUNCTUATION_KIND[p as keyof typeof PUNCTUATION_KIND]);
  assert.equal(kinds.length, 17);
  assert.equal(new Set(kinds).size, 17);
});

test('every kind value is unique (rule 12): 37 kinds, no two equal', () => {
  const values = Object.values(Kind);
  assert.equal(values.length, 37);
  assert.equal(new Set(values).size, 37);
});

test('the keyword and punctuation kinds are all members of Kind', () => {
  const all = new Set<number>(Object.values(Kind));
  for (const kind of [...Object.values(KEYWORD_KIND), ...Object.values(PUNCTUATION_KIND)]) {
    assert.ok(all.has(kind), `kind ${kind} is not in Kind`);
  }
});

test('the five other kinds are IDENT, INT, TEXT, NEWLINE and EOF', () => {
  const others = [Kind.IDENT, Kind.INT, Kind.TEXT, Kind.NEWLINE, Kind.EOF];
  assert.equal(new Set(others).size, 5);
  const keywordAndPunct = new Set<number>([
    ...Object.values(KEYWORD_KIND),
    ...Object.values(PUNCTUATION_KIND),
  ]);
  for (const kind of others) {
    assert.equal(keywordAndPunct.has(kind), false);
  }
});

test('keywordKind maps each lowercase keyword to its own kind', () => {
  for (const word of RFC_KEYWORDS) {
    assert.equal(keywordKind(word), KEYWORD_KIND[word as keyof typeof KEYWORD_KIND], word);
  }
});

test('keywordKind is null for a non-keyword, a capitalised keyword and an inherited name', () => {
  assert.equal(keywordKind('main'), null);
  assert.equal(keywordKind('Fn'), null);
  assert.equal(keywordKind('IO'), null);
  assert.equal(keywordKind('constructor'), null);
  assert.equal(keywordKind('toString'), null);
});
