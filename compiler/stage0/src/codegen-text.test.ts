// Tests for the text value codegen (RFC 0128 decision 8): a text literal is a static cell, 8-byte aligned, whose
// value is its address; print of a text value loads the bytes' address and length from the cell. Each program
// is compiled through compile() and run in Node, with fd_write recording standard output.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { compile } from './compile.ts';

// Compiles the source, runs main, and returns its standard output.
async function stdoutOf(src: string): Promise<string> {
  const r = compile(Buffer.from(src, 'utf8'));
  assert.ok('wasm' in r, 'reason' in r ? r.reason : 'no module');
  let out = '';
  let mem: WebAssembly.Memory | undefined;
  const { instance } = await WebAssembly.instantiate(r.wasm, {
    wasi_snapshot_preview1: {
      fd_write: (fd: number, iovs: number, n: number, nwritten: number) => {
        const view = new DataView(mem!.buffer);
        let total = 0;
        for (let k = 0; k < n; k++) {
          const buf = view.getUint32(iovs + 8 * k, true);
          const len = view.getUint32(iovs + 8 * k + 4, true);
          if (fd === 1) out += new TextDecoder().decode(new Uint8Array(mem!.buffer, buf, len));
          total += len;
        }
        view.setUint32(nwritten, total, true);
        return 0;
      },
      proc_exit: () => {
        throw new Error('unexpected trap');
      },
    },
  });
  const ex = instance.exports as unknown as { _start: () => void; memory: WebAssembly.Memory };
  mem = ex.memory;
  ex._start();
  return out;
}

test('print of a text literal writes its bytes and a LF (RFC 0128 T10)', async () => {
  assert.equal(await stdoutOf('main io{print"hi"}'), 'hi\n');
});

test('print of the empty text writes only the LF', async () => {
  assert.equal(await stdoutOf('main io{print""}'), '\n');
});

test('two text literals in one program each keep their own cell', async () => {
  assert.equal(await stdoutOf('main io{print"ab"print"cde"}'), 'ab\ncde\n');
});

test('a text literal and an Int print in one program do not overlap', async () => {
  assert.equal(await stdoutOf('main io{print"a"print 7 print"bc"}'), 'a\n7\nbc\n');
});
