// Code generation for the walking-skeleton program (RFC 0014 subtask 6, stage 3): one function
// `main` with the io effect. Its body is a list of statements: `let IDENT = INT` and `var IDENT = INT`,
// `IDENT = INT` or `IDENT = IDENT` for a var, `put INT`, `put -INT`, `put IDENT` (a let or var name),
// `put TEXT`, `if true|false` with blocks and an optional else, and a bare `ret` last, or an empty
// body (RFC 0104 `{}`).
// The module is a WASI command: it imports fd_write and proc_exit (through the trap runtime), exports
// memory, and exports `_start` as the function `main`.
//
// Two entry points. generateMain reads a declaration of the RFC 0104 parser (parser/index.ts): its
// body is read from the body's tokens, which the parser has already checked.
// generate reads the old tree of parser/parse.ts, kept for the `fn main() io { print(1) }` form.
//
// ponytail: only these statements are generated. Ceiling: any other statement, callee, or function
// name makes the generator throw, and a second `let` or `var` of a name is refused. Upgrade
// path: the kernel's checker and code generator replace this file one production at a time, with a
// conformance test for each. Statements are not in the tree yet (decl.ts keeps only the block's
// span), so generateMain reads them from the block's tokens.
import { Buffer } from 'node:buffer';
import { ModuleBuilder, Op } from '../../../toolkit/wasm-encoder.ts';
import { Kind, type Token } from './lexer/token.ts';
import type { Decl } from './parser/decl.ts';
import { addTrapRuntime } from './kernel/rt-trap.ts';
import { addPrintRuntime, PRINT_RESERVED_END, type PrintRuntime } from './kernel/rt-print.ts';
import { INT_MAX } from './kernel/types.ts';
import type { Program } from './parser/parse.ts';

// Where text literals are placed in memory: at or above the print runtime's reserved area.
const DATA_START = PRINT_RESERVED_END;
// One memory page (rt-trap sets the memory to one page).
const MEMORY_END = 65536;

interface Segment { offset: number; bytes: Uint8Array }
// What main's body is, given the print runtime's function indices.
interface Body { code: Op; locals: 'i64'[]; data: Segment[] }

// Returns the bytes of a WASI command module for the old-tree program. Throws an Error for a program
// outside the walking-skeleton shape.
export function generate(tree: Program): Uint8Array {
  const { fn } = tree;
  if (fn.name.text !== 'main') {
    throw new Error(`codegen: the function must be main, not ${fn.name.text}`);
  }
  if (fn.body === null) return moduleOf((): Body => ({ code: new Op(), locals: [], data: [] }));
  if (fn.body.callee.text !== 'print') {
    throw new Error(`codegen: only print can be called, not ${fn.body.callee.text}`);
  }
  const value = intValue(fn.body.arg.text);
  return moduleOf((p) => ({ code: new Op().i64Const(value).call(p.printInt), locals: [], data: [] }));
}

// Returns the bytes of a WASI command module for one declaration of the RFC 0104 parser, with the
// tokens it was parsed from. Throws an Error for a declaration outside the walking-skeleton shape.
export function generateMain(tokens: readonly Token[], decl: Decl): Uint8Array {
  if (decl.name.text !== 'main') {
    throw new Error(`codegen: the function must be main, not ${decl.name.text}`);
  }
  if (decl.params !== null || decl.result !== null) {
    throw new Error('codegen: main takes no parameters and has no result');
  }
  if (decl.examples.length > 0) throw new Error('codegen: examples are not generated yet');
  return moduleOf((p) => statements(innerTokens(tokens, decl), p));
}

// The tokens strictly inside a declaration's block: its statements. The body span runs from `{` to `}`.
function innerTokens(tokens: readonly Token[], decl: Decl): Token[] {
  return tokens.filter(
    (t) => t.kind !== Kind.NEWLINE && t.kind !== Kind.EOF &&
      t.start > decl.body.start && t.end < decl.body.end,
  );
}

