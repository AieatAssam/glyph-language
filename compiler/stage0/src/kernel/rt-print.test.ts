// Tests for the print runtime (RFC 0020, P2 and P3). Each test builds a WASI command whose _start
// prints fixed values, runs it through the toolkit's run(), and compares stdout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModuleBuilder, Op } from '../../../../toolkit/wasm-encoder.ts';
import { run } from '../../../../toolkit/run.ts';
import { validate } from '../../../../toolkit/validate.ts';
import { addTrapRuntime, IOVEC, LINES, NWRITTEN, TRAP_LINES_END } from './rt-trap.ts';
import {
  addPrintListRuntime, addPrintRuntime, PRINT_LINE_LF, PRINT_LINE_START, PRINT_LIST_IOV, PRINT_LIST_MAX,
  PRINT_RESERVED_END, type PrintRuntime,
} from './rt-print.ts';

// Where test Text bytes are placed: above the reserved print memory.
const TEXT_AT = PRINT_RESERVED_END;

function program(body: (p: PrintRuntime) => Op, data: { at: number; bytes: Uint8Array }[] = []): Uint8Array {
  const m = new ModuleBuilder();
  const rt = addTrapRuntime(m);
  const p = addPrintRuntime(m, rt);
  for (const d of data) m.addData(d.at, d.bytes);
  const start = m.addFunc([], [], body(p));
  m.exportFunc('_start', start);
  return m.toBytes();
}

async function stdoutOf(bytes: Uint8Array): Promise<string> {
  assert.ok(validate(bytes).ok);
  const r = await run(bytes);
  assert.equal(r.exitCode, 0, r.stderr);
  assert.equal(r.stderr, '');
  return r.stdout;
}

test('print_int writes 0 with LF', async () => {
  assert.equal(await stdoutOf(program((p) => new Op().i64Const(0).call(p.printInt))), '0\n');
});

test('print_int writes a negative number with a leading minus and LF', async () => {
  assert.equal(await stdoutOf(program((p) => new Op().i64Const(-7).call(p.printInt))), '-7\n');
});

test('print_int writes the largest Int', async () => {
  const out = await stdoutOf(program((p) => new Op().i64Const(9223372036854775807n).call(p.printInt)));
  assert.equal(out, '9223372036854775807\n');
});

test('print_int writes the smallest Int, which has no positive counterpart', async () => {
  const out = await stdoutOf(program((p) => new Op().i64Const(-9223372036854775808n).call(p.printInt)));
  assert.equal(out, '-9223372036854775808\n');
});

test('print_int writes values in order, each on its own line, with no leading zeros', async () => {
  const body = (p: PrintRuntime) => new Op()
    .i64Const(10).call(p.printInt)
    .i64Const(-100).call(p.printInt)
    .i64Const(1).call(p.printInt);
  assert.equal(await stdoutOf(program(body)), '10\n-100\n1\n');
});

test('print_text of an empty Text writes only LF', async () => {
  const body = (p: PrintRuntime) => new Op().i32Const(TEXT_AT).i32Const(0).call(p.printText);
  assert.equal(await stdoutOf(program(body)), '\n');
});

test('print_text writes the bytes unchanged, including LF and quote, then LF', async () => {
  const bytes = Uint8Array.from([0x61, 0x0a, 0x22]); // a, LF, "
  const body = (p: PrintRuntime) => new Op().i32Const(TEXT_AT).i32Const(bytes.length).call(p.printText);
  assert.equal(await stdoutOf(program(body, [{ at: TEXT_AT, bytes }])), 'a\n"\n');
});

test('print_text and print_int share one stdout in call order', async () => {
  const bytes = new TextEncoder().encode('ab');
  const body = (p: PrintRuntime) => new Op()
    .i64Const(-3).call(p.printInt)
    .i32Const(TEXT_AT).i32Const(bytes.length).call(p.printText)
    .i64Const(0).call(p.printInt);
  assert.equal(await stdoutOf(program(body, [{ at: TEXT_AT, bytes }])), '-3\nab\n0\n');
});

// Print and trap share the fd_write result word (NWRITTEN). rt-trap never reads it: fd_write only
// writes its count there. The test checks that the one word lies in the gap the trap layout leaves,
// above its iovec and below the trap lines, and that the print regions start above the trap lines.
test('the fd_write result word is the one rt-trap lays out, between its iovec and its trap lines', () => {
  assert.ok(IOVEC + 8 <= NWRITTEN);
  assert.ok(NWRITTEN + 4 <= LINES);
  assert.ok(NWRITTEN + 4 <= PRINT_RESERVED_END);
  assert.ok(TRAP_LINES_END <= PRINT_RESERVED_END);
});

// RFC 0130 P3 (subtask 5). A print list formats each item from the end of the line backwards with putIntBack,
// then writes the whole line once with printLine. The line is PRINT_LINE_START .. PRINT_LINE_LF.
// lineProgram formats the values last to first, so the line reads in source order.
function lineProgram(values: bigint[]): Uint8Array {
  const m = new ModuleBuilder();
  const rt = addTrapRuntime(m);
  addPrintRuntime(m, rt);
  const p = addPrintListRuntime(m, rt);
  const body = new Op().i32Const(PRINT_LINE_LF).localSet(0);
  for (let k = values.length - 1; k >= 0; k--) {
    body.i64Const(values[k]).localGet(0).call(p.putIntBack).localSet(0);
  }
  body.localGet(0).call(p.printLine);
  const start = m.addFunc([], [], body, ['i32']);
  m.exportFunc('_start', start);
  return m.toBytes();
}

test('a print list of 1 and 2 writes 12 and one LF (RFC 0130 P3)', async () => {
  assert.equal(await stdoutOf(lineProgram([1n, 2n])), '12\n');
});

test('a print list keeps a minus sign inside the line: -7 then 10 gives -710', async () => {
  assert.equal(await stdoutOf(lineProgram([-7n, 10n])), '-710\n');
});

test('a print list of PRINT_LIST_MAX smallest Ints fills the line buffer and writes it whole', async () => {
  const min = -9223372036854775808n;
  const values = Array.from({ length: PRINT_LIST_MAX }, () => min);
  assert.equal(await stdoutOf(lineProgram(values)), `${'-9223372036854775808'.repeat(PRINT_LIST_MAX)}\n`);
});

test('the line buffer lies above the trap lines and the iovec, and holds PRINT_LIST_MAX items but not one more', () => {
  assert.ok(TRAP_LINES_END <= PRINT_LIST_IOV);
  assert.ok(PRINT_LIST_IOV + 8 <= PRINT_LINE_START);
  assert.ok(PRINT_LINE_LF < PRINT_RESERVED_END);
  // Each item is at most 20 bytes (the smallest Int with its sign); the LF is the last byte of the line.
  assert.ok(20 * PRINT_LIST_MAX <= PRINT_LINE_LF - PRINT_LINE_START);
  assert.ok(20 * (PRINT_LIST_MAX + 1) > PRINT_LINE_LF - PRINT_LINE_START);
});
