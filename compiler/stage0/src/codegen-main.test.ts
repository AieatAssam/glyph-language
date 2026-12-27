// Tests for generateProgram through compile(): the RFC 0104 declaration path (walking skeleton, stage 3).
// Sources are in canonical layout (RFC 0104 rule 4) with no final LF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { compile } from './compile.ts';
import { run } from '../../../toolkit/run.ts';

const reasonOf = (text: string) => {
  const r = compile(Buffer.from(text, 'utf8'));
  assert.ok('reason' in r, `expected a refusal for ${text}`);
  return r.reason;
};

test('main io{} compiles to a module', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{}', 'utf8')));
});

test('main io{print 1} compiles to a module', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{print 1}', 'utf8')));
});

test('main io{print 9223372036854775807} compiles: the largest Int is in range', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{print 9223372036854775807}', 'utf8')));
});

test('main io{print-9223372036854775807} compiles: the negated largest Int is in range', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{print-9223372036854775807}', 'utf8')));
});

test('print - of a literal above the Int range is refused: the literal is checked alone', () => {
  assert.match(reasonOf('main io{print-9223372036854775808}'), /above the Int range/);
});

test('print of an integer above the Int range is refused with the Int range reason', () => {
  assert.match(reasonOf('main io{print 9223372036854775808}'), /above the Int range/);
});

test('a call of a name no declaration names is refused by name', () => {
  assert.match(reasonOf('main io{f(1)}'), /not generated yet/);
});

test('an if with comparisons, and, or, not and an else compiles (RFC 0109 E3, E4)', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{if 2>1{print 1}if 2>=2{print 2}if 1<=2{print 3}if 1>=2{print 9}}', 'utf8')));
  assert.ok('wasm' in compile(Buffer.from('main io{if 1<2 and not false{print 1}else{print 2}}', 'utf8')));
  assert.ok('wasm' in compile(Buffer.from('main io{if false and true or true{print 1}}', 'utf8')));
});

test('an if whose condition is an Int is refused; a parenthesized Bool condition is refused', () => {
  assert.match(reasonOf('main io{if 1{print 1}}'), /not a comparison/);
  assert.match(reasonOf('main io{if(1<2)and true{print 1}}'), /parenthesized Bool expression is not generated yet/);
});

test('else if is refused by the parser: an else takes a block (G7)', () => {
  assert.match(reasonOf('main io{if true{}else if true{}}'), /E0100 at byte 22/);
});

test('let of an INT and print of the name compile; a let of a name no let binds is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{let a=1 print a}', 'utf8')));
  assert.match(reasonOf('main io{let a=b}'), /needs a let of that name/);
});

test('a while loop with a comparison and a var compiles; a while condition that is an Int is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{var i=0 while i<2{print i i=i+1}}', 'utf8')));
  assert.match(reasonOf('main io{while 1{}}'), /not a comparison/);
});

test('a let of an Int expression compiles, with the minimum Int from the checked functions (RFC 0109 E1)', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{let m=-9223372036854775807-1 print m%-1}', 'utf8')));
});

test('a second let of a bound name is refused, not given an invalid local index', () => {
  assert.match(reasonOf('main io{let a=1 let a=2 print a}'), /second let of a name is not generated yet/);
});

test('print of a name that no let binds is refused', () => {
  assert.match(reasonOf('main io{print a}'), /`put IDENT`/);
});

test('var and assignment to a var compile; assignment to a let is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{let a=1 var b=2 b=a print b}', 'utf8')));
  assert.match(reasonOf('main io{let a=1 a=2}'), /only a var can be assigned/);
  assert.match(reasonOf('main io{b=2}'), /only a var can be assigned/);
});

test('a bare return as the last statement of main compiles; a return with a value in main is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{print 1 return}', 'utf8')));
  assert.match(reasonOf('main io{print 1 return 2}'), /no result cannot return a value/);
  // main io{return print 1}: return is not last, so the error is at print, at byte 15.
  assert.match(reasonOf('main io{return print 1}'), /E0100 at byte 15/);
});

test('main with a parameter is refused', () => {
  assert.match(reasonOf('main(n Int)io{}'), /takes no parameters/);
});

test('main with a result is refused', () => {
  assert.match(reasonOf('main Int io{}'), /takes no parameters and has no result/);
});

