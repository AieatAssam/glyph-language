// Code generation for the walking-skeleton program (RFC 0014 subtask 6, stage 3, extended for the `if`
// and `let` forms of RFC 0109). One function `main` with the io effect. Its body is a list of
// statements: `let IDENT = EXPR`, `put EXPR` (an Int expression), `put TEXT` and `if BOOL BLOCK [else
// BLOCK]`, or an empty body (RFC 0104 `{}`).
// The module is a WASI command: it imports fd_write and proc_exit (through the trap runtime), exports
// memory, and exports `_start` as the function `main`.
//
// Two entry points. generateMain reads a declaration of the RFC 0104 parser (parser/index.ts): its
// body is read from the body's tokens, which the parser has already checked.
// generate reads the old tree of parser/parse.ts, kept for the `fn main() io { print(1) }` form.
//
// ponytail: only these statements are generated. Ceiling: any other statement (a call), callee,
// or function name makes the generator throw; a second `let` or `var` of a name and a `let` or `var`
// in an if block are refused; a bare `ret` only as main's last statement; a declaration beside main
// must be empty, since a call is not generated.
// Upgrade path: the kernel's checker and code generator replace this file one production at a time,
// with a conformance test for each. Statements are not in the tree yet (decl.ts keeps only the block's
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

// The wasm opcodes for the i64 comparisons (which leave an i32) and i32.eqz. The arithmetic operators
// are not opcodes: they call the checked functions of kernel/arith.ts, so overflow and division by
// zero trap with their kinds (RFC 0109 E1, E2, TR1).
const CMP_OPS = new Map<number, number>([
  [Kind.EQ, 0x51], [Kind.NE, 0x52], [Kind.LT, 0x53], [Kind.GT, 0x55], [Kind.LE, 0x57], [Kind.GE, 0x59],
]);
const I32_EQZ = 0x45;

interface Segment { offset: number; bytes: Uint8Array }
// What main's body is, given the print runtime's function indices.
interface Body { code: Op; locals: 'i64'[]; data: Segment[] }
// The state of main's body while it is generated: the code, the locals by name, the names that are
// vars (assignable), the text data and where the next text goes in memory.
interface Ctx {
  code: Op; locals: Map<string, number>; vars: Set<string>; data: Segment[]; dataEnd: number;
  p: PrintRuntime; ar: ArithRuntime;
}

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

// Emits main's statements in order.
function statements(inner: readonly Token[], p: PrintRuntime, ar: ArithRuntime): Body {
  const ctx: Ctx = { code: new Op(), locals: new Map(), vars: new Set(), data: [], dataEnd: DATA_START, p, ar };
  emit(inner, ctx, true);
  return { code: ctx.code, locals: [...ctx.locals.values()].map(() => 'i64' as const), data: ctx.data };
}

