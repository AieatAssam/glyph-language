// Tests for the stable addresses (RFC 0109 A1): a declaration is <file>::<name>, and its examples are
// <file>::<name>#<n> in source order. The addresses are keys of the checker's table only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { symbolTable } from './addresses.ts';

function treeOf(text: string) {
  const parsed = parse(lex(Buffer.from(text, 'utf8')).tokens);
  if (!('tree' in parsed)) assert.fail(`expected a tree for ${text}`);
  return parsed.tree;
}

test('a declaration and its examples have stable addresses, examples numbered from 1 (A1)', () => {
  const table = symbolTable(treeOf('sq(n Int)Int{return n*n}example sq(3)==9 example sq(1)==1 main io{}'), 'glyph/x.gl');
  assert.deepEqual(
    [...table.keys()],
    ['glyph/x.gl::sq', 'glyph/x.gl::sq#1', 'glyph/x.gl::sq#2', 'glyph/x.gl::main'],
  );
});

test('a declaration with no examples has only its own address (A1)', () => {
  assert.deepEqual([...symbolTable(treeOf('main io{}'), 'x.gl').keys()], ['x.gl::main']);
});

// RFC 0116 A1: a type is <file>::<Name> and a tag is <file>::<Tag>, as declarations are.
test('a type is addressed by its name and each tag by its own name (RFC 0116 A1)', () => {
  const table = symbolTable(treeOf('type Shape{Circle(Int)|Rect(Int,Int)}main io{}'), 'x.gl');
  assert.deepEqual(
    [...table.keys()].sort(),
    ['x.gl::Circle', 'x.gl::Rect', 'x.gl::Shape', 'x.gl::main'],
  );
});

test('a type entry spans its declaration, and a tag entry spans its alternative (RFC 0116 A1)', () => {
  const table = symbolTable(treeOf('type T{A|B(Bool)}'), 'x.gl');
  assert.deepEqual(table.get('x.gl::T'), { start: 0, end: 17 });
  assert.deepEqual(table.get('x.gl::A'), { start: 7, end: 8 });
  assert.deepEqual(table.get('x.gl::B'), { start: 9, end: 16 });
});

test('a bare tag without fields has an address of its own (RFC 0116 A1, D1)', () => {
  const table = symbolTable(treeOf('type Dir{N|E}main io{}'), 'x.gl');
  assert.ok(table.has('x.gl::N') && table.has('x.gl::E'));
});

test('a type, its tags and a function each keep their own key in one file (F6)', () => {
  // A repeated name fails the program pass (E0300) before addresses are built, so here every name is
  // distinct and all four keys are kept.
  const table = symbolTable(treeOf('type T{A}f{}main io{}'), 'x.gl');
  assert.equal(table.size, 4);
});

test('an example entry spans from example to the end of its expression (A1, EX3)', () => {
  // f Int{return 1}example 1==2: the example keyword is at bytes 15 to 22, its expression ends at 27.
  const table = symbolTable(treeOf('f Int{return 1}example 1==2 main io{print f()}'), 'x.gl');
  assert.deepEqual(table.get('x.gl::f#1'), { start: 15, end: 27 });
});
