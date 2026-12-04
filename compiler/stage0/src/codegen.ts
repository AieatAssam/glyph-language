// Code generation for the walking-skeleton program (RFC 0014 subtask 6, stage 3): one function
// `main` with the io effect. Its body is a list of statements: `let IDENT = INT`, `put EXPR` (an Int
// expression over INT, let names and the operators of kernel/arith.ts) and `put TEXT`, or an empty body
// (RFC 0104 `{}`).
// The module is a WASI command: it imports fd_write and proc_exit (through the trap runtime), exports
// memory, and exports `_start` as the function `main`.
//
// Two entry points. generateMain reads a declaration of the RFC 0104 parser (parser/index.ts): its
// body is read from the body's tokens, which the parser has already checked.
// generate reads the old tree of parser/parse.ts, kept for the `fn main() io { print(1) }` form.
//
// ponytail: only these statements are generated. Ceiling: any other statement, callee, or function
// name makes the generator throw, `var` is refused, and a second `let` of a name is refused. Upgrade
// path: the kernel's checker and code generator replace this file one production at a time, with a
// conformance test for each. Statements are not in the tree yet (decl.ts keeps only the block's
// span), so generateMain reads them from the block's tokens.
import { Buffer } from 'node:buffer';
import { ModuleBuilder, Op } from '../../../toolkit/wasm-encoder.ts';
import { Kind, type Token } from './lexer/token.ts';
import type { Decl } from './parser/decl.ts';
import { addTrapRuntime } from './kernel/rt-trap.ts';
import { addArith, type ArithRuntime } from './kernel/arith.ts';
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
  return moduleOf((p, ar) => statements(statementTokens(tokens, decl), p, ar));
}

// The tokens strictly inside a declaration's block: its statements. The body span runs from `{` to `}`.
function statementTokens(tokens: readonly Token[], decl: Decl): Token[] {
  return tokens.filter(
    (t) => t.kind !== Kind.NEWLINE && t.kind !== Kind.EOF &&
      t.start > decl.body.start && t.end < decl.body.end,
  );
}

// True for a declaration with no parameters, no result, no examples and an empty body, such as `f{}`.
// Nothing can call it, since a call is not generated, so the skeleton accepts it beside main.
export function isEmptyDecl(tokens: readonly Token[], decl: Decl): boolean {
  return decl.params === null && decl.result === null && decl.examples.length === 0 &&
    statementTokens(tokens, decl).length === 0;
}

// Emits the statements in order. Each `put` prints an Int expression or a text, and each `let` sets a local.
function statements(inner: readonly Token[], p: PrintRuntime, ar: ArithRuntime): Body {
  const code = new Op();
  const locals = new Map<string, number>();
  const data: Segment[] = [];
  let dataEnd = DATA_START;
  let i = 0;
  while (i < inner.length) {
    const t = inner[i];
    if (t.kind === Kind.KW_LET) {
      const [name, eq, value] = [inner[i + 1], inner[i + 2], inner[i + 3]];
      if (name?.kind !== Kind.IDENT || eq?.kind !== Kind.ASSIGN || value?.kind !== Kind.INT) {
        throw new Error('codegen: only `let IDENT = INT` is generated yet');
      }
      // A second let of a name is refused, not given a new local: the skeleton has no rule for
      // rebinding. Reusing the index would be a choice of meaning the RFCs do not make.
      if (locals.has(name.text ?? '')) {
        throw new Error('codegen: a second let of a name is not generated yet');
      }
      const index = locals.size;
      locals.set(name.text ?? '', index);
      code.i64Const(intValue(value.text ?? '')).localSet(index);
      i += 4;
    } else if (t.kind === Kind.KW_PUT && inner[i + 1]?.kind === Kind.TEXT) {
      // The text's bytes are placed in memory, and print_text writes them with a LF after.
      const bytes = Buffer.from(inner[i + 1].text ?? '', 'utf8');
      if (dataEnd + bytes.length > MEMORY_END) throw new Error('codegen: text literals do not fit in memory');
      data.push({ offset: dataEnd, bytes });
      code.i32Const(dataEnd).i32Const(bytes.length).call(p.printText);
      dataEnd += bytes.length;
      i += 2;
    } else if (t.kind === Kind.KW_PUT) {
      // `put EXPR` prints an Int. The expression ends where the next statement starts.
      const end = intExpr(inner, i + 1, locals, ar, code);
      code.call(p.printInt);
      i = end;
    } else {
      throw new Error('codegen: this statement is not generated yet');
    }
  }
  return { code, locals: [...locals.values()].map(() => 'i64' as const), data };
}

