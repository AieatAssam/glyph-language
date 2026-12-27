// Code generation for the walking-skeleton programs (RFC 0014 subtask 6, stage 3, extended for the `if`,
// `let`, function and call forms of RFC 0105 and RFC 0109). Each declaration of the program is one wasm
// function; main is the entry, with the io effect. Int is i64 and Bool is i32 (1 for true). Generated:
// `let` and `var` of an Int value, `put` of an Int value or text, `IDENT = EXPR`, calls as statements or
// inside Int and Bool expressions, `if` and `wh` on a Bool expression, `ret` from any block of a
// declaration, and declarations with Int or Bool parameters and an Int or Bool result. The module
// is a WASI command: it imports fd_write and proc_exit (through the trap runtime), exports memory, and
// exports `_start` as the function `main`. Each function enters the call-depth counter on entry and
// leaves it on every exit, so a call that would make the depth 10001 traps stack-exhausted (RFC 0109 TR2).
//
// One entry point. generateProgram reads the declarations of the RFC 0104 parser (parser/index.ts):
// each body is read from the body's tokens, which the parser has already checked.
//
// Arithmetic traps through the checked functions of kernel/arith.ts (RFC 0109 E1, E2). `and` and `or`
// short-circuit (E4): the right operand is generated inside a wasm if, so it runs only when the left
// operand does not decide the result.
// ponytail: only these forms are generated. Ceiling: a Bool name is generated only as a whole condition
// or operand (a Bool parameter); a parenthesized Bool expression, Bool values in let, var or put, Bool
// `==` and `!=`, and `else if` are refused. Examples
// are Bool expressions, run at build. Each let or var of a block is a wasm local of its own, so a
// shadowing name gets a new local, and the outer local is back in view when the block ends (RFC 0109 B3).
// Upgrade path: the kernel's checker and code generator replace this file one production at a time,
// with a conformance test for each. Statements are not in the tree yet (decl.ts keeps only the block's
// span), so the generator reads them from the block's tokens.
import { Buffer } from 'node:buffer';
import { ModuleBuilder, Op } from '../../../toolkit/wasm-encoder.ts';
import { Kind, type Token } from './lexer/token.ts';
import type { Decl } from './parser/decl.ts';
import { addTrapRuntime } from './kernel/rt-trap.ts';
import { addArith, type ArithRuntime } from './kernel/arith.ts';
import { addCounters } from './kernel/rt-count.ts';
import {
  addPrintListRuntime, addPrintRuntime, PRINT_LINE_LF, PRINT_LIST_MAX, PRINT_RESERVED_END, type PrintListRuntime, type PrintRuntime,
} from './kernel/rt-print.ts';
import { addByteReader, addInputRuntime, addReadInt, addReadMore, INPUT_RESERVED_END } from './kernel/rt-input.ts';
import { addHeapRuntime, HEAP_BASE } from './kernel/rt-heap.ts';
import { addArrayRuntime, type ArrayRuntime } from './kernel/rt-array.ts';
import { addTextRuntime, TEXT_HEADER, type TextRuntime } from './kernel/rt-text.ts';
import { addLineRuntime } from './kernel/rt-line.ts';
import { INT_MAX, MAX_STEPS, TRAP_KINDS } from './kernel/types.ts';
import { constructValue, recTypes, type RecType, type Slot, type TagInfo, type TypeDeclLike } from './codegen-records.ts';

// Where text literals are placed in memory: at or above the print runtime's reserved area, or above the
// input runtime's cells when the program calls input (RFC 0114 subtask 6).
const DATA_START = PRINT_RESERVED_END;
// The name of the built-in that reads standard input (RFC 0114 I1).
const INPUT = 'input';
// The name of the built-in that tests for end of input (RFC 0129 M1).
const MORE = 'more';
// The name of the built-in that reads one line of standard input (RFC 0128 T8).
const LINE = 'line';
// The array built-ins (RFC 0115 A1 to A3). Each is a call of a name the checker reserves (A6).
const ARR = 'arr';
const LEN = 'len';
const PUSH = 'push';
// The Text built-in at(t, i) (RFC 0128 T7). The checker reserves the name (B5, T1).
const AT = 'at';
// The Byte built-in int(b) (RFC 0124 Y4). A Byte is an i64 like an Int, so int emits no code of its own.
const INT = 'int';
// The Byte built-in byte(n) (RFC 0124 Y4, Y8). Its range is 0 through BYTE_MAX (Y1).
const BYTE = 'byte';
const BYTE_MAX = 255;
// One memory page (rt-trap sets the memory to one page).
const MEMORY_END = 65536;

// The wasm opcodes for the i64 comparisons (which leave an i32) and i32.eqz. The arithmetic operators
// are not opcodes: they call the checked functions of kernel/arith.ts, so overflow and division by
// zero trap with their kinds (RFC 0109 E1, E2, TR1).
const CMP_OPS = new Map<number, number>([
  [Kind.EQ, 0x51], [Kind.NE, 0x52], [Kind.LT, 0x53], [Kind.GT, 0x55], [Kind.LE, 0x57], [Kind.GE, 0x59],
]);
const I32_EQZ = 0x45;
// i32.eq, and i32.wrap_i64 (a match's Bool binder read from an i64 slot).
const I32_EQ = 0x46;
const I32_WRAP_I64 = 0xa7;

interface Segment { offset: number; bytes: Uint8Array }
// A value's type in codegen: a scalar's wasm type (Int is i64, Bool is i32), or a declared type (RFC 0116
// Decision 2), whose value is its flattened slots.
// `arr` is an array of Int (RFC 0115 T1): a handle, which is one i32 slot.
// `text` is a Text value (RFC 0128 T2): the address of its cell, which is one i32 slot.
type VT = 'i32' | 'i64' | 'arr' | 'text' | RecType;
// The type of a result: a VT, or null for no result.
type Result = VT | null;
// A declaration's function: its index, the type of each parameter, and its result.
interface Fn { index: number; params: VT[]; result: Result }
// State shared by every function of the program: the functions by name, the text data, the print and
// checked arithmetic functions, the trap function, and the call-depth enter and leave functions (TR2).
// readInt is the function index of read_int, or null when the program calls neither input nor more (RFC 0114).
// readMore is the function index of read_more, or null when the program does not call more (RFC 0129).
// types and tags are the declared types and their tags (RFC 0116).
// arrays is null when the program uses no array (then no heap is added). dataLimit is the first byte text
// literals may not reach: the heap base when the program has a heap, else the end of the memory page.
// text is the text runtime (text_eq), or null when the program names no Text (RFC 0128).
// pl is the print list's helpers (RFC 0130), or null when the program has no comma.
interface Unit { fns: Map<string, Fn>; data: Segment[]; dataEnd: number; dataLimit: number; p: PrintRuntime; pl: PrintListRuntime | null; ar: ArithRuntime; trap: number; enter: number; leave: number; readInt: number | null; readMore: number | null; readLine: number | null; types: Map<string, RecType>; tags: Map<string, TagInfo>; arrays: ArrayRuntime | null; text: TextRuntime | null }
// A name bound by a parameter, let or var: its first wasm local (a declared value has one per slot, in
// order), whether it is a var (assignable), and its type.
interface Binding { index: number; isVar: boolean; type: VT }
// The names bound by one block. The parameters are the first scope of a body, and the body's own
// statements bind into that same scope (RFC 0109 B4).
type Scope = Map<string, Binding>;
// The state of one function's body while it is generated: its scopes from outermost to innermost, and
// the type of each wasm local it has made so far (parameters first). steps is the local that counts the
// frame's wh condition evaluations (RFC 0109 TR3), or null until the first wh makes it.
interface Ctx { unit: Unit; code: Op; scopes: Scope[]; locals: Slot[]; result: Result; steps: number | null }