// A declaration other than main is never called by the skeleton, so it is accepted only when it is
// empty: no parameters, no result, no io mark, no examples and an empty block. Its body is not generated.
export function checkUnused(tokens: readonly Token[], decl: Decl): void {
  if (decl.params !== null || decl.result !== null || decl.io !== null || decl.examples.length > 0 ||
      innerTokens(tokens, decl).length > 0) {
    throw new Error(`codegen: only an empty declaration other than main is generated yet, not ${decl.name.text}`);
  }
}

// A local of main: its index, and whether it is a var (assignable) rather than a let.
interface Local { index: number; mutable: boolean }
// The locals and data of main's body, shared by the body's nested blocks.
interface Scope { locals: Map<string, Local>; data: Segment[]; dataEnd: number }

// Emits the statements of main's body in order. Each `put` prints, and each `let` sets a local.
function statements(inner: readonly Token[], p: PrintRuntime): Body {
  const scope: Scope = { locals: new Map(), data: [], dataEnd: DATA_START };
  const code = new Op();
  emit(inner, p, scope, code, true);
  return { code, locals: [...scope.locals.values()].map(() => 'i64' as const), data: scope.data };
}

// Emits one block's statements into code. top is true for main's own block: a let is only generated
// there, since the skeleton gives each name one local for the whole function.
function emit(inner: readonly Token[], p: PrintRuntime, scope: Scope, code: Op, top: boolean): void {
  const { locals, data } = scope;
  let i = 0;
  while (i < inner.length) {
    const t = inner[i];
    if (t.kind === Kind.KW_LET || t.kind === Kind.KW_VAR) {
      if (!top) throw new Error('codegen: a let or var inside an if block is not generated yet');
      const [name, eq, value] = [inner[i + 1], inner[i + 2], inner[i + 3]];
      if (name?.kind !== Kind.IDENT || eq?.kind !== Kind.ASSIGN || value?.kind !== Kind.INT) {
        throw new Error('codegen: only `let IDENT = INT` and `var IDENT = INT` are generated yet');
      }
      // A second let of a name is refused, not given a new local: the skeleton has no rule for
      // rebinding. Reusing the index would be a choice of meaning the RFCs do not make.
      if (locals.has(name.text ?? '')) {
        throw new Error('codegen: a second let of a name is not generated yet');
      }
      const index = locals.size;
      locals.set(name.text ?? '', { index, mutable: t.kind === Kind.KW_VAR });
      code.i64Const(intValue(value.text ?? '')).localSet(index);
      i += 4;
    } else if (t.kind === Kind.KW_PUT) {
      const arg = inner[i + 1];
      let width = 2;
      if (arg?.kind === Kind.INT) {
        code.i64Const(intValue(arg.text ?? '')).call(p.printInt);
      } else if (arg?.kind === Kind.MINUS && inner[i + 2]?.kind === Kind.INT) {
        // A negated literal: the literal is range-checked first, then negated.
        code.i64Const(-intValue(inner[i + 2].text ?? '')).call(p.printInt);
        width = 3;
      } else if (arg?.kind === Kind.IDENT && locals.has(arg.text ?? '')) {
        code.localGet(locals.get(arg.text ?? '')?.index ?? 0).call(p.printInt);
      } else if (arg?.kind === Kind.TEXT) {
        // The text's bytes are placed in memory, and print_text writes them with a LF after.
        const bytes = Buffer.from(arg.text ?? '', 'utf8');
        if (scope.dataEnd + bytes.length > MEMORY_END) throw new Error('codegen: text literals do not fit in memory');
        data.push({ offset: scope.dataEnd, bytes });
        code.i32Const(scope.dataEnd).i32Const(bytes.length).call(p.printText);
        scope.dataEnd += bytes.length;
      } else {
        throw new Error('codegen: only `put INT`, `put IDENT` (a let name) and `put TEXT` are generated yet');
      }
      i += width;
    } else if (t.kind === Kind.KW_IF) {
      i = ifStatement(inner, i, p, scope, code);
    } else if (t.kind === Kind.KW_RET) {
      // A bare ret as main's last statement ends main, which the module does anyway.
      if (!top || i !== inner.length - 1) {
        throw new Error('codegen: ret is generated only as the last statement of main, with no value');
      }
      i += 1;
    } else if (t.kind === Kind.IDENT && inner[i + 1]?.kind === Kind.ASSIGN) {
      i = assignment(inner, i, scope, code);
    } else {
      throw new Error('codegen: this statement is not generated yet');
    }
  }
}

