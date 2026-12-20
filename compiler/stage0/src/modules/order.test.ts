// Tests for the output order of several files (RFC 0117 MD8, pure part). The files are in-memory text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { outputOrder } from './order.ts';

// The output order of the entry main.gl over the given files, as `file:name` for each declaration.
function order(files: Record<string, string>): string[] {
  const read = (path: string): Buffer | undefined => (path in files ? Buffer.from(files[path], 'utf8') : undefined);
  const { tokens } = lex(Buffer.from(files['main.gl'], 'utf8'));
  const parsed = parse(tokens);
  if (!('tree' in parsed)) throw new Error('entry does not parse');
  return outputOrder({ file: 'main.gl', tree: parsed.tree }, read).map((p) => `${p.file}:${p.decl.name.text}`);
}

test('mod/use-chain: main uses a, a uses b, so the order is main, a, b (MD8)', () => {
  assert.deepEqual(
    order({
      'main.gl': 'use a main io{print f(1)}',
      'a.gl': 'use b f(a Int)Int{return g(a)}',
      'b.gl': 'g(a Int)Int{return a*2}',
    }),
    ['main.gl:main', 'a.gl:f', 'b.gl:g'],
  );
});

test('a module used twice appears once, at its first use (MD8)', () => {
  assert.deepEqual(
    order({ 'main.gl': 'use a use b main io{}', 'a.gl': 'use b f{}', 'b.gl': 'g{}' }),
    ['main.gl:main', 'a.gl:f', 'b.gl:g'],
  );
});

test('the entry\'s declarations come first, in source order, before any module (MD8)', () => {
  assert.deepEqual(order({ 'main.gl': 'f{}main io{}' }), ['main.gl:f', 'main.gl:main']);
});

test('a use cycle back to the entry terminates, and the entry is not emitted twice', () => {
  assert.deepEqual(
    order({ 'main.gl': 'use a main io{}', 'a.gl': 'use main f{}' }),
    ['main.gl:main', 'a.gl:f'],
  );
});

test('a missing module contributes no declarations (the gate reports it, MD6)', () => {
  assert.deepEqual(order({ 'main.gl': 'use zz main io{}' }), ['main.gl:main']);
});
