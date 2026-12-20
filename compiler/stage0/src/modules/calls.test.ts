// Calls, effects and types across modules (RFC 0117 MD3, MD6; subtask 8). The files are in-memory
// text, and each case runs the whole file check (checkDiagnostic) with the gate and the scope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { checkDiagnostic } from '../check.ts';

type Found = { code: string; span: { start: number; end: number } } | null;

// Checks main.gl with the given text, over the given module files, and returns its first record.
function checkMain(entry: string, files: Record<string, string> = {}): Found {
  const all: Record<string, string> = { 'main.gl': entry, ...files };
  const read = (path: string): Buffer | undefined =>
    path in all ? Buffer.from(all[path], 'utf8') : undefined;
  return checkDiagnostic(Buffer.from(entry, 'utf8'), { source: { path: 'main.gl', read } });
}

test('E0400: a pure entry function calling an imported io function is E0400 at the callee (F2, MD3)', () => {
  // main.gl: `use util h(a Int){g(a)}main io{h(1)}`; g is at bytes 18 to 19.
  assert.deepEqual(
    checkMain('use util h(a Int){g(a)}main io{h(1)}', { 'util.gl': 'g(a Int)io{print a}' }),
    { code: 'E0400', span: { start: 18, end: 19 } },
  );
});

test('E0200: a wrong argument type to an imported function is E0200 at the argument (E6, MD3)', () => {
  // main.gl: `use util main io{print f(true)}`; `true` is at bytes 25 to 29.
  assert.deepEqual(
    checkMain('use util main io{print f(true)}', { 'util.gl': 'f(a Int)Int{return a+1}' }),
    { code: 'E0200', span: { start: 25, end: 29 } },
  );
});

test('an imported function with the right types and no io passes in a pure entry function', () => {
  assert.equal(
    checkMain('use util h(a Int)Int{return f(a)}main io{print h(1)}', { 'util.gl': 'f(a Int)Int{return a+1}' }),
    null,
  );
});

test('E0301: a name a module does not export to the entry is E0301 at the callee (MD3)', () => {
  // main.gl: `use a main io{print g(1)}`; g is at bytes 20 to 21. a.gl uses b, and g is b's.
  assert.deepEqual(
    checkMain('use a main io{print g(1)}', {
      'a.gl': 'use b f(a Int)Int{return g(a)}',
      'b.gl': 'g(a Int)Int{return a*2}',
    }),
    { code: 'E0301', span: { start: 20, end: 21 } },
  );
});

test('MD3: a module\'s own call of its own import is not checked in the entry, and does not leak (MD6)', () => {
  // a.gl calls g, which a gets from b. The entry sees only f. Its record must be null: the error
  // space of a.gl is a.gl\'s own check, and the entry does not walk a.gl\'s body again.
  assert.equal(
    checkMain('use a main io{print f(1)}', {
      'a.gl': 'use b f(a Int)Int{return g(a)}',
      'b.gl': 'g(a Int)Int{return a*2}',
    }),
    null,
  );
});
