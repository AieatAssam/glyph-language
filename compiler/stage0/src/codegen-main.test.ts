// Tests for generateMain through compile(): the RFC 0104 declaration path (walking skeleton, stage 3).
// Sources are in canonical layout (RFC 0104 rule 4) with no final LF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { compile } from './compile.ts';

const reasonOf = (text: string) => {
  const r = compile(Buffer.from(text, 'utf8'));
  assert.ok('reason' in r, `expected a refusal for ${text}`);
  return r.reason;
};

test('main io{} compiles to a module', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{}', 'utf8')));
});

test('main io{put 1} compiles to a module', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{put 1}', 'utf8')));
});

test('main io{put 9223372036854775807} compiles: the largest Int is in range', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{put 9223372036854775807}', 'utf8')));
});

test('put of an integer above the Int range is refused with the Int range reason', () => {
  assert.match(reasonOf('main io{put 9223372036854775808}'), /above the Int range/);
});

test('a statement the skeleton does not generate is refused by name', () => {
  assert.match(reasonOf('main io{wh true{}}'), /not generated yet/);
});

test('if true and if false with blocks and an else compile', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{if true{put 1}else{put 2}}', 'utf8')));
  assert.ok('wasm' in compile(Buffer.from('main io{if false{put 1}put 2}', 'utf8')));
  assert.ok('wasm' in compile(Buffer.from('main io{if true{if false{}}}', 'utf8')));
});

test('an if whose condition is not a literal is refused', () => {
  assert.match(reasonOf('main io{if 1{put 1}}'), /only `if true` and `if false`/);
});

test('var and assignment to a var compile; assignment to a let is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{let a=1 var b=2 b=a put b}', 'utf8')));
  assert.match(reasonOf('main io{let a=1 a=2}'), /only a var can be assigned/);
});

test('put of a negated integer literal compiles; a bare ret as the last statement of main compiles', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{put-7}', 'utf8')));
  assert.ok('wasm' in compile(Buffer.from('main io{put 1 ret}', 'utf8')));
});

test('ret that is not the last statement of main, or has a value, is refused', () => {
  assert.match(reasonOf('main io{ret put 1}'), /E0100 at byte 12/);
  assert.match(reasonOf('main io{put 1 ret 2}'), /ret is generated only as the last statement/);
});

test('a let inside an if block is refused: the skeleton gives one local per name, in main only', () => {
  assert.match(reasonOf('main io{if true{let a=1}}'), /inside an if block is not generated yet/);
});

test('let of an INT and put of the name compile; a let of a non-INT is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{let a=1 put a}', 'utf8')));
  assert.match(reasonOf('main io{let a=b}'), /only `let IDENT = INT`/);
});

test('a second let of a bound name is refused, not given an invalid local index', () => {
  assert.match(reasonOf('main io{let a=1 let a=2 put a}'), /second let of a name is not generated yet/);
});

test('put of a name that no let binds is refused', () => {
  assert.match(reasonOf('main io{put a}'), /`put IDENT`/);
});

test('a var with an INT value compiles; a var with a non-INT value is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{var a=1}', 'utf8')));
  assert.match(reasonOf('main io{var a=b}'), /only `let IDENT = INT` and `var IDENT = INT`/);
});

test('main with a parameter is refused', () => {
  assert.match(reasonOf('main(n Int)io{}'), /takes no parameters/);
});

test('main with a result is refused', () => {
  assert.match(reasonOf('main Int io{}'), /takes no parameters and has no result/);
});

test('an empty declaration other than main is accepted, since nothing calls it', () => {
  assert.ok('wasm' in compile(Buffer.from('f{}main io{}', 'utf8')));
});

test('a declaration other than main with a body is refused: it is not generated yet', () => {
  assert.match(reasonOf('f{put 1}main io{}'), /only an empty declaration other than main/);
});

test('two mains are refused', () => {
  assert.match(reasonOf('main io{}main io{}'), /one main declaration/);
});

test('a declaration that is not main is refused', () => {
  assert.match(reasonOf('go io{put 1}'), /must be main, not go/);
});
