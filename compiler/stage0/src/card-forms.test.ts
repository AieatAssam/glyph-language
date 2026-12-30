// RFC 0120: the kernel card states the forms the grammar already accepts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cardPath = fileURLToPath(new URL('../../../spec/card.md', import.meta.url));
const card = readFileSync(cardPath, 'utf8');

// Lines of the kernel section only: from "# Card: kernel" up to the next heading.
const all = card.split('\n');
const start = all.indexOf('# Card: kernel');
const end = all.indexOf('# Card: diagnostics');
assert.ok(start >= 0 && end > start, 'kernel section found in spec/card.md');
const kernel = all.slice(start, end);

const find = (prefix: string): number => kernel.findIndex(l => l.startsWith(prefix));

test('Stmts line: else is optional', () => {
  const i = find('Stmts, no separator:');
  assert.ok(i >= 0, 'Stmts line present');
  assert.ok(kernel[i].includes('if e{}[else{}]'), 'if e{}[else{}] present');
  assert.ok(!kernel[i].includes('if e{}else{}'), 'if e{}else{} removed');
});

test('a line states that a call may be a statement or an operand', () => {
  assert.ok(kernel.some(l => l.startsWith('Call f()')), 'line starting "Call f()"');
});

test('Decl line ends with the example of a declaration with parameters and a result', () => {
  const i = find('Decl:');
  assert.ok(i >= 0, 'Decl line present');
  assert.ok(
    kernel[i].endsWith('Example: sq(x Int)Int{return x*x}. Declarations have no separator.'),
    'Decl line ends with the example sentence',
  );
});

test('a result function that can end without return is E0201; print and io calls need io', () => {
  const d = find('Decl:');
  assert.ok(kernel.some(l => l.startsWith('Result R: a body that can end without return is E0201.')));
  assert.ok(
    kernel.some(l => l.startsWith('print e, and a call to an io function, need io in the caller: E0400.')),
  );
  assert.ok(find('Result R:') > d, 'Result line follows the Decl line');
});

test('Entry line is exact', () => {
  assert.ok(
    kernel.includes('Entry: main [io]. No parameters, no result; it may carry example.'),
    'exact Entry line',
  );
});

test('false or trapping example and fail lines follow the Ex line in order', () => {
  const ex = find('Ex:');
  assert.ok(ex >= 0, 'Ex line present');
  const a = find('A false or trapping example: E0202.');
  const f = find('fail: a keyword with no form. Any use is E0100.');
  assert.ok(a > ex, 'E0202 line after Ex line');
  assert.ok(f > a, 'fail line after E0202 line');
});