// Returns the bytes of a WASI command module for the declarations of one program, with the tokens
// they were parsed from and the program's type declarations (RFC 0116). main is the entry. Throws an
// Error for a program outside the shape generated.
export function generateProgram(tokens: readonly Token[], decls: readonly Decl[], typeDecls: readonly TypeDeclLike[] = []): Uint8Array {
  const main = decls.find((d) => d.name.text === 'main');
  if (main === undefined) throw new Error(`codegen: the function must be main, not ${decls[0]?.name.text ?? ''}`);
  if (main.params !== null || main.result !== null) {
    throw new Error('codegen: main takes no parameters and has no result');
  }
  const m = new ModuleBuilder();
  // A program calls input when a token `input(` appears. The checker refuses input in an example (EX2),
  // so the token scan covers every call. The fd_read import must come before any local function, so it
  // is added first (RFC 0114 Conflicts 4): a program with no call gets no import and no change.
  const usesInput = tokens.some((t, i) => t.kind === Kind.IDENT && t.text === INPUT && tokens[i + 1]?.kind === Kind.LPAREN);
  // line() reads standard input through the same byte reader as input() (RFC 0128 T9), so it needs the reader too.
  const usesLine = tokens.some((t, i) => t.kind === Kind.IDENT && t.text === LINE && tokens[i + 1]?.kind === Kind.LPAREN);
  // more() reads standard input through the same byte reader (RFC 0129 Conflicts 3), so it needs the reader too.
  const usesMore = tokens.some((t, i) => t.kind === Kind.IDENT && t.text === MORE && tokens[i + 1]?.kind === Kind.LPAREN);
  const usesReader = usesInput || usesLine || usesMore;
  const input = usesReader ? addInputRuntime(m) : null;
  const rt = addTrapRuntime(m);
  // A program uses an array when a token `[` (in a type or an index) or `arr` appears (RFC 0115 A1). Only then
  // are the array runtime and the heap added, after the trap runtime they call and before any local function
  // (RFC 0115 H1). line() cells come from the heap too (RFC 0128 T11), so line() adds the heap alone.
  const usesArray = tokens.some((t) => t.kind === Kind.LBRACKET || (t.kind === Kind.IDENT && t.text === ARR));
  const heap = usesArray || usesLine ? addHeapRuntime(m, rt) : null;
  const arrays = usesArray && heap !== null ? addArrayRuntime(m, heap, rt) : null;
  // A program names Text when a text literal, the name Text, or line() appears (RFC 0128). Only then is text_eq added.
  const usesText = usesLine || tokens.some((t) => t.kind === Kind.TEXT || (t.kind === Kind.IDENT && t.text === 'Text'));
  const text = usesText ? addTextRuntime(m, rt) : null;
  const p = addPrintRuntime(m, rt);
  // A print list (RFC 0130 P1) needs its line helpers. They are added only when the program has a comma, so a
  // program with no comma keeps its bytes (RFC 0129 Conflicts 3 and 4).
  const pl = tokens.some((t) => t.kind === Kind.COMMA) ? addPrintListRuntime(m, rt) : null;
  const reader = input === null ? null : addByteReader(m, input);
  const readInt = reader === null ? null : addReadInt(m, rt, reader).readInt;
  // read_more is added only when the program calls more, after read_int, so read_int keeps its index and a
  // program with only input() keeps its bytes (RFC 0129 Conflicts 3 and 4).
  const readMore = usesMore && reader !== null ? addReadMore(m, reader).readMore : null;
  // read_line is added only when the program calls line(), which needs the reader and the heap (RFC 0128 T8, T11).
  const readLine = usesLine && reader !== null && heap !== null ? addLineRuntime(m, rt, reader, heap).readLine : null;
  const ar = addArith(m, rt);
  const counters = addCounters(m, rt);
  const rec = recTypes(typeDecls);
  const unit: Unit = {
    fns: new Map(), data: [], dataEnd: usesReader ? INPUT_RESERVED_END : DATA_START,
    dataLimit: heap === null ? MEMORY_END : HEAP_BASE, p, pl, ar, trap: rt.trap,
    enter: counters.enter, leave: counters.leave, readInt, readMore, readLine, types: rec.types, tags: rec.tags, arrays, text,
  };
  // Every function is declared before any body is emitted, so a call may name a later declaration.
  const pending: Array<{ decl: Decl; fn: Fn }> = [];
  for (const decl of decls) {
    const name = decl.name.text ?? '';
    if (unit.fns.has(name)) throw new Error(`codegen: two declarations named ${name} are not generated yet`);
    const params = (decl.params ?? []).map((prm) => paramType(prm.type.text, unit));
    const result = resultOf(decl, unit);
    const index = m.declareFunc(params.flatMap(slotsOfVT), result === null ? [] : slotsOfVT(result));
    const fn: Fn = { index, params, result };
    unit.fns.set(name, fn);
    pending.push({ decl, fn });
  }
  for (const { decl, fn } of pending) {
    const body = bodyOf(tokens, decl, fn, unit);
    m.defineFunc(fn.index, body.code, body.locals);
  }
  for (const seg of unit.data) m.addData(seg.offset, seg.bytes);
  // Each example is one Bool expression in a function of its own, with no parameters (RFC 0109 EX3).
  const checks: Array<{ name: string; start: number; end: number }> = [];
  for (const decl of decls) {
    for (const ex of decl.examples) {
      const inner = tokensWithin(tokens, ex.start, ex.end);
      const ctx: Ctx = { unit, code: new Op(), scopes: [new Map()], locals: [], result: 'i32', steps: null };
      // Entry to an example resets the heap (RFC 0115 EX, H4), since all examples share one instance here.
      if (unit.arrays !== null) ctx.code.call(unit.arrays.reset);
      if (boolExpr(inner, 0, ctx) !== inner.length) throw new Error('codegen: an example must be one Bool expression');
      const name = `example${checks.length}`;
      m.exportFunc(name, m.addFunc([], ['i32'], ctx.code));
      checks.push({ name, start: ex.start, end: ex.end });
    }
  }
  m.exportFunc('_start', unit.fns.get('main')?.index ?? 0);
  const bytes = m.toBytes();
  runExamples(bytes, checks);
  return bytes;
}

// The tokens after the `ex` token at byte start, up to byte end: an example's expression.
function tokensWithin(tokens: readonly Token[], start: number, end: number): Token[] {
  return tokens.filter(
    (t) => t.kind !== Kind.NEWLINE && t.kind !== Kind.EOF && t.start > start && t.end <= end,
  );
}

