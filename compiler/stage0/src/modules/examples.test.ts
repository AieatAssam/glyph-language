// Examples across modules (RFC 0117 MD7; subtask 9). A module's examples run in its own check
// (RFC 0109 EX3), and a failing example in a module makes each using file report E0305 at the NAME of
// its `use` (MD6). The files are in-memory text; checkFileRecord is the gate plus the file's checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { checkFileRecord } from '../check.ts';

// The first record for the file at path with text, over the given module files, or null when it passes.
function recordOf(path: string, text: string, files: Record<string, string> = {}, module = false): unknown {
  const all: Record<string, string> = { [path]: text, ...files };
  const read = (p: string): Buffer | undefined => (p in all ? Buffer.from(all[p], 'utf8') : undefined);
  const line = checkFileRecord(path, Buffer.from(text, 'utf8'), read, module);
  return line === null ? null : JSON.parse(line);
}

test('MD7: a module whose example is false makes the using file report E0305 at the use NAME', () => {
  // `use util` puts util at bytes 4 to 8 of main.gl.
  assert.deepEqual(
    recordOf('main.gl', 'use util main io{print f(1)}', { 'util.gl': 'f(a Int)Int{return a+1}example f(1)==3' }),
    { code: 'E0305', span: { start: 4, end: 8 } },
  );
});

test('MD7: a module whose example is true passes, in its own check and in the using file', () => {
  const util = 'f(a Int)Int{return a+1}example f(1)==2';
  assert.equal(recordOf('util.gl', util, {}, true), null);
  assert.equal(recordOf('main.gl', 'use util main io{print f(1)}', { 'util.gl': util }), null);
});

test('MD7: a module whose example traps is E0305 in the using file (EX3, TR1)', () => {
  assert.deepEqual(
    recordOf('main.gl', 'use util main io{print f(1)}', { 'util.gl': 'f(a Int)Int{return a+1}example 1/0==0' }),
    { code: 'E0305', span: { start: 4, end: 8 } },
  );
});

test('EX3: check --module on a module with a false example is E0202 at the example, in the module', () => {
  // The example starts at byte 23 (after the 23-byte function) and ends at byte 38 (`f(1)==3`).
  assert.deepEqual(
    recordOf('util.gl', 'f(a Int)Int{return a+1}example f(1)==3', {}, true),
    { code: 'E0202', span: { start: 23, end: 38 } },
  );
});

test('MD7: a module with a use line and a true example passes in its own check', () => {
  // The module imports g, which is not called in the example, so its examples still run.
  const util = 'use base f(a Int)Int{return a+1}example f(1)==2';
  assert.equal(recordOf('util.gl', util, { 'base.gl': 'g(a Int)Int{return a}' }, true), null);
});
