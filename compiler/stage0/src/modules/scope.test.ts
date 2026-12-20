// Tests for the scope of a file (RFC 0117 MD3, MD4, MD9). The trees are parsed from in-memory text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { type Program, parse } from '../parser/index.ts';
import { buildScope, type Module, type Scope } from './scope.ts';

function tree(src: string): Program {
  const parsed = parse(lex(Buffer.from(src, 'utf8')).tokens);
  if (!('tree' in parsed)) throw new Error(`does not parse: ${src}`);
  return parsed.tree;
}

// One module per `use` line of entry, in source order, read from the matching text in sources.
// Each module's file is NAME.gl.
function modulesOf(entry: Program, sources: string[]): Module[] {
  return entry.uses.map((use, i) => ({ use, file: `${use.name.text}.gl`, tree: tree(sources[i]) }));
}

function scopeOf(file: string, src: string, sources: string[]) {
  const entry = tree(src);
  return buildScope(file, entry, modulesOf(entry, sources));
}

test('use a, where a declares f and the entry declares f: E0300 at the entry\'s f (MD4)', () => {
  const got = scopeOf('main.gl', 'use a f(x Int)Int{return x}main io{}', ['f(a Int)Int{return a}']);
  assert.deepEqual(got, { code: 'E0300', start: 6, end: 7 });
});

test('use a use b, where both declare f: E0300 at the second b, the later use NAME (MD4)', () => {
  const got = scopeOf('main.gl', 'use a use b main io{}', ['f(x Int)Int{return x}', 'f(y Int)Int{return y}']);
  assert.deepEqual(got, { code: 'E0300', start: 10, end: 11 });
});

test('use a use a: E0300 at the second a, the same module used twice (MD4)', () => {
  const got = scopeOf('main.gl', 'use a use a main io{}', ['f(x Int)Int{return x}', 'f(x Int)Int{return x}']);
  assert.deepEqual(got, { code: 'E0300', start: 10, end: 11 });
});

test('declaration order does not matter: the scope holds every name, and each has its file address (MD9)', () => {
  const got = scopeOf('main.gl', 'use a main io{}f(x Int)Int{return x}', ['g(x Int)Int{return x}']);
  assert.ok(got instanceof Map);
  const scope = got as Scope;
  assert.deepEqual(scope.get('main'), { name: 'main', address: 'main.gl::main' });
  assert.deepEqual(scope.get('f'), { name: 'f', address: 'main.gl::f' });
  assert.deepEqual(scope.get('g'), { name: 'g', address: 'a.gl::g' });
});

test('a module\'s own use lines are not in scope: h, used by a, is not seen (MD3)', () => {
  const entry = tree('use a main io{}');
  const mods = modulesOf(entry, ['use b g(x Int)Int{return x}']);
  const got = buildScope('main.gl', entry, mods);
  assert.ok(got instanceof Map);
  assert.equal((got as Scope).has('h'), false);
  assert.equal((got as Scope).has('g'), true);
});

test('a tag of an imported type shares the namespace: a function of the entry with the same name is E0300 (RFC 0116 D3)', () => {
  const got = scopeOf('main.gl', 'use a A(x Int)Int{return x}main io{}', ['type T{A|B}']);
  assert.deepEqual(got, { code: 'E0300', start: 6, end: 7 });
});