// Emits a block's statements into ctx. top is true for main's own block: a let is only generated there.
function emit(inner: readonly Token[], ctx: Ctx, top: boolean): void {
  let i = 0;
  while (i < inner.length) {
    const t = inner[i];
    if (t.kind === Kind.KW_LET || t.kind === Kind.KW_VAR) {
      if (!top) throw new Error('codegen: a let or var inside an if block is not generated yet');
      const [name, eq] = [inner[i + 1], inner[i + 2]];
      if (name?.kind !== Kind.IDENT || eq?.kind !== Kind.ASSIGN) {
        throw new Error('codegen: only `let IDENT = EXPR` and `var IDENT = EXPR` are generated yet');
      }
      // A second let of a name is refused, not given a new local: the skeleton has no rule for
      // rebinding. Reusing the index would be a choice of meaning the RFCs do not make.
      if (ctx.locals.has(name.text ?? '')) {
        throw new Error('codegen: a second let of a name is not generated yet');
      }
      // The value is emitted before the name is bound, so it cannot see the new binding.
      const end = intExpr(inner, i + 3, ctx);
      const index = ctx.locals.size;
      ctx.locals.set(name.text ?? '', index);
      if (t.kind === Kind.KW_VAR) ctx.vars.add(name.text ?? '');
      ctx.code.localSet(index);
      i = end;
    } else if (t.kind === Kind.IDENT && inner[i + 1]?.kind === Kind.ASSIGN) {
      // `IDENT = EXPR` assigns a var. The value is emitted first, then stored in the var's local.
      const index = ctx.locals.get(t.text ?? '');
      if (index === undefined || !ctx.vars.has(t.text ?? '')) {
        throw new Error('codegen: only a var can be assigned');
      }
      i = intExpr(inner, i + 2, ctx);
      ctx.code.localSet(index);
    } else if (t.kind === Kind.KW_RET) {
      // ret ends main. A bare ret as the last statement needs no code, since the module ends anyway.
      if (!top || i + 1 !== inner.length) {
        throw new Error('codegen: ret is generated only as the last statement of main');
      }
      i = inner.length;
    } else if (t.kind === Kind.KW_PUT && inner[i + 1]?.kind === Kind.TEXT) {
      // The text's bytes are placed in memory, and print_text writes them with a LF after.
      const bytes = Buffer.from(inner[i + 1].text ?? '', 'utf8');
      if (ctx.dataEnd + bytes.length > MEMORY_END) throw new Error('codegen: text literals do not fit in memory');
      ctx.data.push({ offset: ctx.dataEnd, bytes });
      ctx.code.i32Const(ctx.dataEnd).i32Const(bytes.length).call(ctx.p.printText);
      ctx.dataEnd += bytes.length;
      i += 2;
    } else if (t.kind === Kind.KW_PUT) {
      // `put EXPR` prints an Int. The expression ends where the next statement starts.
      const end = intExpr(inner, i + 1, ctx);
      ctx.code.call(ctx.p.printInt);
      i = end;
    } else if (t.kind === Kind.KW_IF) {
      i = ifStatement(inner, i, ctx);
    } else if (t.kind === Kind.KW_WH) {
      i = whileStatement(inner, i, ctx);
    } else {
      throw new Error('codegen: this statement is not generated yet');
    }
  }
}

// `wh BOOL BLOCK`: a block around a loop that leaves when the condition is false (RFC 0109 E3, E4).
function whileStatement(inner: readonly Token[], at: number, ctx: Ctx): number {
  ctx.code.block().loop();
  const open = boolExpr(inner, at + 1, ctx);
  if (inner[open]?.kind !== Kind.LBRACE) throw new Error('codegen: a wh needs a block');
  const close = closeOf(inner, open);
  ctx.code.emit(I32_EQZ).brIf(1);
  emit(inner.slice(open + 1, close), ctx, false);
  ctx.code.br(0).end().end();
  return close + 1;
}

// `if BOOL BLOCK [else BLOCK]`. The condition leaves an i32 that the wasm if consumes.
function ifStatement(inner: readonly Token[], at: number, ctx: Ctx): number {
  const condEnd = boolExpr(inner, at + 1, ctx);
  if (inner[condEnd]?.kind !== Kind.LBRACE) throw new Error('codegen: an if needs a block');
  const thenClose = closeOf(inner, condEnd);
  ctx.code.if_();
  emit(inner.slice(condEnd + 1, thenClose), ctx, false);
  let next = thenClose + 1;
  if (inner[next]?.kind === Kind.KW_ELSE) {
    if (inner[next + 1]?.kind !== Kind.LBRACE) throw new Error('codegen: `else if` is not generated yet');
    const elseClose = closeOf(inner, next + 1);
    ctx.code.else_();
    emit(inner.slice(next + 2, elseClose), ctx, false);
    next = elseClose + 1;
  }
  ctx.code.end();
  return next;
}

// A Bool expression: `or` over `and` over `not` over an atom (RFC 0109 E4). Leaves an i32, 1 for true,
// and returns the index after it. The right operand of `or` is generated in the else arm of an if that
// yields the left operand's truth, so it runs only when the left one does not decide the result.
function boolExpr(inner: readonly Token[], at: number, ctx: Ctx): number {
  let end = boolAnd(inner, at, ctx);
  while (inner[end]?.kind === Kind.KW_OR) {
    ctx.code.if_('i32').i32Const(1).else_();
    end = boolAnd(inner, end + 1, ctx);
    ctx.code.end();
  }
  return end;
}

// `and`: the right operand is generated in the then arm, so it runs only when the left one is true.
function boolAnd(inner: readonly Token[], at: number, ctx: Ctx): number {
  let end = boolNot(inner, at, ctx);
  while (inner[end]?.kind === Kind.KW_AND) {
    ctx.code.if_('i32');
    end = boolNot(inner, end + 1, ctx);
    ctx.code.else_().i32Const(0).end();
  }
  return end;
}

