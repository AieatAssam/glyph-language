// Tests for the token kinds and spelling tables (RFC 0014 rules 7, 10 and 12; RFC 0113 W1; RFC 0116 L1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from './index.ts';
import {
  Kind,
  KEYWORDS,
  KEYWORD_KIND,
  PUNCTUATION,
  PUNCTUATION_KIND,
  keywordKind,
} from './token.ts';

// The fifteen keywords of RFC 0113 W1, in its order, then type and match (RFC 0116 L1), then use (RFC 0117).
const RFC_KEYWORDS = [
  'let', 'var', 'if', 'else', 'while', 'return', 'true', 'false', 'and', 'or', 'not', 'example', 'io',
  'print', 'fail', 'type', 'match', 'use',
];

// The seventeen punctuation tokens of RFC 0104 rule 10, then | (RFC 0116 L2).
const RFC_PUNCTUATION = [
  '(', ')', '{', '}', ',', '=', '==', '!=', '<', '<=', '>', '>=', '+', '-', '*', '/', '%', '|', '[', ']',
];

test('the keywords equal the RFC 0113 list plus type and match, in order', () => {
  assert.deepEqual([...KEYWORDS], RFC_KEYWORDS);
  assert.deepEqual(Object.keys(KEYWORD_KIND), RFC_KEYWORDS);
});

test('there are eighteen keyword kinds, one per keyword', () => {
  const kinds = RFC_KEYWORDS.map((word) => KEYWORD_KIND[word as keyof typeof KEYWORD_KIND]);
  assert.equal(kinds.length, 18);
  assert.equal(new Set(kinds).size, 18);
});

test('while, return, example, print and fail each have their own kind', () => {
  assert.equal(KEYWORD_KIND.while, Kind.KW_WHILE);
  assert.equal(KEYWORD_KIND.return, Kind.KW_RETURN);
  assert.equal(KEYWORD_KIND.example, Kind.KW_EXAMPLE);
  assert.equal(KEYWORD_KIND.print, Kind.KW_PRINT);
  assert.equal(KEYWORD_KIND.fail, Kind.KW_FAIL);
  const own = [Kind.KW_WHILE, Kind.KW_RETURN, Kind.KW_EXAMPLE, Kind.KW_PRINT, Kind.KW_FAIL];
  assert.equal(new Set(own).size, 5);
});

test('the punctuation spellings equal the RFC 0104 tokens plus | and, from RFC 0115 T1, [ and ], in order', () => {
  assert.deepEqual([...PUNCTUATION], RFC_PUNCTUATION);
  assert.deepEqual(Object.keys(PUNCTUATION_KIND), RFC_PUNCTUATION);
});

test('there are twenty punctuation kinds, one per token', () => {
  const kinds = RFC_PUNCTUATION.map((p) => PUNCTUATION_KIND[p as keyof typeof PUNCTUATION_KIND]);
  assert.equal(kinds.length, 20);
  assert.equal(new Set(kinds).size, 20);
});

test('every kind value is unique (rule 12): 43 kinds, no two equal', () => {
  const values = Object.values(Kind);
  assert.equal(values.length, 43);
  assert.equal(new Set(values).size, 43);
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

test('keywordKind is null for the words that are names now: put, wh, ret, ex and fn', () => {
  for (const word of ['put', 'wh', 'ret', 'ex', 'fn']) {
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

// lex/kw-* (RFC 0113 Conflicts 3 in the plan): each long spelling lexes as its own keyword kind.
test('lex/kw-while: while is KW_WHILE', () => {
  assert.deepEqual(lex(Buffer.from('while')).tokens[0], { kind: Kind.KW_WHILE, start: 0, end: 5 });
});

test('lex/kw-return: return is KW_RETURN', () => {
  assert.deepEqual(lex(Buffer.from('return')).tokens[0], { kind: Kind.KW_RETURN, start: 0, end: 6 });
});

test('lex/kw-example: example is KW_EXAMPLE', () => {
  assert.deepEqual(lex(Buffer.from('example')).tokens[0], { kind: Kind.KW_EXAMPLE, start: 0, end: 7 });
});

test('lex/kw-print: print is KW_PRINT', () => {
  assert.deepEqual(lex(Buffer.from('print')).tokens[0], { kind: Kind.KW_PRINT, start: 0, end: 5 });
});

test('let wh=1 lexes as KW_LET IDENT ASSIGN INT: wh is a name', () => {
  const kinds = lex(Buffer.from('let wh=1')).tokens.map((t) => t.kind);
  assert.deepEqual(kinds.slice(0, 4), [Kind.KW_LET, Kind.IDENT, Kind.ASSIGN, Kind.INT]);
});

test('use is KW_USE, and no keyword shares a kind with [ or ] (RFC 0117, RFC 0115 T1)', () => {
  assert.deepEqual(lex(Buffer.from('use')).tokens[0], { kind: Kind.KW_USE, start: 0, end: 3 });
  assert.notEqual(Kind.KW_USE, Kind.LBRACKET);
  assert.notEqual(Kind.KW_USE, Kind.RBRACKET);
});