// Runs each example's function in Node's WebAssembly (RFC 0109 EX3). A false result, or a trap, is
// E0202 at the example's `ex`. A Bool expression writes nothing, so fd_write is a stub, and proc_exit
// marks the trap and stops the call. fd_read is a stub too: a program that calls input imports it, and an
// example never calls it (EX2), so the stub only lets the instance link (RFC 0114 subtask 8).
// A loop inside a called function is bounded by its frame's step budget (TR3), so an example cannot hang
// the build. The failure is an ExampleError, which carries the span from `ex` to the end of the
// expression, so check.ts can write the E0202 record (RFC 0109 EX3).
export class ExampleError extends Error {
  readonly start: number;
  readonly end: number;
  constructor(start: number, end: number) {
    super(`E0202 at byte ${start}: example is false or traps`);
    this.name = 'ExampleError';
    this.start = start;
    this.end = end;
  }
}
const WASI = 'wasi_snapshot_preview1';
function runExamples(bytes: Uint8Array, checks: readonly { name: string; start: number; end: number }[]): void {
  if (checks.length === 0) return;
  let trapped = false;
  const imports = {
    [WASI]: {
      fd_write: () => 0,
      fd_read: () => 0,
      proc_exit: () => {
        trapped = true;
        throw new Error('trap');
      },
    },
  };
  const exports = new WebAssembly.Instance(new WebAssembly.Module(bytes), imports).exports;
  for (const check of checks) {
    let value = 0;
    try {
      value = (exports[check.name] as () => number)();
    } catch {
      trapped = true;
    }
    if (trapped || value !== 1) throw new ExampleError(check.start, check.end);
  }
}

// The type of a parameter's type name: Int is i64, Bool is i32 (RFC 0109 T1, T2), and a declared type name
// is that type (RFC 0116 D4).
function paramType(text: string | undefined, unit: Unit): VT {
  if (text === 'Int' || text === 'Byte') return 'i64';
  if (text === 'Bool') return 'i32';
  if (text === '[Int]') return 'arr';
  if (text === 'Text') return 'text';
  const rt = text === undefined ? undefined : unit.types.get(text);
  if (rt !== undefined) return rt;
  throw new Error('codegen: only Int, Bool and declared parameter types are generated yet');
}

// The type of a declaration's result (RFC 0109 T1, T2; RFC 0116 D4).
function resultOf(decl: Decl, unit: Unit): Result {
  if (decl.result === null) return null;
  return paramType(decl.result.text, unit);
}

// The wasm types of one value: one per slot (RFC 0116 Decision 2). A scalar is one slot.
function slotsOfVT(t: VT): Slot[] {
  if (t === 'arr' || t === 'text') return ['i32'];
  return typeof t === 'string' ? [t] : t.slots;
}

// The tokens strictly inside a declaration's block: its statements. The body span runs from `{` to `}`.
function innerTokens(tokens: readonly Token[], decl: Decl): Token[] {
  return tokens.filter(
    (t) => t.kind !== Kind.NEWLINE && t.kind !== Kind.EOF &&
      t.start > decl.body.start && t.end < decl.body.end,
  );
}

// The code and locals of one declaration's function. Its parameters are locals 0 to arity - 1.
function bodyOf(tokens: readonly Token[], decl: Decl, fn: Fn, unit: Unit): { code: Op; locals: Slot[] } {
  const ctx: Ctx = { unit, code: new Op(), scopes: [new Map()], locals: [], result: fn.result, steps: null };
  // Entry to main resets the heap (RFC 0115 H4): a run starts with an empty heap.
  if (decl.name.text === 'main' && unit.arrays !== null) ctx.code.call(unit.arrays.reset);
  // Entry adds one level to the call depth, and traps stack-exhausted past MAX_DEPTH (RFC 0109 TR2).
  // Every exit below, a ret or the end of a body with no result, takes that level back.
  ctx.code.call(unit.enter);
  (decl.params ?? []).forEach((prm, i) => {
    const name = prm.name.text ?? '';
    if (ctx.scopes[0].has(name)) throw new Error('codegen: a second parameter of a name is not generated yet');
    bind(ctx, name, false, fn.params[i]);
  });
  const returns = emit(innerTokens(tokens, decl), ctx);
  if (fn.result !== null && !returns) throw new Error('codegen: a declaration with a result must end with ret');
  // A result function whose last item is an if with both arms returning leaves nothing on the stack
  // at its end, which wasm rejects. unreachable is valid there and never runs: every path has returned.
  // A function with no result falls off its end, so it leaves the depth here.
  if (fn.result !== null) ctx.code.unreachable();
  else ctx.code.call(unit.leave);
  const paramSlots = fn.params.flatMap(slotsOfVT).length;
  return { code: ctx.code, locals: ctx.locals.slice(paramSlots) };
}

// Adds a wasm local of the given type and returns its index.
function newLocal(ctx: Ctx, ty: Slot): number {
  ctx.locals.push(ty);
  return ctx.locals.length - 1;
}

// Binds a name in the innermost scope to new wasm locals, one per slot of its type, and returns the index
// of the first. A second binding of a name in the same scope is refused, not given new locals: the rule
// for it is the checker's (RFC 0109 B4), and no other meaning is chosen here. A let or var is an Int or
// Bool, or a declared value; a parameter has the type its declaration gives.
function bind(ctx: Ctx, name: string, isVar: boolean, type: VT = 'i64'): number {
  const scope = ctx.scopes[ctx.scopes.length - 1];
  if (scope.has(name)) throw new Error('codegen: a second let of a name is not generated yet');
  const first = ctx.locals.length;
  for (const slot of slotsOfVT(type)) newLocal(ctx, slot);
  scope.set(name, { index: first, isVar, type });
  return first;
}

// The binding a name refers to: the innermost scope that binds it (RFC 0109 B3).
function lookup(ctx: Ctx, name: string): Binding | undefined {
  for (let s = ctx.scopes.length - 1; s >= 0; s--) {
    const b = ctx.scopes[s].get(name);
    if (b !== undefined) return b;
  }
  return undefined;
}

// Emits a nested block's statements in a scope of their own, so a name bound in it is not visible after
// it (RFC 0109 B3, B5). Returns whether the block returns (F3).
function block(inner: readonly Token[], ctx: Ctx): boolean {
  ctx.scopes.push(new Map());
  const returns = emit(inner, ctx);
  ctx.scopes.pop();
  return returns;
}

