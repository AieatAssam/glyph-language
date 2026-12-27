// RFC 0132: the kernel card states that a call with a result is an expression, and that a call statement discards its value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const card = readFileSync(join(root, 'spec', 'card.md'), 'utf8');

test('card states that a call with a result is an expression, and void calls are E0200', () => {
  assert.ok(
    card.includes('Call f(a,...) is an e of f result type; void f in e: E0200.'),
    'sentence present in spec/card.md',
  );
});

test('card states that a call statement discards the value', () => {
  assert.ok(card.includes('Stmt f(a) discards the value.'), 'sentence present in spec/card.md');
});
