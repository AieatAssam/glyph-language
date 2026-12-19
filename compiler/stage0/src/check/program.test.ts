// Tests for the program pass (RFC 0109 F6, B5, M1). Each case parses a source text and checks the
// record that checkProgram gives for it. No file is read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse, type Program } from '../parser/index.ts';
import { checkProgram, type ProgramOptions } from './program.ts';

// The record for a source text, as code and span. Null when the program passes.
function check(text: string, options: ProgramOptions = {}): { code: string; start: number; end: number } | null {
  const { tokens } = lex(Buffer.from(text, 'utf8'));
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error(`parse failed in test: ${text}`);
  const tree: Program = parsed.tree;
  const eof = tokens[tokens.length - 1].start;
  const d = checkProgram(tree, eof, options);
  return d === null ? null : { code: d.code, start: d.span.start, end: d.span.end };
}

test('a program with one main and no parameters or result passes', () => {
  assert.equal(check('main io{print 1}'), null);
});

test('a second function with the same name is E0300 at the second name', () => {
  assert.deepEqual(check('add Int{return 1}add Int{return 2}main io{}'), { code: 'E0300', start: 17, end: 20 });
});

test('a second main is E0300 at its name', () => {
  assert.deepEqual(check('main io{}main io{}'), { code: 'E0300', start: 9, end: 13 });
});

test('a program with no main is E0302 at the end-of-file offset', () => {
  assert.deepEqual(check('f{}'), { code: 'E0302', start: 3, end: 3 });
});

test('main with a parameter is E0200 at main', () => {
  assert.deepEqual(check('main(n Int)io{}'), { code: 'E0200', start: 0, end: 4 });
});

test('main with a result is E0200 at main', () => {
  assert.deepEqual(check('main Int{return 1}'), { code: 'E0200', start: 0, end: 4 });
});

test('a function named with a reserved name is E0300 at the name', () => {
  for (const name of ['Int', 'Bool', 'Byte', 'byte', 'int']) {
    assert.deepEqual(check(`${name}{}main io{}`), { code: 'E0300', start: 0, end: name.length }, name);
  }
});

test('declaration order does not matter: main may come first, and later functions are checked too', () => {
  assert.equal(check('main io{}f{}'), null);
});

test('the earliest error is the one returned, when a duplicate comes before a missing main', () => {
  assert.deepEqual(check('f{}f{}'), { code: 'E0300', start: 3, end: 4 });
});

// RFC 0116 D3: type names, tags and function names share one namespace (F6).
test('a type name equal to an earlier tag is E0300 at the type name', () => {
  assert.deepEqual(check('type T{A}type A{B}main io{}'), { code: 'E0300', start: 14, end: 15 });
});

test('a tag repeated within one type is E0300 at the second tag', () => {
  assert.deepEqual(check('type T{A|A}main io{}'), { code: 'E0300', start: 9, end: 10 });
});

test('a tag repeated across two types is E0300 at the second tag', () => {
  assert.deepEqual(check('type T{A}type U{A}main io{}'), { code: 'E0300', start: 16, end: 17 });
});

test('a tag named like an earlier function is E0300 at the tag', () => {
  assert.deepEqual(check('f{}type T{f}main io{}'), { code: 'E0300', start: 10, end: 11 });
});

test('a type named like an earlier function is E0300 at the type name', () => {
  assert.deepEqual(check('f{}type f{A}main io{}'), { code: 'E0300', start: 8, end: 9 });
});

test('a second type with the same name is E0300 at the second name', () => {
  assert.deepEqual(check('type T{A}type T{B}main io{}'), { code: 'E0300', start: 14, end: 15 });
});

test('a type named with a reserved name is E0300 at the name (B5)', () => {
  assert.deepEqual(check('type Int{A}main io{}'), { code: 'E0300', start: 5, end: 8 });
});

test('a tag named with a reserved name is E0300 at the tag (B5)', () => {
  assert.deepEqual(check('type T{Bool}main io{}'), { code: 'E0300', start: 7, end: 11 });
});

test('distinct type names and tags, with main, pass', () => {
  assert.equal(check('type T{A|B}type U{C(Int)}main io{}'), null);
});

// RFC 0117 MD5: a module has no main, so the missing-main check (M1) does not apply to it.
test('module: f(a Int)Int{return a+1} checked as a module gives no record', () => {
  assert.equal(check('f(a Int)Int{return a+1}', { module: true }), null);
});

test('module: a main declared in it is E0300 at main, not E0302 or E0200', () => {
  assert.deepEqual(check('main io{}', { module: true }), { code: 'E0300', start: 0, end: 4 });
  assert.deepEqual(check('main(n Int)io{}', { module: true }), { code: 'E0300', start: 0, end: 4 });
});

test('module: a reserved name and a duplicate are still E0300 (MD5 keeps F6 and B5)', () => {
  assert.deepEqual(check('Int{}', { module: true }), { code: 'E0300', start: 0, end: 3 });
  assert.deepEqual(check('f{}f{}', { module: true }), { code: 'E0300', start: 3, end: 4 });
});