// Emits a block's statements into ctx, in the current scope. Returns whether the block returns (RFC 0109
// F3): its last statement is a ret, or an if whose two arms both return.
function emit(inner: readonly Token[], ctx: Ctx): boolean {
  let i = 0;
  let returns = false;
  while (i < inner.length) {
    const t = inner[i];
    returns = false;
    if (t.kind === Kind.KW_LET || t.kind === Kind.KW_VAR) {
      const [name, eq] = [inner[i + 1], inner[i + 2]];
      if (name?.kind !== Kind.IDENT || eq?.kind !== Kind.ASSIGN) {
        throw new Error('codegen: only `let IDENT = EXPR` and `var IDENT = EXPR` are generated yet');
      }
      // The value is emitted before the name is bound, so it cannot see the new binding. A declared value
      // binds one local per slot; its slots are stored from the last down, as they were pushed in order.
      const rt = recAt(inner, i + 3, ctx);
      if (arrAt(inner, i + 3, ctx)) {
        // An array value is a handle: the binding holds the same cell as the value (RFC 0115 M1).
        const end = arrExpr(inner, i + 3, ctx);
        ctx.code.localSet(bind(ctx, name.text ?? '', t.kind === Kind.KW_VAR, 'arr'));
        i = end;
      } else if (textAt(inner, i + 3, ctx)) {
        // A text value is the address of its cell: one i32 (RFC 0128 T2, T3).
        const end = textValue(inner, i + 3, ctx);
        ctx.code.localSet(bind(ctx, name.text ?? '', t.kind === Kind.KW_VAR, 'text'));
        i = end;
      } else if (rt !== null) {
        const end = recExpr(inner, i + 3, ctx, rt);
        const first = bind(ctx, name.text ?? '', t.kind === Kind.KW_VAR, rt);
        for (let j = rt.slots.length - 1; j >= 0; j--) ctx.code.localSet(first + j);
        i = end;
      } else {
        const end = intExpr(inner, i + 3, ctx);
        ctx.code.localSet(bind(ctx, name.text ?? '', t.kind === Kind.KW_VAR));
        i = end;
      }
    } else if (t.kind === Kind.IDENT && inner[i + 1]?.kind === Kind.ASSIGN) {
      // `IDENT = EXPR` assigns a var. The value is emitted first, then stored in the var's local(s).
      const b = lookup(ctx, t.text ?? '');
      if (b === undefined || !b.isVar) throw new Error('codegen: only a var can be assigned');
      if (b.type === 'arr') {
        i = arrExpr(inner, i + 2, ctx);
        ctx.code.localSet(b.index);
      } else if (b.type === 'text') {
        i = textValue(inner, i + 2, ctx);
        ctx.code.localSet(b.index);
      } else if (isRec(b.type)) {
        i = recExpr(inner, i + 2, ctx, b.type);
        for (let j = b.type.slots.length - 1; j >= 0; j--) ctx.code.localSet(b.index + j);
      } else {
        i = intExpr(inner, i + 2, ctx);
        ctx.code.localSet(b.index);
      }
    } else if (t.kind === Kind.IDENT && inner[i + 1]?.kind === Kind.LBRACKET) {
      // `NAME[INT]=INT` writes an element of an array (RFC 0115 A5). It changes the contents, not the name (M2).
      i = indexWrite(inner, i, ctx);
    } else if (t.kind === Kind.IDENT && inner[i + 1]?.kind === Kind.LPAREN) {
      // A call as a statement. A result that is not used is dropped, slot by slot.
      i = call(inner, i, ctx);
      const result = builtinResult(t.text ?? '') ?? ctx.unit.fns.get(t.text ?? '')?.result;
      if (result) for (let j = slotsOfVT(result).length; j > 0; j--) ctx.code.drop();
    } else if (t.kind === Kind.KW_RETURN) {
      // ret returns from the declaration, from any block that holds it (the parser made it the last item
      // of its block). Its value, if any, is left on the stack, then the depth is left (TR2), then the
      // function returns. leave touches no stack value, so the value stays for the return.
      if (i + 1 === inner.length) {
        if (ctx.result !== null) throw new Error('codegen: a declaration with a result must return a value');
      } else {
        if (ctx.result === null) throw new Error('codegen: a declaration with no result cannot return a value');
        const end = exprAs(inner, i + 1, ctx, ctx.result);
        if (end !== inner.length) throw new Error('codegen: ret is generated only as the last statement of a block');
      }
      ctx.code.call(ctx.unit.leave).return_();
      returns = true;
      i = inner.length;
    } else if (t.kind === Kind.KW_PRINT) {
      // `print ITEM {, ITEM}` (RFC 0130 P1, P3; RFC 0128 T10). The list ends where the next statement starts.
      i = printList(inner, i + 1, ctx);
    } else if (t.kind === Kind.KW_IF) {
      const r = ifStatement(inner, i, ctx);
      i = r.next;
      returns = r.returns;
    } else if (t.kind === Kind.KW_WHILE) {
      i = whileStatement(inner, i, ctx);
    } else if (t.kind === Kind.KW_MATCH) {
      const r = matchStatement(inner, i, ctx);
      i = r.next;
      returns = r.returns;
    } else {
      throw new Error('codegen: this statement is not generated yet');
    }
  }
  return returns;
}

// True when the value at `at` is a text value: a text literal, a name bound to Text, or a call of a function that
// returns Text (RFC 0128 T2). It emits nothing.
function textAt(inner: readonly Token[], at: number, ctx: Ctx): boolean {
  const t = inner[at];
  if (t?.kind === Kind.TEXT) return true;
  if (t?.kind === Kind.LPAREN) return textAt(inner, at + 1, ctx);
  if (t?.kind !== Kind.IDENT) return false;
  if (inner[at + 1]?.kind === Kind.LPAREN) return t.text === LINE || ctx.unit.fns.get(t.text ?? '')?.result === 'text';
  if (inner[at + 1]?.kind === Kind.LBRACKET) return false;
  return lookup(ctx, t.text ?? '')?.type === 'text';
}

// A text value (RFC 0128): a literal, a name bound to Text (its one local holds the address), or a call. Its
// value is the address of a cell, one i32. Returns the index after it.
function textValue(inner: readonly Token[], at: number, ctx: Ctx): number {
  const t = inner[at];
  if (t?.kind === Kind.TEXT) return textExpr(inner, at, ctx);
  if (t?.kind === Kind.LPAREN) {
    // A parenthesized text value has the value of what it holds (RFC 0128 T10: put takes a Text of any form).
    const end = textValue(inner, at + 1, ctx);
    if (inner[end]?.kind !== Kind.RPAREN) throw new Error('codegen: a parenthesis is not closed');
    return end + 1;
  }
  if (t?.kind === Kind.IDENT && inner[at + 1]?.kind === Kind.LPAREN) return call(inner, at, ctx);
  const b = t?.kind === Kind.IDENT ? lookup(ctx, t.text ?? '') : undefined;
  if (b === undefined || b.type !== 'text') throw new Error('codegen: a text value is a literal, a Text name or a call');
  ctx.code.localGet(b.index);
  return at + 1;
}

// A text literal (RFC 0128 T2, decision 8): its value is the address of its cell, which is static data. The
// cell is a byte count as an i64, then the bytes, and it starts on an 8-byte boundary. Returns the index after
// the literal.
function textExpr(inner: readonly Token[], at: number, ctx: Ctx): number {
  const tok = inner[at];
  if (tok?.kind !== Kind.TEXT) throw new Error('codegen: only a text literal is generated as a text value yet');
  const bytes = Buffer.from(tok.text ?? '', 'utf8');
  const unit = ctx.unit;
  const start = Math.ceil(unit.dataEnd / 8) * 8;
  const cell = Buffer.alloc(TEXT_HEADER + bytes.length);
  cell.writeBigInt64LE(BigInt(bytes.length), 0);
  bytes.copy(cell, TEXT_HEADER);
  if (start + cell.length > unit.dataLimit) throw new Error('codegen: text literals do not fit in memory');
  unit.data.push({ offset: start, bytes: cell });
  unit.dataEnd = start + cell.length;
  ctx.code.i32Const(start);
  return at + 1;
}