// `IDENT = INT` or `IDENT = IDENT` for a var. Returns the index after the statement.
function assignment(inner: readonly Token[], at: number, scope: Scope, code: Op): number {
  const target = scope.locals.get(inner[at].text ?? '');
  if (target === undefined) throw new Error('codegen: assignment to a name that no let or var binds');
  if (!target.mutable) throw new Error('codegen: only a var can be assigned');
  const value = inner[at + 2];
  if (value?.kind === Kind.INT) {
    code.i64Const(intValue(value.text ?? ''));
  } else if (value?.kind === Kind.IDENT && scope.locals.has(value.text ?? '')) {
    code.localGet(scope.locals.get(value.text ?? '')?.index ?? 0);
  } else {
    throw new Error('codegen: only `IDENT = INT` and `IDENT = IDENT` are generated yet');
  }
  code.localSet(target.index);
  return at + 3;
}

// `if true BLOCK [else BLOCK]` or `if false ...`. The condition is a literal, so it is a constant
// and the blocks are emitted with the wasm if and else. Returns the index after the statement.
function ifStatement(inner: readonly Token[], at: number, p: PrintRuntime, scope: Scope, code: Op): number {
  const cond = inner[at + 1];
  if (cond?.kind !== Kind.KW_TRUE && cond?.kind !== Kind.KW_FALSE) {
    throw new Error('codegen: only `if true` and `if false` are generated yet');
  }
  if (inner[at + 2]?.kind !== Kind.LBRACE) throw new Error('codegen: an if needs a block');
  const thenClose = closeOf(inner, at + 2);
  code.i32Const(cond.kind === Kind.KW_TRUE ? 1 : 0).if_();
  emit(inner.slice(at + 3, thenClose), p, scope, code, false);
  let next = thenClose + 1;
  if (inner[next]?.kind === Kind.KW_ELSE) {
    if (inner[next + 1]?.kind !== Kind.LBRACE) throw new Error('codegen: `else if` is not generated yet');
    const elseClose = closeOf(inner, next + 1);
    code.else_();
    emit(inner.slice(next + 2, elseClose), p, scope, code, false);
    next = elseClose + 1;
  }
  code.end();
  return next;
}

// The index of the `}` that closes the `{` at open. The tokens are main's block, whose braces balance.
function closeOf(inner: readonly Token[], open: number): number {
  let depth = 0;
  for (let j = open; j < inner.length; j++) {
    if (inner[j].kind === Kind.LBRACE) depth++;
    else if (inner[j].kind === Kind.RBRACE && --depth === 0) return j;
  }
  throw new Error('codegen: a block is not closed');
}

// The lexer keeps the digits as written. A value above INT_MAX is the checker's E0500, which does
// not exist yet, so codegen refuses it rather than wrap it.
function intValue(text: string): bigint {
  const value = BigInt(text);
  if (value > INT_MAX) throw new Error('codegen: integer literal is above the Int range');
  return value;
}

// The module for `main`. body is called once the runtime exists, so it can name the print functions.
function moduleOf(body: (p: PrintRuntime) => Body): Uint8Array {
  const m = new ModuleBuilder();
  const rt = addTrapRuntime(m);
  const p = addPrintRuntime(m, rt);
  const { code, locals, data } = body(p);
  for (const d of data) m.addData(d.offset, d.bytes);
  const main = m.addFunc([], [], code, locals);
  m.exportFunc('_start', main);
  return m.toBytes();
}
