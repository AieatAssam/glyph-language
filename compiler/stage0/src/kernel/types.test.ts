// Tests for the kernel value types, trap lines and limits (RFC 0020: Types, TR1, TR2, TR3; RFC 0114 adds input;
// RFC 0115 adds index and memory).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INT_MAX,
  INT_MIN,
  MAX_DEPTH,
  MAX_STEPS,
  TRAP_KINDS,
  TRAP_LINE,
} from './types.ts';

test('the seven trap lines are exactly the TR1 text, with input from RFC 0114 and index and memory from RFC 0115', () => {
  assert.equal(TRAP_LINE.overflow, 'trap: overflow');
  assert.equal(TRAP_LINE['divide-by-zero'], 'trap: divide-by-zero');
  assert.equal(TRAP_LINE['stack-exhausted'], 'trap: stack-exhausted');
  assert.equal(TRAP_LINE['step-exhausted'], 'trap: step-exhausted');
  assert.equal(TRAP_LINE.input, 'trap: input');
  assert.equal(TRAP_LINE.index, 'trap: index');
  assert.equal(TRAP_LINE.memory, 'trap: memory');
});

test('there are exactly eight trap kinds: the TR1 order, then input, index, memory and byte-range', () => {
  assert.deepEqual(
    TRAP_KINDS,
    [
      'overflow',
      'divide-by-zero',
      'stack-exhausted',
      'step-exhausted',
      'input',
      'index',
      'memory',
      'byte-range',
    ],
  );
});

test('the byte-range kind from RFC 0124 is index 7 and its line is trap: byte-range', () => {
  assert.equal(TRAP_KINDS.indexOf('byte-range'), 7);
  assert.equal(TRAP_LINE['byte-range'], 'trap: byte-range');
});

test('the kinds from RFC 0114 and RFC 0115 keep their indexes: input is 4, index is 5, memory is 6', () => {
  assert.equal(TRAP_KINDS.indexOf('input'), 4);
  assert.equal(TRAP_KINDS.indexOf('index'), 5);
  assert.equal(TRAP_KINDS.indexOf('memory'), 6);
});

test('every trap kind has a line, and no line exists for any other key', () => {
  assert.deepEqual(Object.keys(TRAP_LINE).sort(), [...TRAP_KINDS].sort());
});

test('MAX_DEPTH is 10000 (TR2)', () => {
  assert.equal(MAX_DEPTH, 10000);
});

test('MAX_STEPS is 10000000 per call frame (TR3)', () => {
  assert.equal(MAX_STEPS, 10000000);
});

test('INT_MIN is -9223372036854775808n', () => {
  assert.equal(INT_MIN, -9223372036854775808n);
  assert.equal(typeof INT_MIN, 'bigint');
});

test('INT_MAX is 9223372036854775807n and INT_MIN is one less than -INT_MAX', () => {
  assert.equal(INT_MAX, 9223372036854775807n);
  assert.equal(typeof INT_MAX, 'bigint');
  assert.equal(INT_MIN, -INT_MAX - 1n);
});
