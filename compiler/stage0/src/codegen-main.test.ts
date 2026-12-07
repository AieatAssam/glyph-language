// Tests for generateProgram through compile(): the RFC 0104 declaration path (walking skeleton, stage 3).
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

test('main io{put-9223372036854775807} compiles: the negated largest Int is in range', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{put-9223372036854775807}', 'utf8')));
});

test('put - of a literal above the Int range is refused: the literal is checked alone', () => {
  assert.match(reasonOf('main io{put-9223372036854775808}'), /above the Int range/);
});

test('put of an integer above the Int range is refused with the Int range reason', () => {
  assert.match(reasonOf('main io{put 9223372036854775808}'), /above the Int range/);
});

test('a call of a name no declaration names is refused by name', () => {
  assert.match(reasonOf('main io{f(1)}'), /not generated yet/);
});

test('an if with comparisons, and, or, not and an else compiles (RFC 0109 E3, E4)', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{if 2>1{put 1}if 2>=2{put 2}if 1<=2{put 3}if 1>=2{put 9}}', 'utf8')));
  assert.ok('wasm' in compile(Buffer.from('main io{if 1<2 and not false{put 1}else{put 2}}', 'utf8')));
  assert.ok('wasm' in compile(Buffer.from('main io{if false and true or true{put 1}}', 'utf8')));
});

test('an if whose condition is an Int is refused; a parenthesized Bool condition is refused', () => {
  assert.match(reasonOf('main io{if 1{put 1}}'), /not a comparison/);
  assert.match(reasonOf('main io{if(1<2)and true{put 1}}'), /parenthesized Bool expression is not generated yet/);
});

test('else if is refused by the parser: an else takes a block (G7)', () => {
  assert.match(reasonOf('main io{if true{}else if true{}}'), /E0100 at byte 22/);
});

test('let of an INT and put of the name compile; a let of a name no let binds is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{let a=1 put a}', 'utf8')));
  assert.match(reasonOf('main io{let a=b}'), /needs a let of that name/);
});

test('a while loop with a comparison and a var compiles; a wh condition that is an Int is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{var i=0 wh i<2{put i i=i+1}}', 'utf8')));
  assert.match(reasonOf('main io{wh 1{}}'), /not a comparison/);
});

test('a let of an Int expression compiles, with the minimum Int from the checked functions (RFC 0109 E1)', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{let m=-9223372036854775807-1 put m%-1}', 'utf8')));
});

test('a second let of a bound name is refused, not given an invalid local index', () => {
  assert.match(reasonOf('main io{let a=1 let a=2 put a}'), /second let of a name is not generated yet/);
});

test('put of a name that no let binds is refused', () => {
  assert.match(reasonOf('main io{put a}'), /`put IDENT`/);
});

test('var and assignment to a var compile; assignment to a let is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{let a=1 var b=2 b=a put b}', 'utf8')));
  assert.match(reasonOf('main io{let a=1 a=2}'), /only a var can be assigned/);
  assert.match(reasonOf('main io{b=2}'), /only a var can be assigned/);
});

test('a bare ret as the last statement of main compiles; a ret with a value in main is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{put 1 ret}', 'utf8')));
  assert.match(reasonOf('main io{put 1 ret 2}'), /no result cannot return a value/);
  assert.match(reasonOf('main io{ret put 1}'), /E0100 at byte 12/);
});

test('main with a parameter is refused', () => {
  assert.match(reasonOf('main(n Int)io{}'), /takes no parameters/);
});

test('main with a result is refused', () => {
  assert.match(reasonOf('main Int io{}'), /takes no parameters and has no result/);
});

test('an empty declaration beside main compiles; a declaration with a body is called from main; a second main is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('f{}main io{}', 'utf8')));
  assert.ok('wasm' in compile(Buffer.from('f{put 1}main io{f()}', 'utf8')));
  assert.match(reasonOf('main io{}main io{}'), /two declarations named main/);
});

test('put of an Int expression compiles: operators, unary minus and parentheses (RFC 0109)', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{put 7/-2 put-7%3 put 2*3+4*5 put 3*(1+2)}', 'utf8')));
});

test('an example that holds compiles; a false example or a trapping one is refused with E0202 at its ex (RFC 0109 EX3)', () => {
  assert.ok('wasm' in compile(Buffer.from('h Int{ret 1}ex h()==1 main io{put h()}', 'utf8')));
  assert.ok('wasm' in compile(Buffer.from('main io{}ex 1==1', 'utf8')));
  assert.match(reasonOf('f Int{ret 1}ex 1==2 main io{put f()}'), /E0202 at byte 12/);
  assert.match(reasonOf('main io{}ex 1/0==0'), /E0202 at byte 9/);
});

test('a declaration that is not main is refused', () => {
  assert.match(reasonOf('go io{put 1}'), /must be main, not go/);
});
