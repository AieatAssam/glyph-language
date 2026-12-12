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
  '(', ')', '{', '}', ',', '=', '==', '!=', '<', '<=', '>', '>=', '+', '-', '*', '/', '%', '[', ']',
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

test('put, fail, wh, ret and ex have their own kinds', () => {
  assert.equal(Kind.KW_PUT, KEYWORD_KIND.put);
  assert.equal(Kind.KW_FAIL, KEYWORD_KIND.fail);
  assert.equal(Kind.KW_WH, KEYWORD_KIND.wh);
  assert.equal(Kind.KW_RET, KEYWORD_KIND.ret);
  assert.equal(Kind.KW_EX, KEYWORD_KIND.ex);
});

test('the punctuation spellings equal the nineteen tokens (RFC 0104 rule 10, RFC 0115 T1), in order', () => {
  assert.deepEqual([...PUNCTUATION], RFC_PUNCTUATION);
  assert.deepEqual(Object.keys(PUNCTUATION_KIND), RFC_PUNCTUATION);
});

test('there are nineteen punctuation kinds, one per token', () => {
  const kinds = RFC_PUNCTUATION.map((p) => PUNCTUATION_KIND[p as keyof typeof PUNCTUATION_KIND]);
  assert.equal(kinds.length, 19);
  assert.equal(new Set(kinds).size, 19);
});

test('every kind value is unique (rule 12): 39 kinds, no two equal', () => {
  const values = Object.values(Kind);
  assert.equal(values.length, 39);
  assert.equal(new Set(values).size, 39);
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

test('keywordKind is null for the words RFC 0104 removed, which are identifiers', () => {
  for (const word of ['fn', 'while', 'return', 'example', 'print']) {
    assert.equal(keywordKind(word), null, word);
  }
});

test('keywordKind is null for a non-keyword, a capitalised keyword and an inherited name', () => {
  assert.equal(keywordKind('main'), null);
  assert.equal(keywordKind('Fn'), null);
  assert.equal(keywordKind('IO'), null);
  assert.equal(keywordKind('constructor'), null);
  assert.equal(keywordKind('toString'), null);
});