// The items of a print (RFC 0130 P1, P3; RFC 0128 T10), from `at` to the end of the list. Each item is evaluated
// left to right into a local of its own, so a trap in any item happens before a byte is written. A single item is
// written alone: a Text with its LF, an Int with printInt. A list with a Text item writes each item in turn, then
// one LF, with no item limit (ponytail below). A list of Ints is formatted into one line and written once. Returns
// the index after the last item.
function printList(inner: readonly Token[], at: number, ctx: Ctx): number {
  const items: Array<{ local: number; text: boolean }> = [];
  let i = at;
  for (;;) {
    const text = textAt(inner, i, ctx);
    i = text ? textValue(inner, i, ctx) : intExpr(inner, i, ctx);
    const local = newLocal(ctx, text ? 'i32' : 'i64');
    ctx.code.localSet(local);
    items.push({ local, text });
    if (inner[i]?.kind !== Kind.COMMA) break;
    i++;
  }
  // One item: the code a single print always had, with the bytes unchanged (a Text prints its bytes and one LF).
  if (items.length === 1) {
    if (items[0].text) writeCell(ctx, items[0].local, ctx.unit.p.printText);
    else ctx.code.localGet(items[0].local).call(ctx.unit.p.printInt);
    return i;
  }
  const pl = ctx.unit.pl;
  if (pl === null) throw new Error('codegen: a print list is used but its runtime was not added');
  // A list with a Text item: each item is written in turn, then the LF. Nothing is buffered, so no item limit.
  if (items.some((x) => x.text)) {
    for (const x of items) {
      if (x.text) writeCell(ctx, x.local, pl.printBytes);
      else ctx.code.localGet(x.local).call(pl.printDigits);
    }
    ctx.code.call(pl.printLf);
    return i;
  }
  // A list of Ints: the whole line is buffered before its one write, so it has at most PRINT_LIST_MAX items.
  // ponytail: the line is buffer-bound (RFC 0130 P3). Upgrade path: size the buffer from the item count, or place it on the heap.
  if (items.length > PRINT_LIST_MAX) {
    throw new Error(`codegen: a print list of Ints has at most ${PRINT_LIST_MAX} items for now, not ${items.length}`);
  }
  const pos = newLocal(ctx, 'i32');
  ctx.code.i32Const(PRINT_LINE_LF).localSet(pos);
  for (let k = items.length - 1; k >= 0; k--) {
    ctx.code.localGet(items[k].local).localGet(pos).call(pl.putIntBack).localSet(pos);
  }
  ctx.code.localGet(pos).call(pl.printLine);
  return i;
}

// Calls fn with the bytes of the text value in local: its address is the cell plus TEXT_HEADER, and its length is
// the i64 at the cell (RFC 0128 T10). The cell's address is read from the local, so the local is not changed.
function writeCell(ctx: Ctx, local: number, fn: number): void {
  ctx.code.localGet(local).i32Const(TEXT_HEADER).i32Add()
    .localGet(local).i64Load(0).i32WrapI64()
    .call(fn);
}

// `IDENT ( [ARG {, ARG}] )`: the arguments, then the call. Returns the index after the `)`.
function call(inner: readonly Token[], at: number, ctx: Ctx): number {
  const name = inner[at].text ?? '';
  // input() takes no arguments and leaves an Int: it is read_int (RFC 0114 I1, I4). The checker has
  // already refused a call with arguments (E6), so only the empty call reaches here.
  if (name === INPUT) {
    if (inner[at + 1]?.kind !== Kind.LPAREN || inner[at + 2]?.kind !== Kind.RPAREN) {
      throw new Error('codegen: input takes no arguments');
    }
    if (ctx.unit.readInt === null) throw new Error('codegen: input is called but its runtime was not added');
    ctx.code.call(ctx.unit.readInt);
    return at + 3;
  }
  // more() takes no arguments and leaves a Bool: read_more, which never traps (RFC 0129 M1, M3, M4).
  if (name === MORE) {
    if (inner[at + 1]?.kind !== Kind.LPAREN || inner[at + 2]?.kind !== Kind.RPAREN) {
      throw new Error('codegen: more takes no arguments');
    }
    if (ctx.unit.readMore === null) throw new Error('codegen: more is called but its runtime was not added');
    ctx.code.call(ctx.unit.readMore);
    return at + 3;
  }
  // line() takes no arguments and leaves a Text value: the address of a cell (RFC 0128 T8). The checker has refused
  // a call with arguments (E6), so only the empty call reaches here.
  if (name === LINE) {
    if (inner[at + 1]?.kind !== Kind.LPAREN || inner[at + 2]?.kind !== Kind.RPAREN) {
      throw new Error('codegen: line takes no arguments');
    }
    if (ctx.unit.readLine === null) throw new Error('codegen: line is called but its runtime was not added');
    ctx.code.call(ctx.unit.readLine);
    return at + 3;
  }
  // len of a Text value and at(t, i) read the text cell (RFC 0128 T6, T7). The checker has typed the argument.
  if (name === LEN && textAt(inner, at + 2, ctx)) return textLen(inner, at, ctx);
  if (name === AT) return textIndex(inner, at, ctx);
  if (name === INT) return intOfByte(inner, at, ctx);
  if (name === BYTE) return byteOf(inner, at, ctx);
  if (name === ARR || name === LEN || name === PUSH) return builtinCall(inner, at, ctx);
  const fn = ctx.unit.fns.get(name);
  if (fn === undefined) throw new Error(`codegen: a call to ${name}, which no declaration names, is not generated yet`);
  let i = at + 2;
  let argc = 0;
  if (inner[i]?.kind !== Kind.RPAREN) {
    for (;;) {
      // Each argument is the parameter's type: a Bool parameter takes a Bool expression (RFC 0109 E6), and a
      // declared parameter takes a declared value, pushed slot by slot (RFC 0116 V5).
      i = exprAs(inner, i, ctx, fn.params[argc]);
      argc++;
      if (inner[i]?.kind !== Kind.COMMA) break;
      i++;
    }
  }
  if (inner[i]?.kind !== Kind.RPAREN) throw new Error('codegen: a call needs its closing parenthesis');
  if (argc !== fn.params.length) throw new Error(`codegen: ${name} takes ${fn.params.length} arguments, not ${argc}`);
  ctx.code.call(fn.index);
  return i + 1;
}

// int(b) (RFC 0124 Y4): the Byte argument is already the Int value, since both are i64. The argument is
// evaluated and nothing else is emitted. Returns the index after the `)`.
function intOfByte(inner: readonly Token[], at: number, ctx: Ctx): number {
  if (inner[at + 1]?.kind !== Kind.LPAREN) throw new Error('codegen: int takes one argument');
  const end = intExpr(inner, at + 2, ctx);
  if (inner[end]?.kind !== Kind.RPAREN) throw new Error('codegen: int takes one argument');
  return end + 1;
}

// byte(n) (RFC 0124 Y4, Y8): the Int argument is held in a local and tested for 0 through 255 with two i64
// comparisons. Outside that range the run traps byte-range before anything else runs; inside it, n stays on the
// stack as the Byte. Returns the index after the `)`.
function byteOf(inner: readonly Token[], at: number, ctx: Ctx): number {
  if (inner[at + 1]?.kind !== Kind.LPAREN) throw new Error('codegen: byte takes one argument');
  const end = intExpr(inner, at + 2, ctx);
  if (inner[end]?.kind !== Kind.RPAREN) throw new Error('codegen: byte takes one argument');
  const n = newLocal(ctx, 'i64');
  ctx.code.localSet(n)
    .localGet(n).i64Const(0).i64LtS()
    .localGet(n).i64Const(BYTE_MAX).i64GtS()
    .i32Or()
    .if_().i32Const(TRAP_KINDS.indexOf('byte-range')).call(ctx.unit.trap).end()
    .localGet(n);
  return end + 1;
}