// `not` applies to the atom after it. A comparison is not a valid operand of `not` in any valid
// program (RFC 0109 Expressions: not binds tighter than the comparisons), so the atom is not parsed as one.
function boolNot(inner: readonly Token[], at: number, ctx: Ctx): number {
  if (inner[at]?.kind !== Kind.KW_NOT) return boolAtom(inner, at, ctx);
  const end = boolNot(inner, at + 1, ctx);
  ctx.code.emit(I32_EQZ);
  return end;
}

// `true`, `false`, or else a comparison of two Int expressions.
function boolAtom(inner: readonly Token[], at: number, ctx: Ctx): number {
  const t = inner[at];
  if (t?.kind === Kind.KW_TRUE || t?.kind === Kind.KW_FALSE) {
    ctx.code.i32Const(t.kind === Kind.KW_TRUE ? 1 : 0);
    return at + 1;
  }
  if (t?.kind === Kind.LPAREN) throw new Error('codegen: a parenthesized Bool expression is not generated yet');
  return comparison(inner, at, ctx);
}

// `INT_EXPR CMP INT_EXPR`, which leaves an i32 truth value (RFC 0109 E3). Returns the index after it.
function comparison(inner: readonly Token[], at: number, ctx: Ctx): number {
  const left = intExpr(inner, at, ctx);
  const op = CMP_OPS.get(inner[left]?.kind ?? -1);
  if (op === undefined) {
    throw new Error('codegen: a Bool expression that is not a comparison, true or false is not generated yet');
  }
  const end = intExpr(inner, left + 1, ctx);
  ctx.code.emit(op);
  return end;
}

// An Int expression: + and - over * / % over unary minus over an INT, a let name, or a parenthesized
// expression. Each operator calls its checked function of kernel/arith.ts, so overflow and division by
// zero trap (RFC 0109 E1, E2). The literal's range is checked alone, before the minus (RFC 0104 rule 8).
// Leaves an i64 and returns the index after it.
function intExpr(inner: readonly Token[], at: number, ctx: Ctx): number {
  let end = termExpr(inner, at, ctx);
  for (;;) {
    const kind = inner[end]?.kind;
    const fn = kind === Kind.PLUS ? ctx.ar.add : kind === Kind.MINUS ? ctx.ar.sub : undefined;
    if (fn === undefined) return end;
    end = termExpr(inner, end + 1, ctx);
    ctx.code.call(fn);
  }
}

function termExpr(inner: readonly Token[], at: number, ctx: Ctx): number {
  let end = unaryExpr(inner, at, ctx);
  for (;;) {
    const kind = inner[end]?.kind;
    const fn = kind === Kind.STAR ? ctx.ar.mul : kind === Kind.SLASH ? ctx.ar.div : kind === Kind.PERCENT ? ctx.ar.rem : undefined;
    if (fn === undefined) return end;
    end = unaryExpr(inner, end + 1, ctx);
    ctx.code.call(fn);
  }
}

function unaryExpr(inner: readonly Token[], at: number, ctx: Ctx): number {
  if (inner[at]?.kind !== Kind.MINUS) return primaryExpr(inner, at, ctx);
  const end = unaryExpr(inner, at + 1, ctx);
  ctx.code.call(ctx.ar.neg);
  return end;
}

function primaryExpr(inner: readonly Token[], at: number, ctx: Ctx): number {
  const t = inner[at];
  if (t?.kind === Kind.INT) {
    ctx.code.i64Const(intValue(t.text ?? ''));
    return at + 1;
  }
  if (t?.kind === Kind.LPAREN) {
    const end = intExpr(inner, at + 1, ctx);
    if (inner[end]?.kind !== Kind.RPAREN) throw new Error('codegen: a parenthesis is not closed');
    return end + 1;
  }
  if (t?.kind === Kind.IDENT && inner[at + 1]?.kind !== Kind.LPAREN) {
    const index = ctx.locals.get(t.text ?? '');
    if (index === undefined) throw new Error('codegen: `put IDENT` needs a let of that name, which is not generated yet');
    ctx.code.localGet(index);
    return at + 1;
  }
  throw new Error('codegen: this expression is not generated yet');
}

// The index of the `}` that closes the `{` at open. The tokens are a block, whose braces balance.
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
