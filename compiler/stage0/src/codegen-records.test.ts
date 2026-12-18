// Tests for the value layout of declared types (RFC 0116 V1, V2, V5; Decision 2): a declared type lowers to
// its flattened slots, and a constructor pushes the tag, then its fields, then zeros for the unused slots.
// Each case builds a wasm function with the toolkit and runs it in Node's engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { ModuleBuilder, Op } from '../../../toolkit/wasm-encoder.ts';
import { generateProgram } from './codegen.ts';
import { lex } from './lexer/index.ts';
import { parse } from './parser/index.ts';
import { constructValue, slotsOf, type TagLayout } from './codegen-records.ts';

const SHAPE: TagLayout[] = [
  { fields: ['Int'] },
  { fields: ['Int', 'Int'] },
];

test('a declared parameter lowers to one i32 tag and its field slots (RFC 0116 V5, Decision 2)', () => {
  assert.deepEqual(slotsOf(SHAPE), ['i32', 'i64', 'i64']);
});

test('a bare tag only type lowers to the tag slot alone (Decision 2)', () => {
  assert.deepEqual(slotsOf([{ fields: [] }, { fields: [] }]), ['i32']);
});

test('an Int field at a position is an i64 slot, and a Bool field alone is an i32 slot (Decision 2)', () => {
  assert.deepEqual(slotsOf([{ fields: ['Bool'] }, { fields: [] }]), ['i32', 'i32']);
});

test('a position that holds an Int in one tag and a Bool in another is an i64 slot (Decision 2, see PR body)', () => {
  assert.deepEqual(slotsOf([{ fields: ['Int'] }, { fields: ['Bool'] }]), ['i32', 'i64']);
});

// Builds a module whose one function `make` pushes a constructed value of the given tag and fields, and
// returns its slots, then runs it.
async function construct(layout: TagLayout[], tag: number, args: Array<number | bigint>): Promise<unknown[]> {
  const slots = slotsOf(layout);
  const m = new ModuleBuilder();
  const code = new Op();
  constructValue(code, layout, slots, tag, (i) => {
    const v = args[i];
    if (typeof v === 'bigint') code.i64Const(v);
    else code.i32Const(v);
  });
  const make = m.addFunc([], slots, code);
  m.exportFunc('make', make);
  const bytes = m.toBytes();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const out = (instance.exports.make as () => unknown)();
  return Array.isArray(out) ? out : [out];
}

test('a constructor pushes the tag, then its fields, then zeros for unused slots (RFC 0116 V1, V5)', async () => {
  // Rect(2,3): tag 1, then the two fields, and no unused slot.
  assert.deepEqual(await construct(SHAPE, 1, [2n, 3n]), [1, 2n, 3n]);
  // Circle(2): tag 0, the field, then a zero for the unused second field slot.
  assert.deepEqual(await construct(SHAPE, 0, [2n]), [0, 2n, 0n]);
});

test('a Bool field in an i64 slot is widened to 0 or 1 (Decision 2, see PR body)', async () => {
  const layout: TagLayout[] = [{ fields: ['Int'] }, { fields: ['Bool'] }];
  assert.deepEqual(await construct(layout, 1, [1]), [1, 1n]);
  assert.deepEqual(await construct(layout, 1, [0]), [1, 0n]);
  assert.deepEqual(await construct(layout, 0, [7n]), [0, 7n]);
});

test('a bare tag constructs as its tag slot alone (RFC 0116 V2)', async () => {
  assert.deepEqual(await construct([{ fields: [] }, { fields: [] }], 1, []), [1]);
});

// Compiles a program text to wasm bytes with the real front end and codegen. Until match exists
// (subtask 13) a declared value cannot be read back, so these tests check that the module validates:
// the stack shapes, the local types and the call signatures all agree.
function compileText(text: string): Uint8Array {
  const { tokens, error } = lex(Buffer.from(text, 'utf8'));
  assert.equal(error, null, text);
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error(`parse failed in test: ${text}`);
  return generateProgram(tokens, parsed.tree.decls, parsed.tree.types);
}

test('a declared parameter and result pass by slots, and a constructor returns them (RFC 0116 V1, V5)', () => {
  const bytes = compileText('type P{Pt(Int,Int)|Q}mk(x Int)P{return Pt(x,2)}id(p P)P{return p}main io{let p=mk(1)let q=id(p)}');
  assert.equal(WebAssembly.validate(bytes), true);
});

test('var and assignment copy every slot of a declared value (RFC 0116 V5)', () => {
  const bytes = compileText('type T{A(Int)|B(Bool)}main io{let a=A(1)var b=B(true)b=a b=A(2)}');
  assert.equal(WebAssembly.validate(bytes), true);
});

test('a call statement drops the slots of a declared result (RFC 0116 V5)', () => {
  const bytes = compileText('type T{A(Int,Bool)|B}mk(n Int)T{return A(n,true)}main io{mk(3)}');
  assert.equal(WebAssembly.validate(bytes), true);
});

test('a Bool field in a position that is an Int for another tag is widened (Decision 2)', () => {
  const bytes = compileText('type T{A(Bool)|B(Int)}mk(b Bool)T{return A(b)}main io{let t=mk(true)}');
  assert.equal(WebAssembly.validate(bytes), true);
});

test('a program with no declared types is unchanged by the declared-value path', () => {
  const bytes = compileText('add(a Int,b Int)Int{return a+b}main io{print add(1,2)}');
  assert.equal(WebAssembly.validate(bytes), true);
});

// Match (RFC 0116 M1 to M5; Decision 3): the tag of the scrutinee selects the arm, every arm but the last
// is tested, and each arm opens its binders from the value's slots at the start of its block.
test('a match over the conformance variant-area program validates (RFC 0116 M1, M2, M4, Decision 3)', () => {
  const bytes = compileText('type Shape{Circle(Int)|Rect(Int,Int)}area(s Shape)Int{match s{Circle(r){return 3*r*r}Rect(w,h){return w*h}}}main io{print area(Rect(2,3))print area(Circle(2))}');
  assert.equal(WebAssembly.validate(bytes), true);
});

test('a match on a bare tag with a result in every arm validates (RFC 0116 M2, M7)', () => {
  const bytes = compileText('type T{A|B}f(t T)Int{match t{A{return 1}B{return 2}}}main io{print f(A)}');
  assert.equal(WebAssembly.validate(bytes), true);
});

test('a Bool binder is read from an Int-sized slot, so it is wrapped to i32 (Decision 2)', () => {
  const bytes = compileText('type T{A(Bool)|B(Int)}main io{let t=A(true)match t{A(f){if f{print 1}}B(n){print n}}}');
  assert.equal(WebAssembly.validate(bytes), true);
});

test('a match on a var, with an assignment in an arm, validates (RFC 0116 M5)', () => {
  const bytes = compileText('type T{A(Int)|B}main io{var t=B t=A(5)match t{A(n){print n}B{print 0}}}');
  assert.equal(WebAssembly.validate(bytes), true);
});
