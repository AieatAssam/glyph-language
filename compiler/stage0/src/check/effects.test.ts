// Tests for effects (RFC 0109 F2; subtask 11). The trees are built by hand from parser/ast.ts, so the
// test does not depend on the parser's output shape. The conformance rows (kc-effect, kc-effect-call)
// are the files under conformance/kernel/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import type { Block, Decl, Expr, Ident, Stmt } from '../parser/ast.ts';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { checkEffects } from './effects.ts';

const id = (text: string, start: number): Ident => ({ kind: 'ident', text, start, end: start + text.length });
const int = (text: string, start: number): Expr => ({ kind: 'int', text, start, end: start + text.length });
const bool = (start: number): Expr => ({ kind: 'bool', value: true, start, end: start + 4 });
const block = (stmts: Stmt[], start: number, end: number): Block => ({ kind: 'block', stmts, start, end });
const call = (callee: Ident, start: number, end: number): Expr => ({ kind: 'call', callee, args: [], start, end });

// A declaration with a block body. io is the span of the mark, or null when there is no mark.
function decl(name: Ident, io: boolean, body: Block): Decl {
  return {
    kind: 'decl',
    name,
    params: null,
    result: null,
    io: io ? { start: name.end + 1, end: name.end + 3 } : null,
    body,
    examples: [],
    start: name.start,
    end: body.end,
  };
}

// The codes and spans of checkEffects for a list of declarations, in order.
function errors(decls: Decl[]): { code: string; start: number; end: number }[] {
  return checkEffects(decls).map((d) => ({ code: d.code, start: d.span.start, end: d.span.end }));
}

test('kc-effect: print in a function without io is E0400 at the print keyword (F2)', () => {
  // f{print 1}: print at bytes 2 to 7.
  const f = decl(id('f', 0), false, block([{ kind: 'print', values: [int('1', 8)], start: 2, end: 9 }], 1, 10));
  assert.deepEqual(errors([f]), [{ code: 'E0400', start: 2, end: 7 }]);
});

test('kc-effect-call: a call to an io function from a function without io is E0400 at the callee (F2)', () => {
  // g io{}f{g()}: the call g() has its callee g at bytes 8 to 9.
  const g = decl(id('g', 0), true, block([], 4, 6));
  const f = decl(id('f', 6), false, block([{ kind: 'call-stmt', call: call(id('g', 8), 8, 11), start: 8, end: 11 }], 7, 12));
  assert.deepEqual(errors([g, f]), [{ code: 'E0400', start: 8, end: 9 }]);
});

test('F2: a function with io may put and call io functions', () => {
  const g = decl(id('g', 0), true, block([], 4, 6));
  const main = decl(id('main', 6), true, block([
    { kind: 'print', values: [int('1', 17)], start: 13, end: 18 },
    { kind: 'call-stmt', call: call(id('g', 19), 19, 22), start: 19, end: 22 },
  ], 11, 23));
  assert.deepEqual(errors([g, main]), []);
});

test('F2: a call to a function without io from a function without io is fine', () => {
  const f = decl(id('f', 0), false, block([], 1, 3));
  const h = decl(id('h', 4), false, block([{ kind: 'call-stmt', call: call(id('f', 6), 6, 9), start: 6, end: 9 }], 5, 10));
  assert.deepEqual(errors([f, h]), []);
});

test('F2: print inside an if in a function without io is still E0400, at the print', () => {
  // f{if true{print 1}}: print at bytes 10 to 15.
  const thenBlock = block([{ kind: 'print', values: [int('1', 16)], start: 10, end: 17 }], 9, 18);
  const f = decl(id('f', 0), false, block([{ kind: 'if', cond: bool(5), thenBlock, elseBlock: null, start: 2, end: 18 }], 1, 19));
  assert.deepEqual(errors([f]), [{ code: 'E0400', start: 10, end: 15 }]);
});

// RFC 0116 M7 (F2 through arms): a match arm's block is walked like any block. These cases are parsed
// from text, because a match tree is easier to read as the source it stands for.
function parsedErrors(text: string): { code: string; start: number; end: number }[] {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null, text);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error(`parse failed in test: ${text}`);
  return checkEffects(parsed.tree.decls).map((d) => ({ code: d.code, start: d.span.start, end: d.span.end }));
}

test('M7: print in an arm of a function without io is E0400 at the print (RFC 0116 M7, F2)', () => {
  const text = 'type T{A|B}f(t T){match t{A{print 1}B{print 2}}}main io{}';
  assert.deepEqual(parsedErrors(text), [
    { code: 'E0400', start: text.indexOf('print 1'), end: text.indexOf('print 1') + 5 },
    { code: 'E0400', start: text.indexOf('print 2'), end: text.indexOf('print 2') + 5 },
  ]);
});

test('M7: print in every arm of a function with io is fine (RFC 0116 M7, F2)', () => {
  assert.deepEqual(parsedErrors('type T{A|B}f(t T)io{match t{A{print 1}B{print 2}}}main io{}'), []);
});

test('M7: a call to an io function in an arm is E0400 at the callee (RFC 0116 M7, F2)', () => {
  const text = 'type T{A}g io{}f(t T){match t{A{g()}}}main io{}';
  assert.deepEqual(parsedErrors(text), [{ code: 'E0400', start: text.indexOf('g()'), end: text.indexOf('g()') + 1 }]);
});

test('F2: print of a call to an io function is two E0400 records, in source order', () => {
  // g io{}f{print g()}: print at bytes 8 to 13, callee g at bytes 14 to 15.
  const g = decl(id('g', 0), true, block([], 4, 6));
  const f = decl(id('f', 6), false, block([
    { kind: 'print', values: [call(id('g', 14), 14, 17)], start: 8, end: 17 },
  ], 7, 18));
  assert.deepEqual(errors([g, f]), [
    { code: 'E0400', start: 8, end: 13 },
    { code: 'E0400', start: 14, end: 15 },
  ]);
});

// RFC 0124 Y4: byte and int are pure, so a function without io may call them (F2).
test('RFC 0124 Y4: a function without io may call byte and int', () => {
  assert.deepEqual(parsedErrors('f(n Int)Byte{return byte(n)}g(b Byte)Int{return int(b)}main io{}'), []);
});

test('RFC 0124 Y4: print of int in a function without io is E0400 at the print, and int itself adds none', () => {
  // f(b Byte){print int(b)}: the print keyword is at bytes 10 to 15.
  assert.deepEqual(parsedErrors('f(b Byte){print int(b)}main io{}'), [{ code: 'E0400', start: 10, end: 15 }]);
});
