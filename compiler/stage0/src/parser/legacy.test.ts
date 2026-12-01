// Tests for parseLegacy, the RFC 0020 spelling read for compile's fallback only (conformance
// kernel/print-one and lex/v4-lf-only). parse() still rejects `fn`; see parse.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parseLegacy } from './parse.ts';

const legacy = (text: string) => parseLegacy(lex(Buffer.from(text, 'utf8'), false).tokens);

test('parseLegacy reads fn main() io { print(1) } as one function whose body is print(1)', () => {
  const r = legacy('fn main() io { print(1) }');
  assert.ok('tree' in r);
  assert.equal(r.tree.fn.name.text, 'main');
  assert.equal(r.tree.fn.body?.callee.text, 'print');
  assert.equal(r.tree.fn.body?.arg.text, '1');
});

test('parseLegacy reads an empty block with a line feed inside it', () => {
  const r = legacy('fn main() io {\n}');
  assert.ok('tree' in r);
  assert.equal(r.tree.fn.body, null);
});

test('parseLegacy refuses a callee other than print, at that callee', () => {
  assert.deepEqual(legacy('fn main() io { show(1) }'), { error: { code: 'E0100', start: 15, end: 19 } });
});
