// Tests for module names and the reserved-name check (RFC 0117 MD2). The reader is an in-memory map,
// so no file is read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import { firstReservedImport, moduleFile, readModule, reservedImport } from './names.ts';

// A reader over an in-memory map of path to source text. It counts its calls.
function memory(files: Record<string, string>) {
  const reader = {
    calls: [] as string[],
    read(path: string): Buffer | undefined {
      this.calls.push(path);
      return path in files ? Buffer.from(files[path], 'utf8') : undefined;
    },
  };
  return reader;
}

test('moduleFile gives dir/NAME.gl, and NAME.gl in the current directory', () => {
  assert.equal(moduleFile('src', 'util'), 'src/util.gl');
  assert.equal(moduleFile('', 'util'), 'util.gl');
});

test('reservedImport is true for the six reserved names and false for other names', () => {
  for (const name of ['Int', 'Bool', 'Byte', 'byte', 'int', 'input']) {
    assert.equal(reservedImport(name), true, name);
  }
  assert.equal(reservedImport('util'), false);
  assert.equal(reservedImport('Integer'), false);
});

test('a use of a reserved name is E0300 and the reader is never called (MD2)', () => {
  const reader = memory({ 'Int.gl': 'f(a Int)Int{return a}' });
  assert.deepEqual(readModule('', 'Int', (p) => reader.read(p)), { code: 'E0300' });
  assert.deepEqual(reader.calls, []);
});

test('a use of a name with no file is E0305', () => {
  const reader = memory({});
  assert.deepEqual(readModule('', 'zz', (p) => reader.read(p)), { code: 'E0305' });
  assert.deepEqual(reader.calls, ['zz.gl']);
});

test('a use of a name with a file gives the file source, read from dir/NAME.gl', () => {
  const reader = memory({ 'src/util.gl': 'f(a Int)Int{return a+1}' });
  const got = readModule('src', 'util', (p) => reader.read(p));
  assert.ok('source' in got);
  assert.equal(got.source.toString('utf8'), 'f(a Int)Int{return a+1}');
  assert.deepEqual(reader.calls, ['src/util.gl']);
});

test('firstReservedImport gives the NAME of the first reserved use in source order', () => {
  const { tokens } = lex(Buffer.from('use util use Int main io{}', 'utf8'));
  const parsed = parse(tokens);
  assert.ok('tree' in parsed);
  const name = firstReservedImport(parsed.tree.uses);
  assert.deepEqual(name, { kind: 'ident', text: 'Int', start: 13, end: 16 });
});

test('firstReservedImport is null when no use names a reserved name', () => {
  const { tokens } = lex(Buffer.from('use util main io{}', 'utf8'));
  const parsed = parse(tokens);
  assert.ok('tree' in parsed);
  assert.equal(firstReservedImport(parsed.tree.uses), null);
});