// The result of a built-in call: Int for input, len, at, int and byte, the array for arr, null for push (a statement).
// undefined when the name is not a built-in.
function builtinResult(name: string): Result | undefined {
  if (name === INPUT || name === LEN || name === AT || name === INT || name === BYTE) return 'i64';
  if (name === LINE) return 'text';
  if (name === ARR) return 'arr';
  if (name === PUSH) return null;
  return undefined;
}

// arr(), len(a) and push(a, x) (RFC 0115 A1 to A3). The checker has checked the arguments (A7), so this reads
// only their shape. The handle goes first on the stack, then x for push. len reads word 0 of the cell.
function builtinCall(inner: readonly Token[], at: number, ctx: Ctx): number {
  const arrays = ctx.unit.arrays;
  if (arrays === null) throw new Error('codegen: an array is used, but its runtime was not added');
  const name = inner[at].text ?? '';
  if (name === ARR) {
    if (inner[at + 1]?.kind !== Kind.LPAREN || inner[at + 2]?.kind !== Kind.RPAREN) throw new Error('codegen: arr takes no arguments');
    ctx.code.call(arrays.make);
    return at + 3;
  }
  let i = arrExpr(inner, at + 2, ctx);
  if (name === LEN) {
    if (inner[i]?.kind !== Kind.RPAREN) throw new Error('codegen: len takes one argument');
    ctx.code.i64Load(0);
    return i + 1;
  }
  if (inner[i]?.kind !== Kind.COMMA) throw new Error('codegen: push takes two arguments');
  i = intExpr(inner, i + 1, ctx);
  if (inner[i]?.kind !== Kind.RPAREN) throw new Error('codegen: push takes two arguments');
  ctx.code.call(arrays.push);
  return i + 1;
}

// len(t) on a Text value (RFC 0128 T6): the byte count, from text_len. Returns the index after the `)`.
function textLen(inner: readonly Token[], at: number, ctx: Ctx): number {
  const text = textRuntime(ctx);
  const end = textValue(inner, at + 2, ctx);
  if (inner[end]?.kind !== Kind.RPAREN) throw new Error('codegen: len takes one argument');
  ctx.code.call(text.len);
  return end + 1;
}

// at(t, i) (RFC 0128 T7): the byte at i as an Int, from text_at, which traps index. The text goes first on the
// stack, then the index. Returns the index after the `)`.
function textIndex(inner: readonly Token[], at: number, ctx: Ctx): number {
  const text = textRuntime(ctx);
  const comma = textValue(inner, at + 2, ctx);
  if (inner[comma]?.kind !== Kind.COMMA) throw new Error('codegen: at takes two arguments');
  const end = intExpr(inner, comma + 1, ctx);
  if (inner[end]?.kind !== Kind.RPAREN) throw new Error('codegen: at takes two arguments');
  ctx.code.call(text.at);
  return end + 1;
}

function textRuntime(ctx: Ctx): TextRuntime {
  if (ctx.unit.text === null) throw new Error('codegen: a text value is used, but the text runtime was not added');
  return ctx.unit.text;
}

function arrayRuntime(ctx: Ctx): ArrayRuntime {
  if (ctx.unit.arrays === null) throw new Error('codegen: an array is used, but its runtime was not added');
  return ctx.unit.arrays;
}

// `NAME[INT]`, an element read (RFC 0115 A4). The handle goes first on the stack, then the index. Leaves an i64
// and returns the index after the `]`.
function indexRead(inner: readonly Token[], at: number, ctx: Ctx): number {
  const b = lookup(ctx, inner[at].text ?? '');
  if (b === undefined || b.type !== 'arr') throw new Error('codegen: only an array name can be indexed');
  ctx.code.localGet(b.index);
  const end = intExpr(inner, at + 2, ctx);
  if (inner[end]?.kind !== Kind.RBRACKET) throw new Error('codegen: an index is not closed');
  ctx.code.call(arrayRuntime(ctx).get);
  return end + 1;
}

// `NAME[INT]=INT`, an element write (RFC 0115 A5). The handle, the index and the value go on the stack, then set
// stores the value. Returns the index after the value.
function indexWrite(inner: readonly Token[], at: number, ctx: Ctx): number {
  const b = lookup(ctx, inner[at].text ?? '');
  if (b === undefined || b.type !== 'arr') throw new Error('codegen: only an array name can be indexed');
  ctx.code.localGet(b.index);
  const end = intExpr(inner, at + 2, ctx);
  if (inner[end]?.kind !== Kind.RBRACKET || inner[end + 1]?.kind !== Kind.ASSIGN) throw new Error('codegen: an element write is NAME[INT]=INT');
  const after = intExpr(inner, end + 2, ctx);
  ctx.code.call(arrayRuntime(ctx).set);
  return after;
}

// True when the value that starts at at is an array (RFC 0115 T1): arr(), a call of a declaration that returns
// [Int], or a name bound to an array that is not indexed. It emits nothing.
function arrAt(inner: readonly Token[], at: number, ctx: Ctx): boolean {
  const t = inner[at];
  if (t?.kind !== Kind.IDENT) return false;
  const name = t.text ?? '';
  if (inner[at + 1]?.kind === Kind.LPAREN) return name === ARR || ctx.unit.fns.get(name)?.result === 'arr';
  if (inner[at + 1]?.kind === Kind.LBRACKET) return false;
  return lookup(ctx, name)?.type === 'arr';
}

// An array value at at: arr(), a call returning an array, or a name bound to one (RFC 0115 M1: the handle is
// copied, not the cell). Returns the index after it.
function arrExpr(inner: readonly Token[], at: number, ctx: Ctx): number {
  if (!arrAt(inner, at, ctx)) throw new Error('codegen: an array value is a name or a call that returns one');
  if (inner[at + 1]?.kind === Kind.LPAREN) return call(inner, at, ctx);
  const b = lookup(ctx, inner[at].text ?? '');
  if (b === undefined) throw new Error('codegen: an array name is not bound');
  ctx.code.localGet(b.index);
  return at + 1;
}

// `wh BOOL BLOCK`: a block around a loop that leaves when the condition is false (RFC 0109 E3, E4).
function whileStatement(inner: readonly Token[], at: number, ctx: Ctx): number {
  ctx.code.block().loop();
  countStep(ctx);
  const open = boolExpr(inner, at + 1, ctx);
  if (inner[open]?.kind !== Kind.LBRACE) throw new Error('codegen: a wh needs a block');
  const close = closeOf(inner, open);
  ctx.code.emit(I32_EQZ).brIf(1);
  block(inner.slice(open + 1, close), ctx);
  ctx.code.br(0).end().end();
  return close + 1;
}

// One evaluation of a wh condition (RFC 0109 TR3). The frame's counter is tested, and if it has reached
// MAX_STEPS this evaluation would make it exceed the budget, so the run traps step-exhausted. Otherwise
// the counter goes up by 1. The counter is a local of the frame, so each call starts it at 0.
function countStep(ctx: Ctx): void {
  if (ctx.steps === null) ctx.steps = newLocal(ctx, 'i64');
  const steps = ctx.steps;
  ctx.code.localGet(steps).i64Const(MAX_STEPS).i64GeS()
    .if_().i32Const(TRAP_KINDS.indexOf('step-exhausted')).call(ctx.unit.trap).end()
    .localGet(steps).i64Const(1).i64Add().localSet(steps);
}

