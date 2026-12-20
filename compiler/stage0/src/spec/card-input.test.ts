// Guards the kernel card lines that RFC 0118 changes (Design 1 to 3). Reads spec/card.md from the
// repository root, which is four directories above this file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const card = readFileSync(path.resolve(here, '../../../../spec/card.md'), 'utf8').split('\n');
const start = card.indexOf('# Card: kernel');
const end = card.indexOf('# Card: diagnostics');
const kernel = card.slice(start, end);
const lineStarting = (prefix: string) => kernel.findIndex((l) => l.startsWith(prefix));

test('the line after the Int: line is the input() line (RFC 0118 Design 1)', () => {
  const i = lineStarting('Int:');
  assert.notEqual(i, -1, 'kernel card has an Int: line');
  assert.equal(
    kernel[i + 1],
    'input(): Int io. Reads one integer per call: skips space, tab, CR, LF, then optional -, then digits. Never reads text. End of input, a non-integer or a value outside Int: trap input. No value marks end; read a count first.',
  );
});

// RFC 0118 Design 2 writes this line with `ex`. RFC 0113 W4 (accepted) made the spelling `example`,
// and `ex` is now an identifier (lexical card), so the card keeps `example`. Only the io clause changes.
test('the Ex: line names only a Bool expression and io calls (RFC 0118 Design 2)', () => {
  const i = lineStarting('Ex:');
  assert.notEqual(i, -1, 'kernel card has an Ex: line');
  assert.equal(kernel[i], 'Ex: example e after a decl; e is Bool; calls no io function.');
});

test('the trap rule line has no input clause (RFC 0118 Design 3)', () => {
  assert.ok(
    kernel.includes('Any function may trap. No mark says so.'),
    'kernel card has the line "Any function may trap. No mark says so."',
  );
  assert.equal(
    kernel.some((l) => l.startsWith('Any function may trap, and input()')),
    false,
    'the old "Any function may trap, and input() ..." line is gone',
  );
});

test('the Trap: line still lists input (RFC 0118 Design 4)', () => {
  const i = lineStarting('Trap:');
  assert.notEqual(i, -1, 'kernel card has a Trap: line');
  assert.ok(kernel[i].includes('input'), 'the Trap: line names input as a trap kind');
});
