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
  const table = symbolTable(treeOf('sq(n Int)Int{ret n*n}ex sq(3)==9 ex sq(1)==1 main io{}'), 'glyph/x.gl');
  assert.deepEqual(
    [...table.keys()],
    ['glyph/x.gl::sq', 'glyph/x.gl::sq#1', 'glyph/x.gl::sq#2', 'glyph/x.gl::main'],
  );
});

test('a declaration with no examples has only its own address (A1)', () => {
  assert.deepEqual([...symbolTable(treeOf('main io{}'), 'x.gl').keys()], ['x.gl::main']);
});

test('an example entry spans from ex to the end of its expression (A1, EX3)', () => {
  const table = symbolTable(treeOf('f Int{ret 1}ex 1==2 main io{put f()}'), 'x.gl');
  assert.deepEqual(table.get('x.gl::f#1'), { start: 12, end: 19 });
});