// `if BOOL BLOCK [else BLOCK]`. The condition leaves an i32 that the wasm if consumes. It returns the
// index after the statement, and whether both arms return (RFC 0109 F3): an if without else never does.
function ifStatement(inner: readonly Token[], at: number, ctx: Ctx): { next: number; returns: boolean } {
  const condEnd = boolExpr(inner, at + 1, ctx);
  if (inner[condEnd]?.kind !== Kind.LBRACE) throw new Error('codegen: an if needs a block');
  const thenClose = closeOf(inner, condEnd);
  ctx.code.if_();
  const thenReturns = block(inner.slice(condEnd + 1, thenClose), ctx);
  let next = thenClose + 1;
  let elseReturns = false;
  let hasElse = false;
  if (inner[next]?.kind === Kind.KW_ELSE) {
    if (inner[next + 1]?.kind !== Kind.LBRACE) throw new Error('codegen: `else if` is not generated yet');
    const elseClose = closeOf(inner, next + 1);
    ctx.code.else_();
    elseReturns = block(inner.slice(next + 2, elseClose), ctx);
    hasElse = true;
    next = elseClose + 1;
  }
  ctx.code.end();
  return { next, returns: hasElse && thenReturns && elseReturns };
}

// One arm of a match, read from the tokens: its tag's index, its binder names, the wasm type of each binder
// (i32 for Bool, i64 for Int), and the tokens of its block.
interface ArmCode { tag: number; binders: string[]; types: Array<'i32' | 'i64'>; body: Token[] }

// The arms of a match whose arms span inner[from..to), in source order. Each arm is a tag, its binders in
// parentheses when it has fields, and a block (RFC 0116 M2, M4). A tag not of the scrutinee's type, or a
// binder count that is not the tag's field count, is refused here; the checker reports them first.
function armsOf(inner: readonly Token[], from: number, to: number, rt: RecType): ArmCode[] {
  const arms: ArmCode[] = [];
  let i = from;
  while (i < to) {
    const tagTok = inner[i];
    const tag = tagTok?.kind === Kind.IDENT ? rt.tags.find((x) => x.name === tagTok.text) : undefined;
    if (tag === undefined) throw new Error('codegen: a match arm must name a tag of its type');
    i++;
    const binders: string[] = [];
    if (inner[i]?.kind === Kind.LPAREN) {
      i++;
      while (inner[i]?.kind !== Kind.RPAREN) {
        if (inner[i]?.kind !== Kind.IDENT) throw new Error('codegen: a binder is a name');
        binders.push(inner[i].text ?? '');
        i++;
        if (inner[i]?.kind === Kind.COMMA) i++;
      }
      i++;
    }
    if (binders.length !== tag.layout.fields.length) throw new Error('codegen: a match arm needs one binder per field');
    if (inner[i]?.kind !== Kind.LBRACE) throw new Error('codegen: a match arm needs a block');
    const close = closeOf(inner, i);
    arms.push({
      tag: tag.index,
      binders,
      types: tag.layout.fields.map((f) => (f === 'Bool' ? 'i32' : 'i64')),
      body: inner.slice(i + 1, close),
    });
    i = close + 1;
  }
  if (arms.length === 0) throw new Error('codegen: a match needs at least one arm');
  return arms;
}

// `match EXPR { ARM ... }` (RFC 0116 M1 to M5; Decision 3). The scrutinee's slots are copied to locals.
// Every arm but the last tests the tag slot against its tag's index, and the last arm runs with no test
// (M3 makes the arms exhaustive). Each arm opens its binders from the value's field slots at the start of
// its block (M5). Returns the index after the closing brace, and whether every arm returns (M7).
function matchStatement(inner: readonly Token[], at: number, ctx: Ctx): { next: number; returns: boolean } {
  const rt = recAt(inner, at + 1, ctx);
  if (rt === null) throw new Error('codegen: a match needs a declared value');
  const scrutEnd = recExpr(inner, at + 1, ctx, rt);
  if (inner[scrutEnd]?.kind !== Kind.LBRACE) throw new Error('codegen: a match needs its arms in braces');
  const close = closeOf(inner, scrutEnd);
  const scrut = rt.slots.map((slot) => newLocal(ctx, slot));
  for (let j = scrut.length - 1; j >= 0; j--) ctx.code.localSet(scrut[j]);
  const arms = armsOf(inner, scrutEnd + 1, close, rt);
  return { next: close + 1, returns: emitArms(arms, 0, scrut, ctx) };
}

// Emits arms k to the last, and returns whether every one of them returns (M7). Each arm but the last is an
// if on the tag slot; the last arm needs no test.
function emitArms(arms: ArmCode[], k: number, scrut: number[], ctx: Ctx): boolean {
  const arm = arms[k];
  if (k === arms.length - 1) return runArm(arm, scrut, ctx);
  ctx.code.localGet(scrut[0]).i32Const(arm.tag).emit(I32_EQ).if_();
  const thenReturns = runArm(arm, scrut, ctx);
  ctx.code.else_();
  const elseReturns = emitArms(arms, k + 1, scrut, ctx);
  ctx.code.end();
  return thenReturns && elseReturns;
}

// Emits one arm's block with its binders bound in the block's own scope (M5). A Bool binder in an i64 slot
// (that position is an Int for another tag) is wrapped to i32 (Decision 2).
function runArm(arm: ArmCode, scrut: number[], ctx: Ctx): boolean {
  ctx.scopes.push(new Map());
  arm.binders.forEach((name, f) => {
    const src = scrut[f + 1];
    const index = bind(ctx, name, false, arm.types[f]);
    ctx.code.localGet(src);
    if (arm.types[f] === 'i32' && ctx.locals[src] === 'i64') ctx.code.emit(I32_WRAP_I64);
    ctx.code.localSet(index);
  });
  const returns = emit(arm.body, ctx);
  ctx.scopes.pop();
  return returns;
}

// True for a declared type, whose value is its slots (RFC 0116 Decision 2).
function isRec(t: VT): t is RecType {
  return typeof t !== 'string';
}

// An expression of type ty, emitted by the generator for that type: a Bool, an Int, or a declared value.
// Returns the index after it.
function exprAs(inner: readonly Token[], at: number, ctx: Ctx, ty: VT): number {
  if (ty === 'i32') return boolExpr(inner, at, ctx);
  if (ty === 'i64') return intExpr(inner, at, ctx);
  if (ty === 'arr') return arrExpr(inner, at, ctx);
  if (ty === 'text') return textValue(inner, at, ctx);
  return recExpr(inner, at, ctx, ty);
}

// The declared type of the value that starts at `at`, or null when it is not a declared value. It emits
// nothing. A tag names its type; a call of a function that returns a declared type, or a name bound to a
// declared value, has that type (RFC 0116 V1, V2).
function recAt(inner: readonly Token[], at: number, ctx: Ctx): RecType | null {
  const t = inner[at];
  if (t?.kind !== Kind.IDENT) return null;
  const name = t.text ?? '';
  const tag = ctx.unit.tags.get(name);
  if (tag !== undefined) return tag.type;
  if (inner[at + 1]?.kind === Kind.LPAREN) {
    const result = ctx.unit.fns.get(name)?.result;
    return result !== undefined && result !== null && isRec(result) ? result : null;
  }
  const b = lookup(ctx, name);
  return b !== undefined && isRec(b.type) ? b.type : null;
}