test('an empty declaration beside main compiles; a declaration with a body is called from main; a second main is refused', () => {
  assert.ok('wasm' in compile(Buffer.from('f{}main io{}', 'utf8')));
  assert.ok('wasm' in compile(Buffer.from('f{print 1}main io{f()}', 'utf8')));
  assert.match(reasonOf('main io{}main io{}'), /two declarations named main/);
});

test('print of an Int expression compiles: operators, unary minus and parentheses (RFC 0109)', () => {
  assert.ok('wasm' in compile(Buffer.from('main io{print 7/-2 print-7%3 print 2*3+4*5 print 3*(1+2)}', 'utf8')));
});

test('an example that holds compiles; a false example or a trapping one is refused with E0202 at its example (RFC 0109 EX3)', () => {
  assert.ok('wasm' in compile(Buffer.from('h Int{return 1}example h()==1 main io{print h()}', 'utf8')));
  assert.ok('wasm' in compile(Buffer.from('main io{}example 1==1', 'utf8')));
  // f Int{return 1}example: example is at byte 15.
  assert.match(reasonOf('f Int{return 1}example 1==2 main io{print f()}'), /E0202 at byte 15/);
  assert.match(reasonOf('main io{}example 1/0==0'), /E0202 at byte 9/);
});

test('a declaration that is not main is refused', () => {
  assert.match(reasonOf('go io{print 1}'), /must be main, not go/);
});

// RFC 0130 P3 (subtask 5): a print list evaluates its items left to right and writes the line once.
async function runOf(text: string) {
  const r = compile(Buffer.from(text, 'utf8'));
  if ('reason' in r) assert.fail(`expected a module for ${text}: ${r.reason}`);
  return run(r.wasm, { engine: 'node' });
}

test('main io{print 1,2} writes 12 and one LF, in one line (RFC 0130 P1, P3)', async () => {
  const res = await runOf('main io{print 1,2}');
  assert.equal(res.trap, null);
  assert.equal(res.exitCode, 0);
  assert.equal(res.stdout, '12\n');
});

test('main io{print 1,9/(1-1)} writes no bytes before the divide-by-zero trap (RFC 0130 P3)', async () => {
  const res = await runOf('main io{print 1,9/(1-1)}');
  assert.equal(res.stdout, '');
  assert.equal(res.exitCode, 1);
  assert.match(res.stderr, /trap: divide-by-zero/);
});

test('a print list longer than PRINT_LIST_MAX items is refused with the item limit (ponytail: line buffer)', () => {
  assert.match(reasonOf('main io{print 1,1,1,1,1,1,1}'), /at most 6 items/);
});

// RFC 0124 Y4, Y8: byte(n) passes 0 through 255 and traps byte-range outside that range, before any byte of the
// trap's own program is written past the earlier prints.
test('RFC 0124 Y4: byte of 0, 255 and 65 passes its value through int', async () => {
  const res = await runOf('main io{print int(byte(0))}');
  assert.equal(res.exitCode, 0);
  assert.equal(res.stdout, '0\n');
  assert.equal((await runOf('main io{print int(byte(255))}')).stdout, '255\n');
  assert.equal((await runOf('main io{print int(byte(65))}')).stdout, '65\n');
});

test('RFC 0124 Y8: byte of 256 traps byte-range with no stdout (trap-high)', async () => {
  const res = await runOf('main io{print int(byte(256))}');
  assert.equal(res.stdout, '');
  assert.equal(res.exitCode, 1);
  assert.equal(res.stderr, 'trap: byte-range\n');
});

test('RFC 0124 Y8: byte of -1 traps byte-range (trap-neg)', async () => {
  const res = await runOf('main io{let n=-1 print int(byte(n))}');
  assert.equal(res.stdout, '');
  assert.equal(res.exitCode, 1);
  assert.equal(res.stderr, 'trap: byte-range\n');
});

test('RFC 0124 Y8: a print before a byte-range trap is flushed first (trap-after)', async () => {
  const res = await runOf('main io{print 1 print int(byte(300))}');
  assert.equal(res.stdout, '1\n');
  assert.equal(res.exitCode, 1);
  assert.equal(res.stderr, 'trap: byte-range\n');
});