// An Int expression: + and - over * / % over unary minus over an INT, a let name, or a parenthesized
// expression. Each operator calls its checked function of kernel/arith.ts, so overflow and division by
// zero trap (RFC 0109 E1, E2). The literal's range is checked alone, before the minus (RFC 0104 rule 8).
// Leaves an i64 and returns the index after it.
function intExpr(inner: readonly Token[], at: number, locals: Map<string, number>, ar: ArithRuntime, code: Op): number {
  let end = termExpr(inner, at, locals, ar, code);
  for (;;) {
    const kind = inner[end]?.kind;
    const fn = kind === Kind.PLUS ? ar.add : kind === Kind.MINUS ? ar.sub : undefined;
    if (fn === undefined) return end;
    end = termExpr(inner, end + 1, locals, ar, code);
    code.call(fn);
  }
}

function termExpr(inner: readonly Token[], at: number, locals: Map<string, number>, ar: ArithRuntime, code: Op): number {
  let end = unaryExpr(inner, at, locals, ar, code);
  for (;;) {
    const kind = inner[end]?.kind;
    const fn = kind === Kind.STAR ? ar.mul : kind === Kind.SLASH ? ar.div : kind === Kind.PERCENT ? ar.rem : undefined;
    if (fn === undefined) return end;
    end = unaryExpr(inner, end + 1, locals, ar, code);
    code.call(fn);
  }
}

function unaryExpr(inner: readonly Token[], at: number, locals: Map<string, number>, ar: ArithRuntime, code: Op): number {
  if (inner[at]?.kind !== Kind.MINUS) return primaryExpr(inner, at, locals, ar, code);
  const end = unaryExpr(inner, at + 1, locals, ar, code);
  code.call(ar.neg);
  return end;
}

function primaryExpr(inner: readonly Token[], at: number, locals: Map<string, number>, ar: ArithRuntime, code: Op): number {
  const t = inner[at];
  if (t?.kind === Kind.INT) {
    code.i64Const(intValue(t.text ?? ''));
    return at + 1;
  }
  if (t?.kind === Kind.LPAREN) {
    const end = intExpr(inner, at + 1, locals, ar, code);
    if (inner[end]?.kind !== Kind.RPAREN) throw new Error('codegen: a parenthesis is not closed');
    return end + 1;
  }
  if (t?.kind === Kind.IDENT && inner[at + 1]?.kind !== Kind.LPAREN) {
    const index = locals.get(t.text ?? '');
    if (index === undefined) throw new Error('codegen: `put IDENT` needs a let of that name, which is not generated yet');
    code.localGet(index);
    return at + 1;
  }
  throw new Error('codegen: this expression is not generated yet');
}

// The lexer keeps the digits as written. A value above INT_MAX is the checker's E0500, which does
// not exist yet, so codegen refuses it rather than wrap it.
function intValue(text: string): bigint {
  const value = BigInt(text);
  if (value > INT_MAX) throw new Error('codegen: integer literal is above the Int range');
  return value;
}

// The module for `main`. body is called once the runtime exists, so it can name the print functions.
function moduleOf(body: (p: PrintRuntime, ar: ArithRuntime) => Body): Uint8Array {
  const m = new ModuleBuilder();
  const rt = addTrapRuntime(m);
  const p = addPrintRuntime(m, rt);
  const ar = addArith(m, rt);
  const { code, locals, data } = body(p, ar);
  for (const d of data) m.addData(d.offset, d.bytes);
  const main = m.addFunc([], [], code, locals);
  m.exportFunc('_start', main);
  return m.toBytes();
}