// A declared value of type rt: a constructor A(e,...) or a bare tag A (RFC 0116 V1, V2), a call of a
// function that returns rt, or a copy of a name bound to rt (V5). Its slots are pushed in order, and the
// index after it is returned.
function recExpr(inner: readonly Token[], at: number, ctx: Ctx, rt: RecType): number {
  const t = inner[at];
  if (t?.kind !== Kind.IDENT) throw new Error('codegen: a declared value must start with a name');
  const tag: TagInfo | undefined = ctx.unit.tags.get(t.text ?? '');
  if (tag !== undefined) {
    // The fields are read in order as constructValue asks for each one: argument i starts where i - 1 ended.
    let i = at + 1;
    const hasArgs = inner[i]?.kind === Kind.LPAREN;
    if (hasArgs) i++;
    constructValue(ctx.code, rt.tags.map((x) => x.layout), rt.slots, tag.index, (f) => {
      if (f > 0) {
        if (inner[i]?.kind !== Kind.COMMA) throw new Error('codegen: a constructor needs a comma between fields');
        i++;
      }
      // Each field is an Int (i64) or a Bool (i32), by the tag's layout (RFC 0116 D4).
      i = tag.layout.fields[f] === 'Bool' ? boolExpr(inner, i, ctx) : intExpr(inner, i, ctx);
    });
    if (hasArgs) {
      if (inner[i]?.kind !== Kind.RPAREN) throw new Error('codegen: a constructor needs its closing parenthesis');
      i++;
    }
    return i;
  }
  if (inner[at + 1]?.kind === Kind.LPAREN) return call(inner, at, ctx);
  // A name bound to a declared value: a copy of each of its slots (RFC 0116 V5).
  const b = lookup(ctx, t.text ?? '');
  if (b === undefined || !isRec(b.type)) throw new Error('codegen: a name that is not a declared value is not generated here');
  for (let j = 0; j < rt.slots.length; j++) ctx.code.localGet(b.index + j);
  return at + 1;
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

// `true`, `false`, a call of a Bool function, or else a comparison of two Int expressions.
function boolAtom(inner: readonly Token[], at: number, ctx: Ctx): number {
  const t = inner[at];
  if (t?.kind === Kind.KW_TRUE || t?.kind === Kind.KW_FALSE) {
    ctx.code.i32Const(t.kind === Kind.KW_TRUE ? 1 : 0);
    return at + 1;
  }
  if (textAt(inner, at, ctx)) return textComparison(inner, at, ctx);
  if (t?.kind === Kind.LPAREN) throw new Error('codegen: a parenthesized Bool expression is not generated yet');
  if (t?.kind === Kind.IDENT && inner[at + 1]?.kind === Kind.LPAREN && (t.text === MORE || ctx.unit.fns.get(t.text ?? '')?.result === 'i32')) {
    return call(inner, at, ctx);
  }
  // A Bool name that is not compared is a Bool value: its local (a Bool parameter).
  const b = t?.kind === Kind.IDENT ? lookup(ctx, t.text ?? '') : undefined;
  if (b?.type === 'i32' && !CMP_OPS.has(inner[at + 1]?.kind ?? -1)) {
    ctx.code.localGet(b.index);
    return at + 1;
  }
  return comparison(inner, at, ctx);
}

// `TEXT == TEXT` or `TEXT != TEXT` (RFC 0128 T5): text_eq compares the bytes, and != negates it. The checker has
// refused a mixed or ordering comparison (E0200), so only the two operators reach here.
function textComparison(inner: readonly Token[], at: number, ctx: Ctx): number {
  const text = ctx.unit.text;
  if (text === null) throw new Error('codegen: a text comparison is used, but the text runtime was not added');
  const left = textValue(inner, at, ctx);
  const op = inner[left]?.kind;
  if (op !== Kind.EQ && op !== Kind.NE) throw new Error('codegen: a text comparison is == or !=');
  const end = textValue(inner, left + 1, ctx);
  ctx.code.call(text.eq);
  if (op === Kind.NE) ctx.code.emit(I32_EQZ);
  return end;
}

// `INT_EXPR CMP INT_EXPR`, which leaves an i32 truth value (RFC 0109 E3). Returns the index after it.
function comparison(inner: readonly Token[], at: number, ctx: Ctx): number {
  const left = intExpr(inner, at, ctx);
  const op = CMP_OPS.get(inner[left]?.kind ?? -1);
  if (op === undefined) {
    throw new Error('codegen: a Bool expression that is not a comparison, a literal or a call is not generated yet');
  }
  const end = intExpr(inner, left + 1, ctx);
  ctx.code.emit(op);
  return end;
}

// An Int expression: + and - over * / % over unary minus over an INT, a let name, a call, or a
// parenthesized expression. Each operator calls its checked function of kernel/arith.ts, so overflow and
// division by zero trap (RFC 0109 E1, E2). The literal's range is checked alone, before the minus
// (RFC 0104 rule 8). Leaves an i64 and returns the index after it.
function intExpr(inner: readonly Token[], at: number, ctx: Ctx): number {
  const ar = ctx.unit.ar;
  let end = term(inner, at, ctx);
  for (;;) {
    const kind = inner[end]?.kind;
    const fn = kind === Kind.PLUS ? ar.add : kind === Kind.MINUS ? ar.sub : undefined;
    if (fn === undefined) return end;
    end = term(inner, end + 1, ctx);
    ctx.code.call(fn);
  }
}

// A multiplicative expression. * traps `overflow`; / and % trap `divide-by-zero`, and / traps
// `overflow` on MIN / -1 (RFC 0109 E2). The functions of kernel/arith.ts make those checks.
function term(inner: readonly Token[], at: number, ctx: Ctx): number {
  const ar = ctx.unit.ar;
  let end = unary(inner, at, ctx);
  for (;;) {
    const kind = inner[end]?.kind;
    const fn = kind === Kind.STAR ? ar.mul : kind === Kind.SLASH ? ar.div : kind === Kind.PERCENT ? ar.rem : undefined;
    if (fn === undefined) return end;
    end = unary(inner, end + 1, ctx);
    ctx.code.call(fn);
  }
}

// Unary minus calls the checked negation, which traps `overflow` on the minimum (RFC 0109 E1).
function unary(inner: readonly Token[], at: number, ctx: Ctx): number {
  if (inner[at]?.kind !== Kind.MINUS) return primary(inner, at, ctx);
  const end = unary(inner, at + 1, ctx);
  ctx.code.call(ctx.unit.ar.neg);
  return end;
}

function primary(inner: readonly Token[], at: number, ctx: Ctx): number {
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
  if (t?.kind === Kind.IDENT && inner[at + 1]?.kind === Kind.LPAREN) {
    const fn = ctx.unit.fns.get(t.text ?? '');
    if (fn !== undefined && fn.result !== 'i64') throw new Error('codegen: a declaration that does not return an Int is not an Int value');
    return call(inner, at, ctx);
  }
  if (t?.kind === Kind.IDENT && inner[at + 1]?.kind === Kind.LBRACKET) return indexRead(inner, at, ctx);
  if (t?.kind === Kind.IDENT) {
    const b = lookup(ctx, t.text ?? '');
    if (b === undefined) throw new Error('codegen: `put IDENT` needs a let of that name, which is not generated yet');
    if (b.type !== 'i64') throw new Error('codegen: a Bool name is not an Int value');
    ctx.code.localGet(b.index);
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
